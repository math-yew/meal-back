import { useState } from 'react';
import { checkedItems } from '../../lib/checkedItems.js';
import { BUTTON, GRAY, CARD } from '../../lib/classNames.js';
import Amount from '../../components/Amount.jsx';
import Link from '../../components/Link.jsx';
import LoadStatus from '../../components/LoadStatus.jsx';
import { useLoad } from '../../hooks/useLoad.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { MISSING_LIST, useMealPlan } from './useMealPlan.js';

const GroceryList = ({ id }) => {
    const planLoad = useMealPlan(id);
    const load = useLoad(`/meal-plans/${id}/grocery-list`);
    const [checked, setChecked] = useState(() => checkedItems.load(id));
    usePageTitle(planLoad.data ? `Groceries for ${planLoad.data.name}` : 'Grocery list');

    const waiting = [planLoad, load].find(l => l.status !== 'ready');
    if (waiting) return <LoadStatus load={waiting} {...MISSING_LIST} />;

    const updateChecked = (items) => {
        setChecked(items);
        checkedItems.save(id, items);
    };
    const items = load.data;
    return (
        <div className={`${CARD} print:border-0 print:shadow-none print:p-0`}>
            <Link to="/meal-lists" className="inline-block text-gray-600 hover:text-gray-900 mb-6 print:hidden">← Back to Meal Lists</Link>
            <div className="flex flex-wrap justify-between items-center gap-4 mb-8 border-b pb-4">
                <h1 className="text-2xl md:text-3xl font-bold break-words min-w-0">Grocery List: {planLoad.data.name}</h1>
                {items.length > 0 && (
                    <div className="flex gap-2 print:hidden">
                        <button type="button" disabled={!checked.length} onClick={() => updateChecked([])} className={`${BUTTON} ${GRAY}`}>Clear checkmarks</button>
                        <button type="button" onClick={() => window.print()} className={`${BUTTON} ${GRAY} hidden md:block`}>🖨️ Print</button>
                    </div>
                )}
            </div>
            {items.length === 0 && <p className="text-gray-600">There are no ingredients in this list's recipes yet.</p>}
            <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                {items.map(item => {
                    const key = `${item.name}_${item.unit}`;
                    const done = checked.includes(key);
                    return (
                        <li key={key} className="border-b pb-2 border-gray-100 text-gray-800">
                            <label className="flex items-start gap-3 cursor-pointer">
                                <input type="checkbox" checked={done} className="mt-1 w-5 h-5 shrink-0 accent-orange-600"
                                    onChange={() => updateChecked(done ? checked.filter(other => other !== key) : [...checked, key])} />
                                <span className={`min-w-0 break-words ${done ? 'line-through opacity-60' : ''}`}>
                                    <Amount amount={item.amount} unit={item.unit} />
                                    <span className="font-medium">{item.name}</span>
                                </span>
                            </label>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};

export default GroceryList;
