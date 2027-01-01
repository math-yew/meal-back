import { createContext, useContext, useEffect, useState } from 'react';
import { api, cache } from '../lib/api.js';

export const LoginCount = createContext(0); // goes up when someone logs back in after their session ended

// Loads data for a page: { status: 'loading' | 'ready' | 'missing' | 'error', data, retry, setData }
export const useLoad = (path, { cached = false } = {}) => {
    const [state, setState] = useState(() => cached && cache.has(path)
        ? { status: 'ready', data: cache.get(path) }
        : { status: 'loading' });
    const [attempt, setAttempt] = useState(0);
    const loginCount = useContext(LoginCount);

    useEffect(() => {
        let current = true; // false once the user has moved to another page
        api(path).then(data => {
            if (!current) return;
            if (cached) cache.set(path, data);
            setState({ status: 'ready', data });
        }, err => {
            if (current) setState({ status: err.status === 404 ? 'missing' : 'error' });
        });
        return () => { current = false; };
    }, [path, attempt]);

    const retry = () => {
        setState({ status: 'loading' });
        setAttempt(count => count + 1);
    };
    useEffect(() => { if (state.status === 'error') retry(); }, [loginCount]);

    return { ...state, retry, setData: (data) => setState({ status: 'ready', data }) };
};
