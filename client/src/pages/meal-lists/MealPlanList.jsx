import { api } from '../../lib/api.js';
import { checkedItems } from '../../lib/checkedItems.js';
import { BUTTON, SOLID, GRAY, QUIET_RED } from '../../lib/classNames.js';
import { confirmAction, toastFailure, toastSuccess } from '../../lib/messages.js';
import Empty from '../../components/Empty.jsx';
import Link from '../../components/Link.jsx';
import LoadStatus from '../../components/LoadStatus.jsx';
import { useLoad } from '../../hooks/useLoad.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';

const MealPlanList = () => {
    const load = useLoad('/meal-plans', { cached: true });
    usePageTitle('Meal lists');

    if (load.status !== 'ready') return <LoadStatus load={load} what="your meal lists" />;
    const plans = load.data;

    const handleDelete = async (plan) => {
        if (!(await confirmAction({
            title: `Delete "${plan.name}"?`,
            message: "The recipes in this list won't be deleted. This can't be undone.",
            confirmLabel: 'Delete list',
            danger: true
        }))) return;
        try {
            await api(`/meal-plans/${plan.id}`, { method: 'DELETE' });
            checkedItems.save(plan.id, []);
            load.setData(plans.filter(other => other.id !== plan.id));
            toastSuccess('Meal list deleted');
        } catch (err) {
            toastFailure(err, "Couldn't delete the meal list.");
        }
    };

    return (
        <div>
            <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
                <h1 className="text-2xl font-bold">Your Meal Lists</h1>
                {plans.length > 0 && <Link to="/meal-lists/new" className={`${BUTTON} ${SOLID}`}>+ New Meal List</Link>}
            </div>
            {plans.length === 0 && (
                <Empty>
                    <p>A meal list groups recipes, for a week or a trip, and makes one grocery list for all of them.</p>
                    <Link to="/meal-lists/new" className={`${BUTTON} ${SOLID}`}>Create your first meal list</Link>
                </Empty>
            )}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {plans.map(plan => {
                    const recipes = plan.Recipes || [];
                    return (
                        <article key={plan.id} aria-label={plan.name} className="bg-white p-6 rounded-2xl shadow-sm border flex flex-col">
                            <h2 className="text-xl font-bold mb-1 text-gray-800 break-words">{plan.name}</h2>
                            <p className="text-sm text-gray-500 mb-2">{recipes.length} {recipes.length === 1 ? 'recipe' : 'recipes'}</p>
                            <ul className="mb-6 space-y-1">
                                {recipes.map(r => (
                                    <li key={r.id} className="break-words">
                                        <Link to={`/recipes/${r.id}`} className="text-orange-700 hover:underline">{r.title}</Link>
                                    </li>
                                ))}
                            </ul>
                            <div className="mt-auto space-y-2">
                                <Link to={`/meal-lists/${plan.id}/groceries`} className={`${BUTTON} w-full bg-green-50 text-green-800 hover:bg-green-100`}>🛒 Grocery List</Link>
                                <div className="flex gap-2">
                                    <Link to={`/meal-lists/${plan.id}/edit`} className={`${BUTTON} ${GRAY} flex-1`}>Edit</Link>
                                    <button type="button" onClick={() => handleDelete(plan)} className={`${BUTTON} ${QUIET_RED} flex-1`}>Delete</button>
                                </div>
                            </div>
                        </article>
                    );
                })}
            </div>
        </div>
    );
};

export default MealPlanList;
