import { useState } from 'react';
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
    const [selected, setSelected] = useState(originalIds);
    const [search, setSearch] = useState('');
    const [saving, setSaving] = useState(false);
    const mounted = useMounted();

    const sameRecipes = selected.length === originalIds.length && selected.every(id => originalIds.includes(id));
    useUnsavedChanges(name !== (plan?.name || '') || !sameRecipes);
    usePageTitle(plan ? `Edit ${plan.name}` : 'New meal list');

    const toggleRecipe = (id) =>
        setSelected(selected.includes(id) ? selected.filter(other => other !== id) : [...selected, id]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await api(plan ? `/meal-plans/${plan.id}` : '/meal-plans', {
                method: plan ? 'PUT' : 'POST',
                body: { name: name.trim(), recipe_ids: selected }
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

    const recipes = load.data || [];
    const shown = recipes.filter(r => titleMatches(r, search));
    return (
        <form onSubmit={handleSubmit} className={`${CARD} space-y-6`}>
            <h1 className="text-2xl font-bold">{plan ? 'Edit Meal List' : 'New Meal List'}</h1>
            <Field label="List name" required maxLength={100} placeholder="e.g. Camping trip, Next week" value={name} onChange={e => setName(e.target.value)} />

            <section aria-label="Recipes to include" className="space-y-3">
                <div className="flex justify-between items-baseline gap-4">
                    <h2 className="font-bold text-gray-700">Recipes to include</h2>
                    <span role="status" className="text-sm text-gray-600">{selected.length} selected</span>
                </div>
                {load.status !== 'ready' && <LoadStatus load={load} what="your recipes" />}
                {load.status === 'ready' && recipes.length === 0 && (
                    <Empty>
                        <p>You need a recipe before you can make a meal list.</p>
                        <Link to="/recipes/new" className={`${BUTTON} ${SOFT}`}>Add a recipe</Link>
                    </Empty>
                )}
                {recipes.length > 0 && (
                    <>
                        <SearchBox label="Search recipes" value={search} onChange={setSearch} />
                        <div className="grid md:grid-cols-2 gap-3 max-h-96 overflow-y-auto p-4 border rounded-xl bg-gray-50">
                            {shown.map(r => (
                                <label key={r.id} className="flex items-center gap-3 p-3 bg-white rounded-lg shadow-sm cursor-pointer hover:bg-orange-50 min-w-0">
                                    <input type="checkbox" checked={selected.includes(r.id)} onChange={() => toggleRecipe(r.id)} className="w-5 h-5 shrink-0 accent-orange-600" />
                                    <span className="font-medium text-gray-800 min-w-0 break-words">{r.title}</span>
                                </label>
                            ))}
                            {shown.length === 0 && <p className="text-gray-600">No recipes match your search.</p>}
                        </div>
                    </>
                )}
            </section>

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
