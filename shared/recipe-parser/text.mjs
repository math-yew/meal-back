// ------------------------------------------------------------------
// 1. TEXT CLEAN-UP
// ------------------------------------------------------------------
export const FRACTIONS = {
    '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5',
    '⅙': '1/6', '⅚': '5/6', '⅐': '1/7', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8', '⅑': '1/9', '⅒': '1/10'
};

export const normalizeFractions = (text) => text
    .replace(/(\d?)[ \t]*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅐⅛⅜⅝⅞⅑⅒])(?=([a-z])?)/gi, (m, digit, frac, letter, offset) => {
        const lead = digit ? digit + ' ' : (/^[ \t]/.test(m) ? ' ' : '');
        return lead + FRACTIONS[frac] + (letter ? ' ' : '');
    })
    .replace(/(\d)\s*⁄\s*(\d)/g, '$1/$2');

export const cleanLine = (line) => normalizeFractions(line)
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
