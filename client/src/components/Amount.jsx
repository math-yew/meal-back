import * as RecipeParser from '../../../shared/recipe-parser/index.mjs';

const Amount = ({ amount, unit }) => {
    const text = [RecipeParser.formatAmount(amount, { symbols: true }), unit].filter(Boolean).join(' ');
    return text ? <span className="font-bold text-orange-700 mr-2">{text}</span> : null;
};

export default Amount;
