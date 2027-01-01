import { cleanLine } from './text.mjs';
import { RANGE, NUMBER_WORDS, NUMBER_WORD_RE, splitRange, ANY_UNIT, UNIT_RE, LOOSE_UNIT_RE, UNIT_ADJECTIVE_RE, SIZED_CONTAINER_RE, SIZE_RE, EXTRA_MEASURE_RE } from './numbers.mjs';

// ------------------------------------------------------------------
// 3. INGREDIENT LINES
// ------------------------------------------------------------------
// Reads a quantity from the start of the text: { quantity, rest } or null
const readQuantity = (text) => {
    const numeric = text.match(new RegExp(`^(?:about|approx\\.?|approximately|~)?\\s*(${RANGE})(?![\\d/%])`, 'i'));
    if (numeric) {
        const rest = text.slice(numeric[0].length);
        if (/^[.)]\s/.test(rest)) return null; // "2. Mix" is a step number
        return { quantity: splitRange(numeric[1]).join('-'), rest: rest.trim() };
    }
    const half = text.match(/^half\s+(?:an?\s+|(?=cup|pound|teaspoon|tablespoon))/i);
    if (half) return { quantity: '1/2', rest: text.slice(half[0].length) };
    const article = text.match(/^an?\s+(?!few\b|couple\b|little\b|lot\b)/i);
    if (article) return { quantity: '1', rest: text.slice(article[0].length) };
    const word = text.match(NUMBER_WORD_RE);
    if (word) return { quantity: String(NUMBER_WORDS[word[1].toLowerCase()]), rest: text.slice(word[0].length).trim() };
    return null;
};

const DESCRIPTORS = new Set(('boneless skinless bone-in skin-on fresh freshly dried ripe firm large medium small thick thin raw ' +
    'cold warm hot unsalted salted organic low-sodium reduced-sodium low-fat reduced-fat full-fat fat-free nonfat plain ' +
    'unsweetened sweetened lean soft crisp crusty peeled deveined cooked uncooked whole good-quality').split(' '));

const TRAILING_MODIFIER_RE = new RegExp('^(.+?)\\s+((?:(?:or|plus)\\s+(?:more|extra)\\s+|(?:more|extra)\\s+)?' +
    '(?:to taste|as needed|if needed|divided|optional|at room temperature|or to taste|' +
    'for (?:garnish|garnishing|serving|dusting|frying|greasing|drizzling|sprinkling|brushing|rolling|topping|the pan)\\b.*))$', 'i');

// "Sugar, 1 cup" / "Flour: 200g": the amount comes after the name
const NAME_FIRST_RE = new RegExp(`^([^\\d,:()]+?)\\s*(?:,|:|\\s-)\\s*(${RANGE}\\s*(?:${ANY_UNIT})\\.?)$`, 'i');

// Position of the comma separating name from preparation, ignoring commas in brackets and adjective lists
const findNameComma = (text) => {
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === '(') depth++;
        else if (text[i] === ')') depth = Math.max(0, depth - 1);
        else if (text[i] === ',' && depth === 0) {
            const words = text.slice(0, i).toLowerCase().split(/[\s,]+/).filter(Boolean);
            if (words.length && !words.every(w => DESCRIPTORS.has(w))) return i;
        }
    }
    return -1;
};

export const parseIngredientLine = (line) => {
    const raw = cleanLine(line);
    if (!raw) return null;

    const modifiers = [];
    const addModifier = (text) => {
        const value = text.trim().replace(/^[,;\s]+|[,;\s]+$/g, '');
        if (value && !/^\$[\d.]+$/.test(value)) modifiers.push(value);
    };

    let quantity = null;
    let unit = null;
    let name = raw.replace(/^\d{1,2}[.)]\s+(?=\S)/, ''); // numbered list

    const nameFirst = name.match(NAME_FIRST_RE);
    if (nameFirst) name = `${nameFirst[2]} ${nameFirst[1]}`;

    const takeUnit = (regex) => {
        const match = name.match(regex);
        if (!match) return false;
        unit = match[1];
        name = name.slice(match[0].length).trim();
        return true;
    };

    const sized = name.match(SIZED_CONTAINER_RE);
    if (sized) {
        quantity = '1';
        addModifier(sized[1]);
        name = name.slice(sized[0].length);
        takeUnit(UNIT_RE);
    } else {
        const found = readQuantity(name);
        if (found) {
            quantity = found.quantity;
            name = found.rest.replace(/^[x×]\s*(?=\d)/i, '').replace(/^-\s*(?=[a-z])/i, '');

            const bracketed = name.match(/^\(([^()]*)\)\s*/);
            if (bracketed) {
                addModifier(bracketed[1]);
                name = name.slice(bracketed[0].length);
            } else {
                const size = name.match(SIZE_RE);
                if (size) {
                    addModifier(size[1]);
                    name = name.slice(size[0].length).trim();
                }
            }

            if (!takeUnit(UNIT_RE)) {
                const adjective = name.match(UNIT_ADJECTIVE_RE);
                if (adjective && UNIT_RE.test(name.slice(adjective[0].length))) {
                    name = name.slice(adjective[0].length);
                    takeUnit(UNIT_RE);
                    addModifier(adjective[1]);
                }
            }

            const extra = unit && name.match(EXTRA_MEASURE_RE);
            if (extra) {
                addModifier(extra[1] === '/' ? extra[2] : `plus ${extra[2]}`);
                name = name.slice(extra[0].length).trim();
            }
        } else {
            takeUnit(LOOSE_UNIT_RE);
        }
    }

    // Preparation after a comma or a spaced dash
    let after = '';
    const comma = findNameComma(name);
    const dash = name.search(/\s[-—]\s/);
    const cut = comma === -1 ? dash : (dash === -1 ? comma : Math.min(comma, dash));
    if (cut > 0) {
        after = name.slice(cut).replace(/^\s*[,—-]\s*/, '');
        name = name.slice(0, cut);
    }

    // Bracketed text, but not the "(s)" in "onion(s)"
    const bracketRe = /(^|[^a-z])\(([^()]*)\)|([a-z])\((?!e?s\))([^()]*)\)/i;
    let bracket;
    while ((bracket = name.match(bracketRe))) {
        addModifier(bracket[2] !== undefined ? bracket[2] : bracket[4]);
        name = name.replace(bracket[0], (bracket[1] || bracket[3] || '') + ' ');
    }
    const unclosed = name.match(/\s\(([^)]*)$/);
    if (unclosed) {
        addModifier(unclosed[1]);
        name = name.slice(0, unclosed.index);
    }

    const trailing = name.trim().match(TRAILING_MODIFIER_RE);
    if (trailing) {
        name = trailing[1];
        addModifier(trailing[2]);
    }
    addModifier(after);

    name = name.replace(/^\s*of\s+/i, '').replace(/\*+/g, '').replace(/\s+/g, ' ').replace(/^[\s,.]+|[\s,;:]+$/g, '').trim();

    // "3 cloves" on its own is the spice, not a unit
    if (!name && unit) {
        name = unit;
        unit = null;
    }

    return {
        raw,
        quantity,
        unit,
        name: name || 'Unknown Item',
        modifier: modifiers.length ? modifiers.join(', ') : null
    };
};
