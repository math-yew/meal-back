import { normalizeFractions } from './text.mjs';
import { RANGE, NUMBER_WORDS, splitRange, toNumber } from './numbers.mjs';

// ------------------------------------------------------------------
// 4. TIMES AND SERVINGS
// ------------------------------------------------------------------
const TIME_UNIT = '(?:days?|hours?|hrs?|h|minutes?|mins?|m)(?![a-z])\\.?';
const DURATION_PART = `${RANGE}\\s*-?\\s*${TIME_UNIT}(?:\\s+${TIME_UNIT})*`;
const DURATION = `(?:(?:about|approx\\.?|approximately|around|less than|under|up to|~)\\s*)?` +
    `(?:\\d{1,2}:\\d{2}(?!\\d)|${DURATION_PART}(?:[\\s,]*(?:and\\s+|&\\s*)?${DURATION_PART})*)`;

export const parseTimeToMinutes = (timeStr) => {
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
export const readMetadataLine = (line) => {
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
export const readSplitMetadata = (lines, start) => {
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
