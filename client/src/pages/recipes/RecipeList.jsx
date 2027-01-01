import { useState } from 'react';
import { BUTTON, SOLID, SOFT } from '../../lib/classNames.js';
import Empty from '../../components/Empty.jsx';
import Link from '../../components/Link.jsx';
import LoadStatus from '../../components/LoadStatus.jsx';
import RecipeFacts from '../../components/RecipeFacts.jsx';
import SearchBox, { titleMatches } from '../../components/SearchBox.jsx';
import { useLoad } from '../../hooks/useLoad.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';

const RecipeList = () => {
    const load = useLoad('/recipes', { cached: true });
    const [search, setSearch] = useState('');
    usePageTitle('Recipes');

    if (load.status !== 'ready') return <LoadStatus load={load} what="your recipes" />;
    const recipes = load.data;
    const shown = recipes.filter(r => titleMatches(r, search));

    return (
        <div>
            <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
                <h1 className="text-2xl font-bold">Your Recipes</h1>
                {recipes.length > 0 && <div className="w-full sm:w-72"><SearchBox label="Search recipes" value={search} onChange={setSearch} /></div>}
            </div>

            {recipes.length === 0 && (
                <Empty>
                    <p>You don't have any recipes yet. Type one in, or paste one from a website.</p>
                    <Link to="/recipes/new" className={`${BUTTON} ${SOLID}`}>Add your first recipe</Link>
                </Empty>
            )}
            {recipes.length > 0 && shown.length === 0 && (
                <Empty>
                    <p className="break-words">No recipes match "{search.trim()}".</p>
                    <button type="button" onClick={() => setSearch('')} className={`${BUTTON} ${SOFT}`}>Clear search</button>
                </Empty>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {shown.map(r => (
                    <article key={r.id} className="relative bg-white rounded-2xl shadow-sm border p-6 hover:shadow-xl transition-shadow duration-300 flex flex-col">
                        <h2 className="text-xl font-bold mb-2 text-gray-800 break-words">{r.title}</h2>
                        <RecipeFacts recipe={r} className="flex gap-3 text-xs font-medium text-gray-500 mb-4 flex-wrap" />
                        <p className="text-gray-600 line-clamp-3 text-sm mb-6 leading-relaxed">{r.instructions || 'No instructions yet.'}</p>
                        {/* The link's ::after covers the card, so clicking anywhere on it works */}
                        <Link to={`/recipes/${r.id}`} aria-label={`View recipe: ${r.title}`} className={`${BUTTON} ${SOFT} mt-auto after:absolute after:inset-0 after:rounded-2xl`}>
                            View recipe
                        </Link>
                    </article>
                ))}
            </div>
        </div>
    );
};

export default RecipeList;
