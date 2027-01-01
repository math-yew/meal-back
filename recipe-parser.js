// Turns pasted recipe text into structured data using hand-written rules.
// Plain script: works from a <script> tag (window.RecipeParser) and from Node (require).
(function (root) {
    'use strict';

    // ------------------------------------------------------------------
    // 1. TEXT CLEAN-UP
    // ------------------------------------------------------------------
    const FRACTIONS = {
        '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5',
        '⅙': '1/6', '⅚': '5/6', '⅐': '1/7', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅑': '1/9', '⅒': '1/10'
    };

    const normalizeFractions = (text) => text
        .replace(/(\d?)[ \t]*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅐⅛⅜⅝⅞⅑⅒])(?=([a-z])?)/gi, (m, digit, frac, letter, offset) => {
            const lead = digit ? digit + ' ' : (/^[ \t]/.test(m) ? ' ' : '');
            return lead + FRACTIONS[frac] + (letter ? ' ' : '');
        })
        .replace(/(\d)\s*⁄\s*(\d)/g, '$1/$2');

    const cleanLine = (line) => normalizeFractions(line)
        .replace(/[\u200B-\u200D\u2060\uFEFF\uFE0F]/g, '')
        .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\t]/g, ' ')
        .replace(/[\u2010-\u2013\u2212]/g, '-')
        .replace(/(\d)\s*—\s*(?=\d)/g, '$1-')
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/__(.+?)__/g, '$1')
        .trim()
        .replace(/^#{1,6}\s+/, '')
        .replace(/^(?:(?:[*•●○◦▪▫■□▢☐☑☒✓✔‣⁃·]|-(?!\d)|\[[ x]?\])\s*)+/i, '')
        .replace(/\s+/g, ' ')
        .trim();

    // ------------------------------------------------------------------
    // 2. NUMBERS AND UNITS
    // ------------------------------------------------------------------
    const NUM = '(?:\\d+(?:\\s+|-|\\s+and\\s+|\\s*&\\s*)\\d+\\/\\d+|\\d+\\/\\d+|\\d{1,3}(?:,\\d{3})+(?!\\d)|\\d+[.,]\\d+|\\d+|\\.\\d+)';
    const RANGE = `${NUM}(?:\\s*(?:-|\\bto\\b|\\bor\\b)\\s*${NUM})?`;
    const NUMBER_WORDS = {
        one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12
    };
    const NUMBER_WORD_RE = new RegExp(`^(${Object.keys(NUMBER_WORDS).join('|')})\\b(?!-?\\s*spice)`, 'i');

    // "1-1/2" and "1 and 1/2" become "1 1/2"; "1,000" becomes "1000"; "1,5" becomes "1.5"
    const tidyNumber = (text) => text.trim()
        .replace(/^(\d+)(?:\s*-\s*|\s+and\s+|\s*&\s*|\s+)(\d+\/\d+)$/, '$1 $2')
        .replace(/,(?=\d{3}(?!\d))/g, '')
        .replace(/,/, '.');

    const splitRange = (text) => {
        const match = text.match(new RegExp(`^(${NUM})(?:\\s*(?:-|to|or)\\s*(${NUM}))?$`, 'i'));
        return match ? [match[1], match[2]].filter(Boolean).map(tidyNumber) : [tidyNumber(text)];
    };

    const toNumber = (text) => tidyNumber(text).split(' ').reduce((sum, part) => {
        const [top, bottom] = part.split('/').map(Number);
        return sum + (bottom ? top / bottom : top);
    }, 0);

    const WEIGHT = 'ounces?|oz|pounds?|lbs?|grams?|gr|g|kilograms?|kilos?|kgs?|milligrams?|mg';
    const VOLUME = 'fluid ounces?|fl\\.? ?oz|milliliters?|millilitres?|mls?|centiliters?|centilitres?|cl|deciliters?|decilitres?|dl|' +
        'liters?|litres?|l|cups?|tablespoons?|tbsps?|tbs|tbl|teaspoons?|tsps?|quarts?|qts?|pints?|pts?|gallons?|gals?|c|t';
    const CONTAINER = 'cans?|tins?|jars?|bottles?|packages?|packets?|packs?|pkgs?|pkts?|boxe?s?|bags?|cartons?|containers?|envelopes?|tubs?|tubes?|blocks?|logs?|sachets?';
    const COUNT = 'cloves?|sticks?|slices?|sprigs?|bunch(?:es)?|heads?|stalks?|ribs?|ears?|pieces?|knobs?|sheets?|cubes?|scoops?|' +
        'wedges?|strips?|loaf|loaves|dozen|inch(?:es)?|cm|pinch(?:es)?|dash(?:es)?|splash(?:es)?|drizzles?|handfuls?|drops?';
    const unitRe = (units) => new RegExp(`^((?:${units})(?:\\(e?s\\))?)(\\.)?(?=[\\s,(/+]|$)`, 'i');
    const ANY_UNIT = `${VOLUME}|${WEIGHT}|${CONTAINER}|${COUNT}`;
    const UNIT_RE = unitRe(ANY_UNIT);
    const LOOSE_UNIT_RE = unitRe('pinch(?:es)?|dash(?:es)?|splash(?:es)?|drizzles?|handfuls?|knobs?');
    const UNIT_ADJECTIVE_RE = /^((?:heaping|heaped|scant|level|generous|rounded|packed|large|medium|small|big|good)(?:\s+(?:large|small))?)\s+/i;
    const SIZE_UNIT = `${WEIGHT}|fl\\.? ?oz|fluid ounces?|mls?|liters?|litres?|l|inch(?:es)?|in|cm|quarts?`;
    // "14-oz can": a size directly in front of a container
    const SIZED_CONTAINER_RE = new RegExp(
        `^(${RANGE}\\s*-?\\s*(?:${SIZE_UNIT})\\.?)\\s+(?=(?:can|tin|jar|bottle|package|packet|pack|pkg|box|bag|carton|container|envelope|tub|tube|block|log|piece|knob|stick)\\b)`, 'i');
    // "6-ounce" following a count, as in "2 6-ounce fillets"
    const SIZE_RE = new RegExp(`^(${RANGE}\\s*-?\\s*(?:${SIZE_UNIT})\\.?)(?=\\s)`, 'i');
    const EXTRA_MEASURE_RE = new RegExp(`^(\\/|\\+|plus|and|&)\\s*(${RANGE}\\s*-?\\s*(?:${ANY_UNIT}))\\.?(?=[\\s,(]|$)`, 'i');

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

    const parseIngredientLine = (line) => {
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

    // ------------------------------------------------------------------
    // 4. TIMES AND SERVINGS
    // ------------------------------------------------------------------
    const TIME_UNIT = '(?:days?|hours?|hrs?|h|minutes?|mins?|m)(?![a-z])\\.?';
    const DURATION_PART = `${RANGE}\\s*-?\\s*${TIME_UNIT}(?:\\s+${TIME_UNIT})*`;
    const DURATION = `(?:(?:about|approx\\.?|approximately|around|less than|under|up to|~)\\s*)?` +
        `(?:\\d{1,2}:\\d{2}(?!\\d)|${DURATION_PART}(?:[\\s,]*(?:and\\s+|&\\s*)?${DURATION_PART})*)`;

    const parseTimeToMinutes = (timeStr) => {
        if (!timeStr) return null;
        const text = normalizeFractions(timeStr).replace(/[\u2010-\u2013]/g, '-');
        const clock = text.match(/(?:^|[^\d])(\d{1,2}):(\d{2})(?!\d)/);
        if (clock) return (Number(clock[1]) * 60 + Number(clock[2])) || null;

        let total = 0;
        const partRe = new RegExp(`(${RANGE})\\s*-?\\s*(d|h|m)[a-z]*`, 'gi');
        for (const [, amount, unit] of text.matchAll(partRe)) {
            const size = { d: 1440, h: 60, m: 1 }[unit.toLowerCase()];
            total += Math.max(...splitRange(amount).map(toNumber)) * size;
        }
        return total > 0 ? Math.round(total) : null;
    };

    const TIME_LABELS = [
        ['prepTimeMin', 'prep(?:aration)?(?:[ -]?time)?'],
        ['cookTimeMin', '(?:cook|cooking|bake|baking)(?:[ -]?time)?'],
        ['totalTimeMin', '(?:total(?:[ -]?time)?|ready in)'],
        // Recognised so the line isn't mistaken for something else, but the JSON has no field for it
        [null, '(?:chill(?:ing)?|rest(?:ing)?|ris(?:e|ing)|proof(?:ing)?|marinat(?:e|ing)|additional|inactive|active|hands-on|cool(?:ing)?|freez(?:e|ing)|soak(?:ing)?|stand(?:ing)?)(?:[ -]?time)?']
    ];
    const SERVING_LABEL = '(?:serves|servings?|yields?|makes|portions?|feeds)';
    const SERVING_AMOUNT = `(?:(?:about|approx\\.?|approximately|around|up to|~)\\s*)?(${RANGE}|${Object.keys(NUMBER_WORDS).join('|')})`;

    const buildServings = (amount, unitText) => {
        const word = NUMBER_WORDS[amount.toLowerCase()];
        let quantity = word || Math.floor(Math.min(...splitRange(amount).map(toNumber)));
        let unit = (unitText || '').trim().replace(/[.,;:]+$/, '');
        const dozen = unit.match(/^dozen\s*/i);
        if (dozen) {
            quantity = word ? word * 12 : Math.round(Math.min(...splitRange(amount).map(toNumber)) * 12);
            unit = unit.slice(dozen[0].length);
        }
        if (!unit || /serv|portion/i.test(unit) || /^(?:as|to|with|and|or|for|generously)\b/i.test(unit)) unit = null;
        return { quantity, unit };
    };

    // Returns the metadata in a line only when the line holds nothing else, so prose is never mistaken for it
    const readMetadataLine = (line) => {
        if (line.length > 160) return null;
        const found = {};
        let rest = line.replace(/\([^)]*\)/g, ' ').replace(/(\d+)\s*h\s*(\d{1,2})(?![\d:]|\s*[a-z])/gi, '$1h $2m');
        let matched = false;

        const takeTimes = (valueFirst) => {
            for (const [field, label] of TIME_LABELS) {
                const regex = valueFirst
                    ? new RegExp(`(${DURATION})\\s+(?:of\\s+)?${label}(?![a-z])`, 'i')
                    : new RegExp(`(?:^|[^a-z])${label}\\s*[:\\-]?\\s*(${DURATION})`, 'i');
                const match = rest.match(regex);
                if (!match) continue;
                matched = true;
                if (field) found[field] = parseTimeToMinutes(match[1]);
                rest = rest.replace(match[0], ' | ');
            }
        };
        const startsWithNumber = /^\s*\d/.test(rest);
        takeTimes(startsWithNumber);
        takeTimes(!startsWithNumber);

        rest = rest.replace(/\bcalories\s*:?\s*\d+(?:\s*k?cal)?\b|\b\d+\s*(?:k?cal|calories)\b/gi, ' | ');

        const labelled = rest.match(new RegExp(`(?:^|[^a-z])${SERVING_LABEL}\\s*[:\\-]?\\s*${SERVING_AMOUNT}(?![\\d/%])\\s*((?:\\d+-inch\\s+)?[a-z][a-z' -]{0,30})?`, 'i'));
        const plain = !labelled && rest.match(new RegExp(`(?:^|[^a-z\\d])${SERVING_AMOUNT}\\s+(servings?|portions?|people|persons)\\b`, 'i'));
        const servings = labelled || plain;
        if (servings) {
            matched = true;
            found.servings = buildServings(servings[1], servings[2]);
            rest = rest.replace(servings[0], ' | ');
        }

        if (!matched) return null;
        const leftover = rest.replace(/\bplus\b.*$/i, '').replace(/[^a-z\d]+/gi, '');
        return leftover ? null : found;
    };

    // A label with its value on a later line: { field } or null
    const readLoneLabel = (line) => {
        const text = line.replace(/\s*:\s*$/, '');
        for (const [field, label] of TIME_LABELS) {
            if (new RegExp(`^${label}$`, 'i').test(text)) return { kind: 'time', field };
        }
        return new RegExp(`^${SERVING_LABEL}$`, 'i').test(text) ? { kind: 'servings' } : null;
    };

    const readLoneValue = (label, line) => {
        if (label.kind === 'time') {
            return new RegExp(`^${DURATION}$`, 'i').test(line) ? { [label.field || 'ignored']: parseTimeToMinutes(line) } : null;
        }
        const match = line.replace(/\([^)]*\)/g, '').trim().match(new RegExp(`^${SERVING_AMOUNT}(?![\\d/%:])\\s*([a-z][a-z' -]{0,30})?$`, 'i'));
        if (!match || new RegExp(`^${DURATION}$`, 'i').test(line)) return null;
        return { servings: buildServings(match[1], match[2]) };
    };

    // Handles "Prep Time / 15 mins" and also several labels followed by the same number of values
    const readSplitMetadata = (lines, start) => {
        const labels = [];
        while (start + labels.length < lines.length) {
            const label = readLoneLabel(lines[start + labels.length].text);
            if (!label) break;
            labels.push(label);
        }
        // Try the longest group of labels first
        for (let count = labels.length; count > 0; count--) {
            let at = start + count;
            const found = {};
            const complete = labels.slice(0, count).every(label => {
                if (at >= lines.length) return false;
                // "15" and "mins" may be on separate lines
                const joined = at + 1 < lines.length ? `${lines[at].text} ${lines[at + 1].text}` : null;
                let value = readLoneValue(label, lines[at].text);
                let used = 1;
                if (!value && label.kind === 'time' && joined) {
                    value = readLoneValue(label, joined);
                    used = 2;
                }
                if (!value) return false;
                for (const key of Object.keys(value)) if (!(key in found)) found[key] = value[key];
                at += used;
                return true;
            });
            if (complete) return { found, used: at - start };
        }
        return null;
    };

    // ------------------------------------------------------------------
    // 5. RECOGNISING LINES
    // ------------------------------------------------------------------
    const HEADER_RULES = [
        ['other', /^(?:ingredient|recipe) (?:notes?|tips|substitutions?|swaps)(?: (?:and|&) .+)?$/, line => /^ingredient/.test(line)],
        ['ingredients', /^(?:the |recipe |main |key |all )?ingredients?(?: list| needed| for .{1,40})?$|^(?:what )?you(?:'ll| will)? need(?: for .{1,40})?$|^shopping list$/],
        ['ingredients', /^(?:[a-z'&-]+ ){1,4}ingredients$/],
        ['instructions', /^(?:the |recipe |cooking |baking |step[- ]by[- ]step )?(?:instructions?|directions?|method|preparation|procedure|steps?)$/],
        ['instructions', /^(?:[a-z'&-]+ ){1,3}(?:instructions|directions)$/],
        ['howto', /^(?:how to (?:make|cook|prepare|bake)|let's (?:make|cook|bake))\b.{0,50}$/],
        ['notes', /^(?:(?:recipe|cook's|chef's|baker's|my|helpful|top|expert|pro|cooking|baking|serving) )?(?:notes?|tips?)(?: (?:and|&) (?:notes?|tips?|tricks|variations|substitutions|storage))?$|^tips for success$/],
        ['storage', /^(?:storage|storing|how to store|to store|make[- ]ahead|variations?|substitutions?|freezing|reheating|storage .{0,30})$/],
        ['other', /^(?:nutrition(?:al)?(?: facts| info(?:rmation)?)?(?: \w+ serving)?|equipment|tools|special equipment|video|frequently asked questions|faqs?|did you make this(?: recipe)?|related(?: recipes)?|you (?:may|might) also like|more .{0,30}recipes?.{0,20}|why you'll love .{0,40}|about this recipe|share this.{0,20}|reader interactions|leave a (?:comment|reply|review)|join the conversation)$/],
        ['comments', /^(?:\d[\d,]* )?(?:comments?|reviews?|responses|ratings (?:and|&) reviews|reviews (?:and|&) ratings)$/]
    ];

    const headerType = (line) => {
        if (line.length > 70) return null;
        const text = line.toLowerCase()
            .replace(/\([^)]*\)/g, ' ')
            .replace(/(?:\s*\b\d+(?:\/\d+)?x\b)+\s*$/, '')
            .replace(/[^a-z\d'&,. -]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        for (const [type, regex, extra] of HEADER_RULES) {
            if (regex.test(text) && (!extra || extra(text))) return type;
        }
        return null;
    };

    // "Directions: Preheat the oven" holds a header and content
    const INLINE_HEADER_RE = /^(ingredients|instructions|directions|method|preparation)\s*:\s+(\S.*)$/i;
    const INLINE_NOTE_RE = /^(?:(?:recipe|cook's|chef's)\s+)?(?:notes?|tips?|pro tip)\s*:\s*(\S.*)$/i;

    const CLUTTER_RES = [
        /^(?:save|saved|print|pin|share|email|rate)(?: (?:it|this|recipe|this recipe|the recipe))*!?$/i,
        /^(?:jump|skip) to\b.{0,40}$/i,
        /^(?:back to|return to) .{1,30}$/i,
        /^(?:search|search\.\.\.|open modal|image|video|buy now|buy ingredients|shop ingredients|copy ingredients(?: list)?|menu|home|recipes?|close|next|previous|log ?in|sign (?:in|up)|subscribe|advertisement|ad|sponsored|(?:us customary|us units?|metric)(?: ?[|/-]? ?(?:us customary|us units?|metric))?|i made it|scale|select all|deselect all)$/i,
        /^(?:add|write|leave) (?:a |your )?(?:photo|review|note|rating|comment)s?.{0,20}$/i,
        /^add (?:all )?(?:ingredients )?to (?:cart|shopping list|collection|favorites|basket).{0,20}$/i,
        /^(?:read|show|view|see|load) (?:more|less|all)\b.{0,30}$/i,
        /^(?:cook mode|keep (?:your |the )?screen|prevent your screen)\b.*$/i,
        /^(?:\d+(?:\.\d+|\/\d+)?x\s*)+$/i,
        /^(?:facebook|twitter|pinterest|instagram|whatsapp|tiktok|youtube|reddit|flipboard)$/i,
        /^(?:follow us|follow me|tag @|tag us|mention @)\b.*$/i,
        /^(?:photo|image|video)?\s*(?:credit|courtesy)\b.{0,60}$/i,
        /^(?:photo|image|photograph)s? (?:by|from)\b.{0,60}$/i,
        /^(?:photo|image)s?\s*:.{0,60}$/i,
        /^(?:©|copyright\b|all rights reserved)/i,
        /^(?:dotdash meredith|getty images)\b.{0,40}$/i,
        /^https?:\/\/\S+$/i,
        /\baffiliate links?\b|\bas an amazon associate\b/i,
        /^oops! something went wrong/i,
        /^[\s\d.,()/]*[★☆⭐].{0,60}$/,
        /^\d(?:\.\d+)?\s*(?:stars?|out of 5|\/\s*5|from [\d,]+ (?:votes?|reviews?|ratings?)).{0,40}$/i,
        /^\(?[\d,.]+k?\)?\s*(?:reviews?|ratings?|votes?|comments?|photos?|shares?|saves|pins)\)?$/i,
        /^[\d,.]+\s*(?:k?cal(?:ories)?)\b.{0,30}$/i,
        /^calories\s*:?\s*[\d,.]+.{0,20}$/i,
        /^serving size\b.{0,40}$/i,
        /^(?:course|cuisine|category|author|diet|keywords?|difficulty|skill level|cost)\s*:.{0,100}$/i,
        /fresh meat case|perdue® fresh/i
    ];
    const NUTRIENTS = '(?:total |saturated |sat\\.? ?|trans |unsaturated |polyunsaturated |monounsaturated )?(?:fat|carbohydrates?|carbs?|proteins?|sodium|fib(?:er|re)|cholesterol|potassium|calcium|iron|vitamin [a-z]\\d*';
    const nutritionRes = (names) => [
        new RegExp(`^${names})\\s*:?\\s*[\\d.,]+\\s*(?:g|mg|mcg|iu|%)?(?:\\s*\\d+\\s*%)?$`, 'i'),
        new RegExp(`^[\\d.,]+\\s*(?:g|mg|mcg|iu|%)\\s*${names})$`, 'i')
    ];
    const NUTRITION_RES = nutritionRes(NUTRIENTS);
    const NUTRITION_WITH_SUGAR_RES = nutritionRes(NUTRIENTS + '|sugars?');
    const BYLINE_RE = /^(?:(?:recipe |written |submitted |posted |tested |reviewed |published )?by|author|updated|last updated|published|posted)\b.{0,60}$/i;
    const DATE_RE = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2},? \d{4}$/i;

    const isClutter = (line, section) => {
        if (CLUTTER_RES.some(regex => regex.test(line))) return true;
        if (section === 'ingredients') return false; // "200 g sugar" is an ingredient there
        const nutrition = section ? NUTRITION_WITH_SUGAR_RES : NUTRITION_RES;
        if (nutrition.some(regex => regex.test(line))) return true;
        if (section) return false;
        return BYLINE_RE.test(line) || DATE_RE.test(line) || /\s[>»›]\s/.test(line) || /^\(?[\d.,]+\)?$/.test(line);
    };

    const VERB_RE = new RegExp('^(?:(?:gently|lightly|carefully|slowly|finely|thinly|generously|evenly|quickly|immediately|then|next|finally|now)[, ]+)*(?:' +
        '(?:add|allow|arrange|assemble|bake|beat|blend|boil|braise|break|bring|broil|brown|brush|chill|chop|coat|combine|continue|cook|cool|cover|cut|' +
        'deglaze|dice|discard|dissolve|divide|drain|drizzle|drop|dust|fill|flip|fold|form|freeze|fry|garnish|grate|grill|heat|increase|knead|ladle|lay|leave|let|' +
        'line|lower|make|marinate|mash|measure|melt|microwave|mince|mix|move|pat|peel|place|poach|pour|preheat|prepare|press|process|pulse|put|reduce|refrigerate|' +
        'remove|repeat|reserve|return|rinse|rub|saut[eé]|scatter|scoop|scrape|sear|separate|serve|set|shake|shape|shred|sift|simmer|slice|soak|spoon|spread|sprinkle|' +
        'squeeze|steam|stir|store|strain|taste|thread|top|toss|transfer|trim|turn|use|warm|wash|whip|whisk|wrap)\\b' +
        '|(?:cream|butter|toast|roast|roll|season|grease|salt|oil|flour|crumble|stuff|dredge)\\s+(?:the|a|an|together|both|each|your|with|until|in|on)\\b)', 'i');
    const LEAD_IN_RE = /^(?:in|on|using|once|when|while|after|meanwhile|if|then|next|finally|to (?:make|prepare|assemble|serve))\b/i;
    const STEP_DETAIL_RE = /\b(?:the|until|into|together|oven|minutes?|over|aside|well)\b|\.$/i;
    const STEP_NUMBER_RE = /^(?:step\s*)?\d{1,2}\s*[.):-]\s+(?=\S)/i;
    const STEP_LABEL_RE = /^(?:(step)\s*)?(\d{1,2})(?:\s*of\s*\d+)?\s*[.):]?$/i;

    const wordCount = (text) => text.split(/\s+/).filter(Boolean).length;

    // Clearly an instruction, whatever section it sits in
    const looksLikeStep = (line) => {
        if (/^step\s*\d+/i.test(line)) return true;
        const numbered = STEP_NUMBER_RE.test(line);
        const text = line.replace(STEP_NUMBER_RE, '');
        if (VERB_RE.test(text)) return numbered || STEP_DETAIL_RE.test(text);
        return LEAD_IN_RE.test(text) && wordCount(text) >= 6;
    };

    const looksLikeProse = (line) => line.length > 160 || (/[.!?]$/.test(line) && wordCount(line) > 7);

    // Starts with an amount and reads like an ingredient. Returns 0 (no), 1 (amount only), 2 (amount and unit)
    const ingredientScore = (line) => {
        if (STEP_NUMBER_RE.test(line) || looksLikeProse(line) || looksLikeStep(line) || line.endsWith(':')) return 0;
        const parsed = parseIngredientLine(line);
        if (!parsed || !parsed.quantity || parsed.name === 'Unknown Item') return 0;
        if (/^(?:an?|half|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i.test(line) && !parsed.unit) return 0;
        return parsed.unit ? 2 : 1;
    };

    const COMPONENT_RE = /^(?:the )?(?:sauce|toppings?|garnish(?:es)?|dressing|filling|frosting|icing|glaze|dough|batter|marinade|crust|cake|base|salad|streusel|crumble|syrup|broth|rub|optional|to serve|for serving|to garnish)$/i;
    // Rarely listed as an ingredient without an amount, so safe to read as headings ("Vanilla Buttercream")
    const COMPONENT_ENDING_RE = /^(?:[a-z'&-]+ ){1,3}(?:buttercream|frosting|icing|glaze|marinade|filling|dough|batter|topping|streusel)$/i;
    const isIngredientSubheading = (line, next, title, isFirst) => {
        if (/^[\d]/.test(line)) return false;
        if (line.endsWith(':')) return true;
        if (/^for (?:the|a|an|your)\b/i.test(line) && wordCount(line) <= 7) return true;
        if (!next || !/^\d/.test(next)) return false;
        if (isFirst && title && title.toLowerCase().includes(line.toLowerCase())) return true;
        return COMPONENT_RE.test(line) || COMPONENT_ENDING_RE.test(line) || (/[A-Z]{3}/.test(line) && line === line.toUpperCase() && next !== next.toUpperCase());
    };

    // ------------------------------------------------------------------
    // 6. REPEATED SECTIONS
    // ------------------------------------------------------------------
    const contentWords = (texts) => new Set(texts.join(' ').toLowerCase().match(/[a-z]{4,}/g) || []);
    const overlap = (a, b) => {
        const smaller = Math.min(a.size, b.size);
        return smaller ? [...a].filter(word => b.has(word)).length / smaller : 0;
    };

    // Splits blocks into those to use and those that repeat, or are less complete than, another
    const chooseBlocks = (blocks, isRepeat, isBetter) => {
        const kept = [];
        const dropped = [];
        for (const block of blocks) {
            const rivalAt = kept.findIndex(other => isRepeat(block, other));
            if (rivalAt === -1) kept.push(block);
            else if (isBetter(block, kept[rivalAt])) dropped.push(...kept.splice(rivalAt, 1, block));
            else dropped.push(block);
        }
        return { kept, dropped };
    };

    const measuredShare = (block) => block.items.filter(item => item.parsed.quantity).length / block.items.length;

    const chooseIngredientBlocks = (blocks) => chooseBlocks(blocks,
        (a, b) => {
            const [low, high] = [measuredShare(a), measuredShare(b)].sort((x, y) => x - y);
            if (low < 0.3 && high >= 0.5) return true;
            return overlap(contentWords(a.items.map(i => i.parsed.name)), contentWords(b.items.map(i => i.parsed.name))) >= 0.6;
        },
        (a, b) => {
            const measured = (block) => measuredShare(block) * block.items.length;
            return measured(a) > measured(b);
        });

    const chooseInstructionBlocks = (blocks) => chooseBlocks(blocks,
        (a, b) => {
            const limit = a.howto !== b.howto ? 0.35 : 0.6;
            return overlap(contentWords(a.items.map(i => i.text)), contentWords(b.items.map(i => i.text))) >= limit;
        },
        (a, b) => {
            if (a.howto !== b.howto) return b.howto;
            return a.items.map(i => i.text).join(' ').length > b.items.map(i => i.text).join(' ').length;
        });

    // ------------------------------------------------------------------
    // 7. MAIN PARSER
    // ------------------------------------------------------------------
    const parseRecipeText = (rawText) => {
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

    // ------------------------------------------------------------------
    // 8. RECIPE FORM VALUES
    // ------------------------------------------------------------------
    // Column sizes from db/schema.sql
    const MAX = { title: 100, servingsUnit: 45, name: 100, unit: 50, modifier: 50 };

    // Converts parsed text to what RecipeForm holds. Anything the form has no room for goes in `unused`.
    const toFormValues = (rawText) => {
        const { recipe, skipped } = parseRecipeText(rawText);
        const { prepTimeMin, cookTimeMin, totalTimeMin, servings } = recipe.metadata;
        const unused = [...skipped];

        const fit = (text, max) => {
            if (!text || text.length <= max) return text || '';
            unused.push(text);
            return text.slice(0, max).trim();
        };

        const ingredients = recipe.ingredients.map(item => {
            let amount = '';
            const modifiers = item.modifier ? item.modifier.split(', ') : [];
            if (item.quantity) {
                // Amounts are single decimals: use the top of a range and keep the range as a modifier
                const numbers = item.quantity.split('-').map(toNumber);
                amount = String(Math.round(Math.max(...numbers) * 100) / 100);
                if (numbers.length > 1) modifiers.unshift(item.quantity);
            }

            let modifier = '';
            const tooLong = [];
            for (const part of modifiers) {
                const joined = modifier ? `${modifier}, ${part}` : part;
                if (joined.length <= MAX.modifier) modifier = joined;
                else tooLong.push(part);
            }
            if (tooLong.length) unused.push(`${item.name}: ${tooLong.join(', ')}`);

            const unnamed = item.name === 'Unknown Item';
            if (unnamed) unused.push(item.raw);
            return { name: unnamed ? '' : fit(item.name, MAX.name), amount, unit: fit(item.unit, MAX.unit), modifier };
        });

        if (totalTimeMin && totalTimeMin !== (prepTimeMin || 0) + (cookTimeMin || 0)) {
            unused.push(`Total time: ${totalTimeMin} minutes`);
        }

        const notes = recipe.notes.length ? `Notes:\n${recipe.notes.join('\n')}` : '';
        return {
            found: ingredients.length > 0 || Boolean(recipe.instructions),
            formData: {
                title: recipe.title === 'Untitled Recipe' ? '' : fit(recipe.title, MAX.title),
                instructions: [recipe.instructions, notes].filter(Boolean).join('\n\n'),
                prep_time_minutes: prepTimeMin || '',
                cooking_time_minutes: cookTimeMin || '',
                servings: servings.quantity || '',
                servings_unit: fit(servings.unit, MAX.servingsUnit)
            },
            ingredients,
            unused
        };
    };

    // ------------------------------------------------------------------
    // 9. AMOUNTS
    // ------------------------------------------------------------------
    // Amounts are stored as DECIMAL(10,2), so 1/3 is saved as 0.33. A value is treated as one of
    // these fractions only when its hundredths match exactly; 0.35 stays 0.35.
    const MAX_AMOUNT = 99999999.99;
    const toHundredths = (value) => Math.round(value * 100 + 1e-7);
    const COMMON_FRACTIONS = new Map(['1/2', '1/3', '2/3', '1/4', '3/4', '1/8', '3/8', '5/8', '7/8']
        .map(text => [toHundredths(toNumber(text)), text]));
    const FRACTION_SYMBOLS = Object.fromEntries(Object.entries(FRACTIONS).map(([symbol, text]) => [text, symbol]));

    // Reads a typed amount ("1 1/2", "1½", "0.5") as the number to store. Blank gives null, unusable text NaN.
    const parseAmount = (input) => {
        const text = normalizeFractions(String(input ?? '')).trim();
        if (!text) return null;
        if (!new RegExp(`^${NUM}$`, 'i').test(text) || /\/0+$/.test(text)) return NaN;
        const value = toNumber(text);
        const stored = toHundredths(value) / 100;
        return stored > MAX_AMOUNT || (value > 0 && stored === 0) ? NaN : stored;
    };

    // Splits a stored amount into { whole, fraction: '1/3' or undefined, hundredths }
    const splitAmount = (value) => {
        const total = toHundredths(parseFloat(value) || 0);
        const hundredths = total % 100;
        return { whole: Math.floor(total / 100), fraction: COMMON_FRACTIONS.get(hundredths), hundredths };
    };

    // The number a stored amount stands for (0.33 is 1/3), so that totals add up
    const toExactAmount = (value) => {
        const { whole, fraction, hundredths } = splitAmount(value);
        return whole + (fraction ? toNumber(fraction) : hundredths / 100);
    };

    // Text for a stored amount: "1½" with symbols, "1 1/2" without. Nothing for a missing amount.
    const formatAmount = (value, { symbols = false } = {}) => {
        const { whole, fraction, hundredths } = splitAmount(value);
        if (!fraction) return whole || hundredths ? String((whole * 100 + hundredths) / 100) : '';
        if (symbols) return `${whole || ''}${FRACTION_SYMBOLS[fraction]}`;
        return whole ? `${whole} ${fraction}` : fraction;
    };

    const api = { parseRecipeText, parseIngredientLine, parseTimeToMinutes, toFormValues, parseAmount, toExactAmount, formatAmount };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.RecipeParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
