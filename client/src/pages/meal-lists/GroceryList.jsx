import { useRef, useState } from 'react';
import { api } from '../../lib/api.js';
import { checkedItems } from '../../lib/checkedItems.js';
import { BUTTON, GRAY, CARD } from '../../lib/classNames.js';
import { toastFailure } from '../../lib/messages.js';
import Link from '../../components/Link.jsx';
import LoadStatus from '../../components/LoadStatus.jsx';
import { useLoad } from '../../hooks/useLoad.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { MISSING_LIST, useMealPlan } from './useMealPlan.js';
import GrocerySection from './GrocerySection.jsx';

const MISCELLANEOUS = { id: null, name: 'Miscellaneous' }; // not saved: items with no section

const GroceryList = ({ id }) => {
    const planLoad = useMealPlan(id);
    const load = useLoad(`/meal-plans/${id}/grocery-list`);
    const sectionLoad = useLoad('/grocery-sections');
    const [checked, setChecked] = useState(() => checkedItems.load(id));
    const [moves, setMoves] = useState({}); // ingredient id -> section id, shown before the save finishes
    const saved = useRef({});               // the same, but only what the server has confirmed
    const queue = useRef(Promise.resolve()); // saves run one at a time, so they can't arrive out of order
    const dragged = useRef(null);
    const [over, setOver] = useState(false); // section being dragged over; false is none, null is Miscellaneous
    const focusKey = useRef(null);           // row whose move menu gets the focus back
    usePageTitle(planLoad.data ? `Groceries for ${planLoad.data.name}` : 'Grocery list');

    const waiting = [planLoad, load, sectionLoad].find(l => l.status !== 'ready');
    if (waiting) return <LoadStatus load={waiting} {...MISSING_LIST} />;

    const updateChecked = (items) => {
        setChecked(items);
        checkedItems.save(id, items);
    };
    const items = load.data;
    const sections = [...sectionLoad.data, MISCELLANEOUS];

    const sectionOf = (item) => item.ingredient_id in moves ? moves[item.ingredient_id] : item.section_id;
    const shownIn = (item) => sections.some(s => s.id === sectionOf(item)) ? sectionOf(item) : null;

    const moveItem = (item, sectionId) => {
        const ingredientId = item.ingredient_id;
        if (sectionOf(item) === sectionId) return;
        setMoves(current => ({ ...current, [ingredientId]: sectionId }));
        queue.current = queue.current.then(async () => {
            try {
                await api(`/grocery-sections/items/${ingredientId}`, { method: 'PUT', body: { section_id: sectionId } });
                saved.current[ingredientId] = sectionId;
            } catch (err) {
                toastFailure(err, `Couldn't move ${item.name}.`);
                const before = ingredientId in saved.current ? saved.current[ingredientId] : item.section_id;
                setMoves(current => current[ingredientId] === sectionId ? { ...current, [ingredientId]: before } : current);
            }
        });
    };

    // A dropped row is rebuilt elsewhere, so its dragend may never arrive; drop must clean up too
    const endDrag = () => {
        dragged.current = null;
        setOver(false);
    };
    const drag = {
        start: (e, item) => {
            dragged.current = item;
            e.dataTransfer.setData('text/plain', item.name); // Firefox needs data to start a drag
            e.dataTransfer.effectAllowed = 'move';
        },
        over: (e, sectionId) => {
            if (!dragged.current) return;
            e.preventDefault();
            setOver(sectionId);
        },
        leave: (e, sectionId) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setOver(current => current === sectionId ? false : current);
        },
        drop: (e, sectionId) => {
            if (!dragged.current) return;
            e.preventDefault();
            moveItem(dragged.current, sectionId);
            endDrag();
        },
        end: endDrag
    };
    const toggle = (key) =>
        updateChecked(checked.includes(key) ? checked.filter(other => other !== key) : [...checked, key]);
    return (
        <div className={`${CARD} print:border-0 print:shadow-none print:p-0`}>
            <Link to="/meal-lists" className="inline-block text-gray-600 hover:text-gray-900 mb-6 print:hidden">← Back to Meal Lists</Link>
            <div className="flex flex-wrap justify-between items-center gap-4 mb-8 border-b pb-4">
                <h1 className="text-2xl md:text-3xl font-bold break-words min-w-0">Grocery List: {planLoad.data.name}</h1>
                {items.length > 0 && (
                    <div className="flex flex-wrap gap-2 print:hidden">
                        <Link to={`/meal-lists/${id}/sections`} className={`${BUTTON} ${GRAY}`}>Edit sections</Link>
                        <button type="button" disabled={!checked.length} onClick={() => updateChecked([])} className={`${BUTTON} ${GRAY}`}>Clear checkmarks</button>
                        <button type="button" onClick={() => window.print()} className={`${BUTTON} ${GRAY} hidden md:block`}>🖨️ Print</button>
                    </div>
                )}
            </div>
            {items.length === 0 && <p className="text-gray-600">There are no ingredients in this list's recipes yet.</p>}
            {items.length > 0 && (
                <div data-testid="sections" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start print:block print:columns-3 print:gap-x-6">
                    {sections.map(section => (
                        <GrocerySection key={section.id ?? 'misc'} section={section} sections={sections}
                            items={items.filter(item => shownIn(item) === section.id)}
                            highlighted={over === section.id} checked={checked} onToggle={toggle}
                            onMove={moveItem} drag={drag} focusKey={focusKey} />
                    ))}
                </div>
            )}
        </div>
    );
};

export default GroceryList;
