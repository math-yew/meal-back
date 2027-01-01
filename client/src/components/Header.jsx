import { BUTTON, SOLID } from '../lib/classNames.js';
import { HOME } from '../lib/navigation.js';
import Link from './Link.jsx';

const Header = ({ user, path, onLogout }) => {
    const section = path.startsWith('/meal-lists') ? '/meal-lists' : HOME;
    const tab = (to, label) => (
        <Link to={to} aria-current={path === to ? 'page' : section === to ? 'true' : undefined}
            className={`px-3 py-2 font-bold border-b-4 transition ${section === to ? 'border-orange-600 text-orange-700' : 'border-transparent text-gray-700 hover:text-orange-700'}`}>
            {label}
        </Link>
    );
    return (
        <header className="flex flex-wrap items-center gap-x-1 md:gap-x-6 gap-y-3 mb-8 border-b pb-4 print:hidden">
            <div>
                <Link to={HOME} className="text-3xl font-bold text-orange-600">FlavorFolder</Link>
                <p className="text-sm text-gray-500">Welcome back, {user.username}</p>
            </div>
            <nav aria-label="Main" className="flex md:gap-2 order-2">
                {tab(HOME, 'Recipes')}
                {tab('/meal-lists', 'Meal Lists')}
            </nav>
            <Link to="/recipes/new" className={`${BUTTON} ${SOLID} max-md:px-3 ml-auto order-3`}>+ New Recipe</Link>
            {/* On phones this sits beside the logo, and the menu goes on a second row */}
            <button type="button" onClick={onLogout} className="text-gray-500 hover:text-gray-800 font-medium text-sm px-3 py-2 order-1 max-md:ml-auto md:order-4">Log out</button>
        </header>
    );
};

export default Header;
