import { useState } from 'react';
import { api } from '../../lib/api.js';
import { BUTTON, SOLID, SOFT, GRAY, QUIET_RED, INPUT, CARD } from '../../lib/classNames.js';
import { confirmAction, toastFailure, toastSuccess } from '../../lib/messages.js';
import { confirmDiscard, leaveTo, useUnsavedChanges } from '../../lib/navigation.js';
import LoadStatus from '../../components/LoadStatus.jsx';
import { useLoad } from '../../hooks/useLoad.js';
import { useMounted } from '../../hooks/useMounted.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';

const MAX_SECTIONS = 50;
let nextRowKey = Date.now(); // not 0: a live update reruns this file while the form keeps its rows
const sectionRow = ({ id, name = '' } = {}) => ({ key: nextRowKey++, id, name });
const snapshot = (rows) => JSON.stringify(rows.map(({ id, name }) => [id, name]));

// Returns what stops these names being saved, or ''
const findProblem = (rows) => {
    const names = rows.map(row => row.name.trim().toLowerCase());
    if (names.includes('')) return 'Give every section a name.';
    if (names.includes('miscellaneous')) return '"Miscellaneous" is already there for everything else. Use another name.';
    if (new Set(names).size < names.length) return 'Two sections have the same name.';
    return '';
};

const SectionsForm = ({ sections, back }) => {
    const [rows, setRows] = useState(() => sections.map(sectionRow));
    const [original] = useState(() => snapshot(rows));
    const [addedKey, setAddedKey] = useState(null);
    const [problem, setProblem] = useState('');
    const [saving, setSaving] = useState(false);
    const mounted = useMounted();

    useUnsavedChanges(snapshot(rows) !== original);

    const change = (next) => {
        setRows(next);
        setProblem('');
    };
    const move = (index, by) => {
        const next = [...rows];
        [next[index], next[index + by]] = [next[index + by], next[index]];
        change(next);
    };
    const add = () => {
        const row = sectionRow();
        change([...rows, row]);
        setAddedKey(row.key);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const found = findProblem(rows);
        if (found) return setProblem(found);

        const removed = sections.filter(section => !rows.some(row => row.id === section.id));
        if (removed.length && !(await confirmAction({
            title: removed.length === 1 ? `Delete "${removed[0].name}"?` : `Delete ${removed.length} sections?`,
            message: `Items in ${removed.map(s => `"${s.name}"`).join(', ')} will move to Miscellaneous in all your meal lists.`,
            confirmLabel: 'Delete and save',
            danger: true
        }))) return;

        setSaving(true);
        try {
            await api('/grocery-sections', {
                method: 'PUT',
                body: { sections: rows.map(({ id, name }) => ({ id, name: name.trim() })) }
            });
            toastSuccess('Sections saved');
            if (mounted.current) leaveTo(back);
        } catch (err) {
            toastFailure(err, "Couldn't save your sections. Nothing you entered was lost.");
        } finally {
            if (mounted.current) setSaving(false);
        }
    };
    const handleCancel = async () => { if (await confirmDiscard()) leaveTo(back); };

    const arrow = 'px-3 py-2 rounded-lg font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed';
    return (
        <form onSubmit={handleSubmit} className={`${CARD} space-y-6`}>
            <h1 className="text-2xl font-bold">Edit Sections</h1>
            <ul className="space-y-3">
                {rows.map((row, i) => {
                    const label = row.name.trim() || `section ${i + 1}`;
                    return (
                        <li key={row.key} className="flex items-center gap-1">
                            <div className="flex-1 min-w-0">
                                <input aria-label={`Section name ${i + 1}`} required maxLength={50} value={row.name}
                                    autoFocus={row.key === addedKey} className={INPUT}
                                    onChange={e => change(rows.map(r => r.key === row.key ? { ...r, name: e.target.value } : r))} />
                            </div>
                            <button type="button" aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => move(i, -1)} className={arrow}>↑</button>
                            <button type="button" aria-label={`Move ${label} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} className={arrow}>↓</button>
                            <button type="button" aria-label={`Delete ${label}`} onClick={() => change(rows.filter(r => r.key !== row.key))}
                                className={`px-3 py-2 rounded-lg font-bold text-lg ${QUIET_RED}`}>×</button>
                        </li>
                    );
                })}
            </ul>
            <button type="button" disabled={rows.length >= MAX_SECTIONS} onClick={add} className={`${BUTTON} ${SOFT} w-full`}>+ Add section</button>
            <p className="text-sm text-gray-600">Anything not in a section is listed under Miscellaneous, at the end.</p>
            {problem && <p role="alert" className="text-sm text-red-700">{problem}</p>}

            <div className="flex gap-4">
                <button type="submit" disabled={saving} className={`${BUTTON} ${SOLID} flex-1 py-3`}>{saving ? 'Saving…' : 'Save Sections'}</button>
                <button type="button" disabled={saving} onClick={handleCancel} className={`${BUTTON} ${GRAY} py-3`}>Cancel</button>
            </div>
        </form>
    );
};

// The list id is only used to go back to that list's groceries
const EditSections = ({ id }) => {
    const load = useLoad('/grocery-sections');
    const back = `/meal-lists/${id}/groceries`;
    usePageTitle('Edit sections');
    if (load.status !== 'ready') return <LoadStatus load={load} what="your sections" back={back} />;
    return <SectionsForm sections={load.data} back={back} />;
};

export default EditSections;
