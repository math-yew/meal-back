import { useLoad } from '../../hooks/useLoad.js';

// The API has no route for a single meal plan, so find it in the list
export const useMealPlan = (id) => {
    const load = useLoad('/meal-plans');
    const plan = load.data?.find(p => String(p.id) === id);
    return { ...load, data: plan, status: load.status === 'ready' && !plan ? 'missing' : load.status };
};
export const MISSING_LIST = { what: 'this meal list', missing: "This meal list doesn't exist any more.", back: '/meal-lists' };
