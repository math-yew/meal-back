import { cleanLine } from './text.mjs';
import { RANGE, WEIGHT, VOLUME } from './numbers.mjs';
import { parseIngredientLine } from './ingredients.mjs';
import { readMetadataLine, readSplitMetadata } from './metadata.mjs';
import { headerType, INLINE_HEADER_RE, INLINE_NOTE_RE, isClutter, STEP_NUMBER_RE, STEP_LABEL_RE, looksLikeStep, looksLikeProse, ingredientScore, isIngredientSubheading } from './lines.mjs';
import { chooseIngredientBlocks, chooseInstructionBlocks } from './repeats.mjs';

// ------------------------------------------------------------------
// 7. MAIN PARSER
// ------------------------------------------------------------------
export const parseRecipeText = (rawText) => {
    const recipe = {
        title: 'Untitled Recipe',
        metadata: { prepTimeMin: null, cookTimeMin: null, totalTimeMin: null, servings: { quantity: null, unit: null } },
        ingredients: [],
        instructions: '',
        notes: []
    };
    const meta = recipe.metadata;

    const lines = [];
    let blank = true;
    for (const source of String(rawText || '').split(/\r\n|\r|\n|\u2028/)) {
        const text = cleanLine(source);
        if (text) lines.push({ text, blankBefore: blank });
        blank = !text;
    }

    const skipped = [];
    const skip = (text, at) => skipped.push({ text, at });

    const saveMetadata = (found) => {
        for (const field of ['prepTimeMin', 'cookTimeMin', 'totalTimeMin']) {
            if (meta[field] === null && found[field]) meta[field] = found[field];
        }
        if (found.servings && meta.servings.quantity === null) meta.servings = found.servings;
    };

    // Headers that appear anywhere tell us how much guessing is needed
    const lastHeaderAt = (type) => lines.reduce((last, line, i) => {
        const inline = line.text.match(INLINE_HEADER_RE);
        const found = headerType(line.text) || (inline && headerType(inline[1]));
        return found === type ? i : last;
    }, -1);
    const lastIngredientHeader = lastHeaderAt('ingredients');
    const lastInstructionHeader = lastHeaderAt('instructions');

    const ingredientBlocks = [];
    const instructionBlocks = [];
    const notes = [];
    let section = null;
    let title = null;
    let block = null;
    let pendingStep = null;

    const open = (type, howto = false) => {
        if (pendingStep) skip(pendingStep.text, pendingStep.at);
        pendingStep = null;
        section = type;
        block = { items: [], howto };
        if (type === 'ingredients') ingredientBlocks.push(block);
        if (type === 'instructions') instructionBlocks.push(block);
    };

    const continuesLine = (previous, line) => previous && !line.blankBefore && !/[.!?:]$/.test(previous) &&
        (/^[a-z(]/.test(line.text) || /(?:,|\b(?:at|for|to|the|a|an|and|or|with|in|of|until))$/i.test(previous));

    const addIngredient = (line, at) => {
        const items = block.items;
        const last = items[items.length - 1];
        const openBracket = last && last.text.lastIndexOf('(') > last.text.lastIndexOf(')');
        if (last && last.at === at - 1 && !line.blankBefore && (openBracket || /^\(/.test(line.text) || /,$/.test(last.text))) {
            last.text += ' ' + line.text;
            last.at = at;
            last.parsed = parseIngredientLine(last.text);
            return;
        }
        items.push({ text: line.text, at, parsed: parseIngredientLine(line.text) });
    };

    const addStep = (line, at) => {
        const label = line.text.match(STEP_LABEL_RE);
        if (label) {
            if (pendingStep) skip(pendingStep.text, pendingStep.at);
            pendingStep = { text: line.text, at, prefix: label[1] ? `${label[1]} ${label[2]}:` : `${label[2]}.` };
            return;
        }
        const last = block.items[block.items.length - 1];
        if (pendingStep) {
            block.items.push({ text: `${pendingStep.prefix} ${line.text}`, at });
            pendingStep = null;
        } else if (last && last.at === at - 1 && !STEP_NUMBER_RE.test(line.text) && continuesLine(last.text, line)) {
            last.text += ' ' + line.text;
            last.at = at;
        } else {
            block.items.push({ text: line.text, at });
        }
    };

    const addNote = (line, at) => {
        const last = notes[notes.length - 1];
        if (last && last.at === at - 1 && continuesLine(last.text, line)) {
            last.text += ' ' + line.text;
            last.at = at;
        } else {
            notes.push({ text: line.text, at });
        }
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const text = line.text;
        const next = i + 1 < lines.length ? lines[i + 1].text : null;
        const started = ingredientBlocks.length > 0 || instructionBlocks.length > 0;

        // --- Metadata. Inside the steps only an explicit "... Time" counts ---
        const explicitTime = /\b(?:prep|cook|total)(?:aration|ing)?[ -]?time\b/i.test(text);
        if (section !== 'instructions' || explicitTime) {
            const split = readSplitMetadata(lines, i);
            if (split) {
                saveMetadata(split.found);
                if ('ignored' in split.found) skip(lines.slice(i, i + split.used).map(l => l.text).join(' '), i);
                i += split.used - 1;
                continue;
            }
            const found = readMetadataLine(text);
            if (found) {
                saveMetadata(found);
                if (!Object.keys(found).length) skip(text, i);
                continue;
            }
        }

        // --- Notes written on one line ---
        const note = text.match(INLINE_NOTE_RE);
        if (note) {
            notes.push({ text: note[1], at: i });
            continue;
        }

        // --- Section headers ---
        const inline = text.match(INLINE_HEADER_RE);
        if (inline) {
            const type = headerType(inline[1]);
            open(type);
            if (type === 'ingredients') {
                inline[2].split(/[,;]\s*(?=\d)/).forEach(part => block.items.push({ text: part, at: i, parsed: parseIngredientLine(part) }));
            } else {
                addStep({ text: inline[2], blankBefore: true }, i);
            }
            continue;
        }
        const header = headerType(text);
        if (header === 'ingredients' || header === 'instructions') {
            const servings = text.match(/\(([^)]*)\)/) || text.match(/\b(?:for|serves|makes)\s+\d.*$/i);
            if (servings) saveMetadata(readMetadataLine((servings[1] || servings[0]).replace(/^for\s+/i, '')) || {});
            open(header);
            continue;
        }
        if (header === 'howto' && title && section !== 'instructions') {
            open('instructions', true);
            continue;
        }
        if (header === 'notes') {
            open('notes');
            continue;
        }
        if (header === 'storage' && section !== 'notes' && started) {
            skip(text, i);
            open('other');
            continue;
        }
        if (header === 'other' || header === 'comments') {
            skip(text, i);
            if (header === 'comments' ? instructionBlocks.length > 0 : (started || lastIngredientHeader > i)) open('other');
            continue;
        }

        // --- Clutter ---
        if (isClutter(text, section)) {
            skip(text, i);
            continue;
        }

        // --- Title ---
        if (section === null && title === null) {
            const named = text.match(/^(?:recipe )?(?:title|name)\s*:\s*(.+)$/i) || text.match(/^recipe\s*:\s*(.+)$/i);
            const candidate = named ? named[1] : text;
            if (named || (candidate.length <= 100 && !/[^.]\.$/.test(candidate) && ingredientScore(candidate) < 2 && !looksLikeStep(candidate))) {
                title = candidate.replace(/\s+recipe$/i, '');
                continue;
            }
        }
        if (title && text.replace(/\s+recipe$/i, '').toLowerCase() === title.toLowerCase()) {
            skip(text, i);
            continue;
        }

        // --- Content before any header, or with no headers at all ---
        if (section === null) {
            const score = ingredientScore(text);
            const inRun = score === 2 || (score === 1 && next && ingredientScore(next) > 0);
            if (inRun && lastIngredientHeader === -1) open('ingredients');
            else if (looksLikeStep(text) && lastInstructionHeader === -1 && lastIngredientHeader < i) open('instructions');
            else {
                skip(text, i);
                continue;
            }
        }

        if (section === 'ingredients') {
            if (looksLikeStep(text)) {
                if (lastInstructionHeader > i) {
                    skip(text, i);
                    continue;
                }
                open('instructions');
            } else if (isIngredientSubheading(text, next, title, block.items.length === 0)) {
                skip(text, i);
                continue;
            } else if (looksLikeProse(text) && !/^\d/.test(text)) {
                skip(text, i);
                continue;
            } else {
                // An amount on its own line belongs to the text below it
                const amountOnly = new RegExp(`^${RANGE}\\s*(?:(?:${VOLUME}|${WEIGHT})\\.?)?$`, 'i');
                let joined = text;
                let used = 0;
                while (used < 2 && amountOnly.test(joined) && i + used + 1 < lines.length &&
                    !/^\d/.test(lines[i + used + 1].text) && !headerType(lines[i + used + 1].text)) {
                    used++;
                    joined += ' ' + lines[i + used].text;
                }
                if (amountOnly.test(joined)) skip(joined, i);
                else addIngredient({ text: joined, blankBefore: line.blankBefore }, i);
                i += used;
                continue;
            }
        }

        if (section === 'instructions') {
            // Two or more ingredient lines in a row mean another ingredient list
            const isList = !pendingStep && ingredientScore(text) === 2;
            if (isList && next && ingredientScore(next) > 0) {
                const steps = block;
                const known = new Set(ingredientBlocks.flatMap(b => b.items.map(item => item.parsed.raw.toLowerCase())));
                const extra = { items: [], howto: false };
                while (i < lines.length && ingredientScore(lines[i].text) > 0) {
                    const parsed = parseIngredientLine(lines[i].text);
                    if (known.has(parsed.raw.toLowerCase())) skip(lines[i].text, i);
                    else extra.items.push({ text: lines[i].text, at: i, parsed });
                    i++;
                }
                i--;
                if (extra.items.length) ingredientBlocks.push(extra);
                block = steps;
                continue;
            }
            addStep(line, i);
            continue;
        }

        if (section === 'notes') addNote(line, i);
        else skip(text, i);
    }
    if (pendingStep) skip(pendingStep.text, pendingStep.at);

    // --- Assemble ---
    const hasItems = (b) => b.items.length > 0;
    const ingredients = chooseIngredientBlocks(ingredientBlocks.filter(hasItems));
    const instructions = chooseInstructionBlocks(instructionBlocks.filter(hasItems));
    [...ingredients.dropped, ...instructions.dropped].forEach(b => b.items.forEach(item => skip(item.text, item.at)));

    if (title) recipe.title = title;
    recipe.ingredients = ingredients.kept.flatMap(b => b.items.map(item => item.parsed));
    recipe.instructions = instructions.kept.flatMap(b => b.items.map(item => item.text)).join('\n');
    recipe.notes = notes.map(note => note.text);
    if (!meta.totalTimeMin && meta.prepTimeMin && meta.cookTimeMin) {
        meta.totalTimeMin = meta.prepTimeMin + meta.cookTimeMin;
    }

    return { recipe, skipped: skipped.sort((a, b) => a.at - b.at).map(entry => entry.text) };
};
