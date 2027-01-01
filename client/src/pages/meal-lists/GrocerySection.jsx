import Amount from '../../components/Amount.jsx';

const GroceryItem = ({ item, sectionId, sections, done, onToggle, onMove, drag, focusKey }) => {
    const key = `${item.name}_${item.unit}`;
    return (
        <li draggable onDragStart={e => drag.start(e, item)} onDragEnd={drag.end}
            className="flex items-start gap-2 border-b pb-2 border-gray-100 text-gray-800 print:mb-2 print:break-inside-avoid">
            <label className="flex flex-1 min-w-0 items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={done} className="mt-1 w-5 h-5 shrink-0 accent-orange-600" onChange={() => onToggle(key)} />
                <span className={`min-w-0 break-words ${done ? 'line-through opacity-60' : ''}`}>
                    <Amount amount={item.amount} unit={item.unit} />
                    <span className="font-medium">{item.name}</span>
                </span>
            </label>
            {/* The menu is invisible over the dots, which keeps the row narrow */}
            <span className="relative shrink-0 rounded-lg hover:bg-gray-100 focus-within:ring-2 focus-within:ring-orange-500 print:hidden">
                <span aria-hidden="true" className="block px-2 font-bold text-gray-500">⋯</span>
                <select aria-label={`Move ${item.name}${item.unit ? ` (${item.unit})` : ''} to section`}
                    value={sectionId ?? ''} className="absolute inset-0 w-full opacity-0 cursor-pointer"
                    // A moved row is rebuilt in its new section, so hand the focus to the new menu
                    ref={el => {
                        if (el && focusKey.current === key) {
                            focusKey.current = null;
                            el.focus();
                        }
                    }}
                    onChange={e => {
                        focusKey.current = key;
                        onMove(item, e.target.value === '' ? null : Number(e.target.value));
                    }}>
                    {sections.map(s => <option key={s.id ?? 'misc'} value={s.id ?? ''}>{s.name}</option>)}
                </select>
            </span>
        </li>
    );
};

// A section must be able to continue in the next printed column, so never give it break-inside-avoid:
// a long one (everything starts in Miscellaneous) would print as a single column.
const GrocerySection = ({ section, sections, items, highlighted, checked, onToggle, onMove, drag, focusKey }) => {
    const misc = section.id === null;
    return (
        <section aria-label={section.name}
            onDragOver={e => drag.over(e, section.id)} onDragLeave={e => drag.leave(e, section.id)} onDrop={e => drag.drop(e, section.id)}
            className={`min-w-0 border rounded-2xl p-4 print:border-0 print:bg-transparent print:p-0 print:mb-4
                ${highlighted ? 'border-orange-500 bg-orange-50' : 'border-gray-200'}
                ${misc ? 'md:col-span-full' : ''} ${items.length ? '' : 'hidden md:block print:hidden'}`}>
            <h2 className="font-bold text-lg mb-3 break-words break-after-avoid">{section.name}</h2>
            {items.length === 0 && <p className="text-sm text-gray-500">Drag items here</p>}
            <ul className={`grid grid-cols-1 gap-y-3 print:block ${misc ? 'md:grid-cols-2 lg:grid-cols-3 gap-x-8' : ''}`}>
                {items.map(item => (
                    <GroceryItem key={`${item.name}_${item.unit}`} item={item} sectionId={section.id} sections={sections}
                        done={checked.includes(`${item.name}_${item.unit}`)} onToggle={onToggle} onMove={onMove}
                        drag={drag} focusKey={focusKey} />
                ))}
            </ul>
        </section>
    );
};

export default GrocerySection;
