
const RecipeFacts = ({ recipe, className }) => (
    <div className={className}>
        {recipe.prep_time_minutes > 0 && <span>🕐 Prep: {recipe.prep_time_minutes} min</span>}
        {recipe.cooking_time_minutes > 0 && <span>⏲️ Cook: {recipe.cooking_time_minutes} min</span>}
        {recipe.servings > 0 && <span>👥 {recipe.servings} {recipe.servings_unit || (recipe.servings === 1 ? 'serving' : 'servings')}</span>}
    </div>
);

export default RecipeFacts;
