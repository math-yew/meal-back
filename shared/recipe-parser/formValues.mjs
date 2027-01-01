import { toNumber } from './numbers.mjs';
import { parseRecipeText } from './parse.mjs';

// ------------------------------------------------------------------
// 8. RECIPE FORM VALUES
// ------------------------------------------------------------------
// Column sizes from db/schema.sql
const MAX = { title: 100, servingsUnit: 45, name: 100, unit: 50, modifier: 50 };

// Converts parsed text to what RecipeForm holds. Anything the form has no room for goes in `unused`.
export const toFormValues = (rawText) => {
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
