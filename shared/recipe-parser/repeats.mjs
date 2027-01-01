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

export const chooseIngredientBlocks = (blocks) => chooseBlocks(blocks,
    (a, b) => {
        const [low, high] = [measuredShare(a), measuredShare(b)].sort((x, y) => x - y);
        if (low < 0.3 && high >= 0.5) return true;
        return overlap(contentWords(a.items.map(i => i.parsed.name)), contentWords(b.items.map(i => i.parsed.name))) >= 0.6;
    },
    (a, b) => {
        const measured = (block) => measuredShare(block) * block.items.length;
        return measured(a) > measured(b);
    });

export const chooseInstructionBlocks = (blocks) => chooseBlocks(blocks,
    (a, b) => {
        const limit = a.howto !== b.howto ? 0.35 : 0.6;
        return overlap(contentWords(a.items.map(i => i.text)), contentWords(b.items.map(i => i.text))) >= limit;
    },
    (a, b) => {
        if (a.howto !== b.howto) return b.howto;
        return a.items.map(i => i.text).join(' ').length > b.items.map(i => i.text).join(' ').length;
    });
