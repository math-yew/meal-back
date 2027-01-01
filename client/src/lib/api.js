export const API_URL = '';
// const API_URL = 'http://localhost:8080';

// ------------------------------------------------------------------
// SERVER REQUESTS
// ------------------------------------------------------------------
export const cache = new Map(); // last copy of each list, shown while a fresh one loads
let onSessionEnded = () => {}; // set by App
export const setSessionEndedHandler = (handler) => { onSessionEnded = handler; };

// Returns the reply's JSON (null if empty). Throws on any failure, with `status` 0 if the server was not reached.
export const api = async (path, { method = 'GET', body } = {}) => {
    const fail = (status, serverMessage, detail) => {
        console.error(`${method} ${path} failed:`, detail);
        return Object.assign(new Error(`${method} ${path} failed`), { status, serverMessage });
    };
    let res;
    try {
        res = await fetch(`${API_URL}${path}`, {
            method,
            credentials: 'include',
            ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        });
    } catch (err) {
        throw fail(0, null, err);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
        if (res.status === 401 && !path.startsWith('/auth/')) onSessionEnded();
        throw fail(res.status, data?.error, data?.error || res.status);
    }
    if (method !== 'GET') cache.clear();
    return data;
};
