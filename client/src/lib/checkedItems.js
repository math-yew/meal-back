// Checked-off groceries, kept in this browser. Storage can be unavailable; the list still works without it.
export const checkedItems = {
    load: (planId) => {
        try {
            return JSON.parse(localStorage.getItem(`groceries-${planId}`)) || [];
        } catch (err) {
            return [];
        }
    },
    save: (planId, items) => {
        try {
            if (items.length) localStorage.setItem(`groceries-${planId}`, JSON.stringify(items));
            else localStorage.removeItem(`groceries-${planId}`);
        } catch (err) {
            console.error('Could not remember the checkmarks:', err);
        }
    }
};
