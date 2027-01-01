import { FRACTIONS, normalizeFractions } from './text.mjs';
import { NUM, toNumber } from './numbers.mjs';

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
export const parseAmount = (input) => {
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
export const toExactAmount = (value) => {
    const { whole, fraction, hundredths } = splitAmount(value);
    return whole + (fraction ? toNumber(fraction) : hundredths / 100);
};

// Text for a stored amount: "1½" with symbols, "1 1/2" without. Nothing for a missing amount.
export const formatAmount = (value, { symbols = false } = {}) => {
    const { whole, fraction, hundredths } = splitAmount(value);
    if (!fraction) return whole || hundredths ? String((whole * 100 + hundredths) / 100) : '';
    if (symbols) return `${whole || ''}${FRACTION_SYMBOLS[fraction]}`;
    return whole ? `${whole} ${fraction}` : fraction;
};
