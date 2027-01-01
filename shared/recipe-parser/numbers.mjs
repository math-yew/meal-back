// ------------------------------------------------------------------
// 2. NUMBERS AND UNITS
// ------------------------------------------------------------------
export const NUM = '(?:\\d+(?:\\s+|-|\\s+and\\s+|\\s*&\\s*)\\d+\\/\\d+|\\d+\\/\\d+|\\d{1,3}(?:,\\d{3})+(?!\\d)|\\d+[.,]\\d+|\\d+|\\.\\d+)';
export const RANGE = `${NUM}(?:\\s*(?:-|\\bto\\b|\\bor\\b)\\s*${NUM})?`;
export const NUMBER_WORDS = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12
};
export const NUMBER_WORD_RE = new RegExp(`^(${Object.keys(NUMBER_WORDS).join('|')})\\b(?!-?\\s*spice)`, 'i');

// "1-1/2" and "1 and 1/2" become "1 1/2"; "1,000" becomes "1000"; "1,5" becomes "1.5"
const tidyNumber = (text) => text.trim()
    .replace(/^(\d+)(?:\s*-\s*|\s+and\s+|\s*&\s*|\s+)(\d+\/\d+)$/, '$1 $2')
    .replace(/,(?=\d{3}(?!\d))/g, '')
    .replace(/,/, '.');

export const splitRange = (text) => {
    const match = text.match(new RegExp(`^(${NUM})(?:\\s*(?:-|to|or)\\s*(${NUM}))?$`, 'i'));
    return match ? [match[1], match[2]].filter(Boolean).map(tidyNumber) : [tidyNumber(text)];
};

export const toNumber = (text) => tidyNumber(text).split(' ').reduce((sum, part) => {
    const [top, bottom] = part.split('/').map(Number);
    return sum + (bottom ? top / bottom : top);
}, 0);

export const WEIGHT = 'ounces?|oz|pounds?|lbs?|grams?|gr|g|kilograms?|kilos?|kgs?|milligrams?|mg';
export const VOLUME = 'fluid ounces?|fl\\.? ?oz|milliliters?|millilitres?|mls?|centiliters?|centilitres?|cl|deciliters?|decilitres?|dl|' +
    'liters?|litres?|l|cups?|tablespoons?|tbsps?|tbs|tbl|teaspoons?|tsps?|quarts?|qts?|pints?|pts?|gallons?|gals?|c|t';
const CONTAINER = 'cans?|tins?|jars?|bottles?|packages?|packets?|packs?|pkgs?|pkts?|boxe?s?|bags?|cartons?|containers?|envelopes?|tubs?|tubes?|blocks?|logs?|sachets?';
const COUNT = 'cloves?|sticks?|slices?|sprigs?|bunch(?:es)?|heads?|stalks?|ribs?|ears?|pieces?|knobs?|sheets?|cubes?|scoops?|' +
    'wedges?|strips?|loaf|loaves|dozen|inch(?:es)?|cm|pinch(?:es)?|dash(?:es)?|splash(?:es)?|drizzles?|handfuls?|drops?';
const unitRe = (units) => new RegExp(`^((?:${units})(?:\\(e?s\\))?)(\\.)?(?=[\\s,(/+]|$)`, 'i');
export const ANY_UNIT = `${VOLUME}|${WEIGHT}|${CONTAINER}|${COUNT}`;
export const UNIT_RE = unitRe(ANY_UNIT);
export const LOOSE_UNIT_RE = unitRe('pinch(?:es)?|dash(?:es)?|splash(?:es)?|drizzles?|handfuls?|knobs?');
export const UNIT_ADJECTIVE_RE = /^((?:heaping|heaped|scant|level|generous|rounded|packed|large|medium|small|big|good)(?:\s+(?:large|small))?)\s+/i;
const SIZE_UNIT = `${WEIGHT}|fl\\.? ?oz|fluid ounces?|mls?|liters?|litres?|l|inch(?:es)?|in|cm|quarts?`;
// "14-oz can": a size directly in front of a container
export const SIZED_CONTAINER_RE = new RegExp(
    `^(${RANGE}\\s*-?\\s*(?:${SIZE_UNIT})\\.?)\\s+(?=(?:can|tin|jar|bottle|package|packet|pack|pkg|box|bag|carton|container|envelope|tub|tube|block|log|piece|knob|stick)\\b)`, 'i');
// "6-ounce" following a count, as in "2 6-ounce fillets"
export const SIZE_RE = new RegExp(`^(${RANGE}\\s*-?\\s*(?:${SIZE_UNIT})\\.?)(?=\\s)`, 'i');
export const EXTRA_MEASURE_RE = new RegExp(`^(\\/|\\+|plus|and|&)\\s*(${RANGE}\\s*-?\\s*(?:${ANY_UNIT}))\\.?(?=[\\s,(]|$)`, 'i');
