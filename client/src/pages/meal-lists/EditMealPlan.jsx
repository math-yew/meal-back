import LoadStatus from '../../components/LoadStatus.jsx';
import MealPlanForm from './MealPlanForm.jsx';
import { MISSING_LIST, useMealPlan } from './useMealPlan.js';

const EditMealPlan = ({ id }) => {
    const load = useMealPlan(id);
    if (load.status !== 'ready') return <LoadStatus load={load} {...MISSING_LIST} />;
    return <MealPlanForm plan={load.data} />;
};

export default EditMealPlan;
