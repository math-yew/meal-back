import LoadStatus from '../../components/LoadStatus.jsx';
import { useLoad } from '../../hooks/useLoad.js';
import RecipeForm from './RecipeForm.jsx';

const EditRecipe = ({ id }) => {
    const load = useLoad(`/recipes/${id}`);
    if (load.status !== 'ready') return <LoadStatus load={load} what="this recipe" missing="This recipe doesn't exist any more." />;
    return <RecipeForm recipe={load.data} />;
};

export default EditRecipe;
