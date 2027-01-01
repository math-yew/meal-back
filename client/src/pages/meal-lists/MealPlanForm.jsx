import { useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import { BUTTON, SOLID, SOFT, GRAY, CARD } from '../../lib/classNames.js';
import { toastFailure, toastSuccess } from '../../lib/messages.js';
import { confirmDiscard, leaveTo, useUnsavedChanges } from '../../lib/navigation.js';
import Empty from '../../components/Empty.jsx';
import Field from '../../components/Field.jsx';
import Link from '../../components/Link.jsx';
import LoadStatus from '../../components/LoadStatus.jsx';
import SearchBox, { titleMatches } from '../../components/SearchBox.jsx';
import { useLoad } from '../../hooks/useLoad.js';
import { useMounted } from '../../hooks/useMounted.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';

const MealPlanForm = ({ plan }) => {
    const load = useLoad('/recipes', { cached: true });
    const [originalIds] = useState(() => plan?.Recipes?.map(r => r.id) || []);
    const [name, setName] = useState(plan?.name || '');
    const [selected, setSelected] = useState(() => plan?.Recipes || []); // recipes, newest pick first
    const panelHeading = useRef(null);
    const [search, setSearch] = useState('');
    const [saving, setSaving] = useState(false);
    const mounted = useMounted();

    const isSelected = (recipe) => selected.some(r => r.id === recipe.id);
    const sameRecipes = selected.length === originalIds.length && selected.every(r => originalIds.includes(r.id));
    useUnsavedChanges(name !== (plan?.name || '') || !sameRecipes);
    usePageTitle(plan ? `Edit ${plan.name}` : 'New meal list');

    const removeRecipe = (recipe) => setSelected(selected.filter(r => r.id !== recipe.id));
    const toggleRecipe = (recipe) => isSelected(recipe) ? removeRecipe(recipe) : setSelected([recipe, ...selected]);
    const removeFromPanel = (recipe) => {
        removeRecipe(recipe);
        panelHeading.current.focus({ preventScroll: true }); // the button that had focus is about to disappear
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await api(plan ? `/meal-plans/${plan.id}` : '/meal-plans', {
                method: plan ? 'PUT' : 'POST',
                body: { name: name.trim(), recipe_ids: selected.map(r => r.id) }
            });
            toastSuccess('Meal list saved');
            if (mounted.current) leaveTo('/meal-lists');
        } catch (err) {
            toastFailure(err, "Couldn't save your meal list. Nothing you entered was lost.");
        } finally {
            if (mounted.current) setSaving(false);
        }
    };
    const handleCancel = async () => { if (await confirmDiscard()) leaveTo('/meal-lists'); };

    const recipes = [...(load.data || [])].sort((a, b) => a.title.localeCompare(b.title));
    const shown = recipes.filter(r => titleMatches(r, search));
    return (
        <form onSubmit={handleSubmit} className={`${CARD} space-y-6`}>
            <h1 className="text-2xl font-bold">{plan ? 'Edit Meal List' : 'New Meal List'}</h1>
            <Field label="List name" required maxLength={100} placeholder="e.g. Camping trip, Next week" value={name} onChange={e => setName(e.target.value)} />

            {load.status === 'ready' && recipes.length === 0 ? (
                <Empty>
                    <p>You need a recipe before you can make a meal list.</p>
                    <Link to="/recipes/new" className={`${BUTTON} ${SOFT}`}>Add a recipe</Link>
                </Empty>
            ) : (
                <div className="grid md:grid-cols-[3fr_2fr] gap-6">
                    {/* Both columns have a set height, so picking a recipe never moves the row being clicked */}
                    <section aria-label="Your recipes" className="flex flex-col gap-3 min-w-0 h-[28rem]">
                        <h2 className="font-bold text-gray-700">Your recipes</h2>
                        {load.status !== 'ready' ? <LoadStatus load={load} what="your recipes" /> : (
                            <>
                                <SearchBox label="Search recipes" value={search} onChange={setSearch} />
                                <div className="flex-1 min-h-0 overflow-y-auto p-3 border rounded-xl bg-gray-50">
                                    {shown.length === 0 && (
                                        <div className="text-center py-8 space-y-4">
                                            <p className="text-gray-600 break-words">No recipes match "{search.trim()}".</p>
                                            <button type="button" onClick={() => setSearch('')} className={`${BUTTON} ${SOFT}`}>Clear search</button>
                                        </div>
                                    )}
                                    <ul className="space-y-2">
                                        {shown.map(r => {
                                            const added = isSelected(r);
                                            return (
                                                <li key={r.id}>
                                                    <button type="button" aria-pressed={added} onClick={() => toggleRecipe(r)}
                                                        className={`w-full flex items-center justify-between gap-3 p-3 text-left rounded-lg border transition ${added ? 'bg-orange-50 border-orange-300' : 'bg-white border-gray-200 hover:bg-orange-50'}`}>
                                                        <span className="font-medium text-gray-800 min-w-0 break-words">{r.title}</span>
                                                        {/* Hidden from screen readers, which announce aria-pressed instead */}
                                                        <span aria-hidden="true" className="shrink-0 text-sm font-bold text-orange-700">{added ? '✓ Added' : '+ Add'}</span>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </div>
                            </>
                        )}
                    </section>

                    {/* On phones this goes above the full list, so each pick is seen to land */}
                    <section aria-label="In this list" className="flex flex-col gap-3 min-w-0 h-52 md:h-[28rem] max-md:order-first">
                        <div className="flex justify-between items-baseline gap-4">
                            <h2 ref={panelHeading} tabIndex={-1} className="font-bold text-gray-700">In this list</h2>
                            <span role="status" className="text-sm text-gray-600">{selected.length} selected</span>
                        </div>
                        <div className="flex-1 min-h-0 overflow-y-auto p-3 border rounded-xl bg-orange-50">
                            {selected.length === 0 && <p className="text-sm text-gray-600">Nothing picked yet. Recipes you add will show up here.</p>}
                            <ul className="space-y-2">
                                {selected.map(r => (
                                    <li key={r.id} className="flex items-center justify-between gap-2 pl-3 bg-white rounded-lg border border-gray-200">
                                        <span className="py-2 font-medium text-gray-800 min-w-0 break-words">{r.title}</span>
                                        <button type="button" aria-label={`Remove ${r.title}`} onClick={() => removeFromPanel(r)}
                                            className="shrink-0 text-red-700 font-bold text-lg px-4 py-2 rounded-lg hover:bg-red-50">×</button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </section>
                </div>
            )}

            <div className="flex gap-4">
                <button type="submit" disabled={saving} className={`${BUTTON} ${SOLID} flex-1 py-3`}>
                    {saving ? 'Saving…' : plan ? 'Save Changes' : 'Save List'}
                </button>
                <button type="button" disabled={saving} onClick={handleCancel} className={`${BUTTON} ${GRAY} py-3`}>Cancel</button>
            </div>
        </form>
    );
};

export default MealPlanForm;
