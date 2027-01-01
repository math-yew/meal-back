import { useState } from 'react';
import { api } from '../../lib/api.js';
import { BUTTON, SOFT, QUIET_RED, CARD } from '../../lib/classNames.js';
import { confirmAction, toastFailure, toastSuccess } from '../../lib/messages.js';
import { HOME, leaveTo } from '../../lib/navigation.js';
import Amount from '../../components/Amount.jsx';
import Link from '../../components/Link.jsx';
import LoadStatus from '../../components/LoadStatus.jsx';
import RecipeFacts from '../../components/RecipeFacts.jsx';
import { useLoad } from '../../hooks/useLoad.js';
import { useMounted } from '../../hooks/useMounted.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';

const RecipeDetail = ({ id }) => {
    const load = useLoad(`/recipes/${id}`);
    const [cameFrom] = useState(() => history.state?.from);
    const [busy, setBusy] = useState(false);
    const mounted = useMounted();
    const recipe = load.data;
    usePageTitle(recipe?.title || 'Recipe');

    if (load.status !== 'ready') return <LoadStatus load={load} what="this recipe" missing="This recipe doesn't exist any more." />;

    const handleDelete = async () => {
        setBusy(true);
        try {
            // Deleting also takes the recipe out of meal lists, so say which ones
            const plans = await api('/meal-plans').catch(() => null);
            if (!mounted.current) return;
            const names = plans?.filter(plan => plan.Recipes?.some(r => r.id === recipe.id)).map(plan => `"${plan.name}"`);
            let effect = '';
            if (!names) effect = 'It will also be removed from any meal lists. ';
            else if (names.length) effect = `It will also be removed from ${names.length > 3 ? `${names.length} meal lists` : names.join(', ')}. `;
            const confirmed = await confirmAction({
                title: `Delete "${recipe.title}"?`,
                message: `${effect}This can't be undone.`,
                confirmLabel: 'Delete recipe',
                danger: true
            });
            if (!confirmed) return;
            await api(`/recipes/${id}`, { method: 'DELETE' });
            toastSuccess('Recipe deleted');
            if (mounted.current) leaveTo(HOME);
        } catch (err) {
            toastFailure(err, "Couldn't delete the recipe.");
        } finally {
            if (mounted.current) setBusy(false);
        }
    };

    const back = cameFrom === '/meal-lists' ? { to: cameFrom, label: 'Meal Lists' } : { to: HOME, label: 'Recipes' };
    return (
        <article className={CARD}>
            <Link to={back.to} className="inline-block text-gray-600 hover:text-gray-900 mb-6">← Back to {back.label}</Link>

            <div className="flex flex-wrap justify-between items-start gap-4 mb-8">
                <div className="min-w-0">
                    <h1 className="text-3xl md:text-4xl font-extrabold mb-2 break-words">{recipe.title}</h1>
                    <RecipeFacts recipe={recipe} className="flex gap-x-6 gap-y-1 text-gray-600 flex-wrap" />
                </div>
                <div className="flex gap-2">
                    <Link to={`/recipes/${id}/edit`} className={`${BUTTON} ${SOFT}`}>Edit</Link>
                    <button type="button" disabled={busy} onClick={handleDelete} className={`${BUTTON} ${QUIET_RED}`}>Delete</button>
                </div>
            </div>

            <div className="grid md:grid-cols-3 gap-8 md:gap-12">
                <section className="md:col-span-1">
                    <h2 className="text-lg font-bold mb-4 text-orange-700">Ingredients</h2>
                    {recipe.RecipeIngredients?.length ? (
                        <ul className="space-y-3">
                            {recipe.RecipeIngredients.map(ri => (
                                <li key={ri.id} className="border-b pb-2 border-gray-100 text-gray-800 break-words">
                                    <Amount amount={ri.amount} unit={ri.Unit?.name} />
                                    <span className="font-medium">{ri.Ingredient?.name}</span>
                                    {ri.Modifier?.name && <span className="text-gray-500 ml-2">({ri.Modifier.name})</span>}
                                </li>
                            ))}
                        </ul>
                    ) : <p className="text-gray-500">No ingredients yet.</p>}
                </section>
                <section className="md:col-span-2 min-w-0">
                    <h2 className="text-lg font-bold mb-4 text-orange-700">Instructions</h2>
                    {recipe.instructions
                        ? <p className="text-gray-800 leading-loose whitespace-pre-wrap break-words">{recipe.instructions}</p>
                        : <p className="text-gray-500">No instructions yet.</p>}
                </section>
            </div>
        </article>
    );
};

export default RecipeDetail;
