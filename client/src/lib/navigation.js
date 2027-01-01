import { useEffect } from 'react';
import { confirmAction } from './messages.js';

// The page is the address after "#". Each history entry's state holds its position (index), used to
// undo Back when a form has unsaved changes, and the page the user came from.
export const HOME = '/recipes';
const ROUTES = [
    [/^\/recipes$/, 'recipes'],
    [/^\/recipes\/new$/, 'recipe-new'],
    [/^\/recipes\/(\d+)$/, 'recipe'],
    [/^\/recipes\/(\d+)\/edit$/, 'recipe-edit'],
    [/^\/meal-lists$/, 'lists'],
    [/^\/meal-lists\/new$/, 'list-new'],
    [/^\/meal-lists\/(\d+)\/edit$/, 'list-edit'],
    [/^\/meal-lists\/(\d+)\/groceries$/, 'groceries'],
    [/^\/meal-lists\/(\d+)\/sections$/, 'sections']
];
export const findRoute = (path) => {
    for (const [regex, page] of ROUTES) {
        const match = path.match(regex);
        if (match) return { page, id: match[1] };
    }
    return null;
};

let unsavedChanges = false; // set by useUnsavedChanges
export const router = { path: HOME, index: 0, onChange: () => {} };

const showPath = (path) => {
    router.path = path;
    router.onChange(path);
};
export const replacePath = (path) => {
    history.replaceState({ ...history.state, index: router.index }, '', `#${path}`);
    showPath(path);
};
// Reads the address bar; an unknown address becomes the recipe list
export const readAddress = (state) => {
    const path = location.hash.slice(1);
    router.index = state.index;
    history.replaceState(state, '');
    if (findRoute(path)) showPath(path);
    else replacePath(HOME);
};

export const confirmDiscard = async () => {
    if (!unsavedChanges) return true;
    const discard = await confirmAction({
        title: 'Discard your changes?',
        message: "What you've entered hasn't been saved.",
        cancelLabel: 'Keep editing',
        confirmLabel: 'Discard changes',
        danger: true
    });
    if (discard) unsavedChanges = false;
    return discard;
};

export const navigate = async (path) => {
    if (path === router.path || !(await confirmDiscard())) return;
    router.index++;
    history.pushState({ index: router.index, from: router.path }, '', `#${path}`);
    showPath(path);
    window.scrollTo(0, 0);
};

// Leaves a finished page (saved, cancelled or deleted) without keeping it in the Back history
export const leaveTo = (path) => {
    unsavedChanges = false;
    if (history.state?.from === path) history.back();
    else replacePath(path);
    window.scrollTo(0, 0);
};

// Runs for Back, Forward and typed addresses, but not for navigate() or leaveTo()'s replace
window.addEventListener('hashchange', async () => {
    const state = history.state || { index: router.index + 1, from: router.path };
    if (location.hash === `#${router.path}`) {
        router.index = state.index;
        return;
    }
    if (!unsavedChanges) return readAddress(state);

    const steps = state.index - router.index;
    history.replaceState(state, '');
    history.go(-steps); // put the form's address back while asking
    if (await confirmDiscard()) history.go(steps);
});

export const useUnsavedChanges = (dirty) => {
    useEffect(() => {
        unsavedChanges = dirty;
        if (!dirty) return;
        const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => {
            window.removeEventListener('beforeunload', warn);
            unsavedChanges = false;
        };
    }, [dirty]);
};
