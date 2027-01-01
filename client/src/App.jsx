import { useEffect, useState } from 'react';
import { api, setSessionEndedHandler } from './lib/api.js';
import { toastFailure } from './lib/messages.js';
import { HOME, confirmDiscard, findRoute, readAddress, replacePath, router } from './lib/navigation.js';
import { LoginCount } from './hooks/useLoad.js';
import Header from './components/Header.jsx';
import LoadStatus from './components/LoadStatus.jsx';
import Messages from './components/Messages.jsx';
import AuthForm from './pages/AuthForm.jsx';
import RecipeList from './pages/recipes/RecipeList.jsx';
import RecipeForm from './pages/recipes/RecipeForm.jsx';
import RecipeDetail from './pages/recipes/RecipeDetail.jsx';
import EditRecipe from './pages/recipes/EditRecipe.jsx';
import MealPlanList from './pages/meal-lists/MealPlanList.jsx';
import MealPlanForm from './pages/meal-lists/MealPlanForm.jsx';
import EditMealPlan from './pages/meal-lists/EditMealPlan.jsx';
import GroceryList from './pages/meal-lists/GroceryList.jsx';
import EditSections from './pages/meal-lists/EditSections.jsx';

const App = () => {
    const [user, setUser] = useState(null);
    const [status, setStatus] = useState('loading'); // 'loading', 'offline', 'ready'
    const [path, setPath] = useState(router.path);
    const [sessionEnded, setSessionEnded] = useState(false);
    const [loginCount, setLoginCount] = useState(0);

    useEffect(() => {
        router.onChange = setPath;
        setSessionEndedHandler(() => setSessionEnded(true));
        readAddress(history.state?.index === undefined ? { index: 0 } : history.state);
        checkSession();
    }, []);

    const checkSession = async () => {
        setStatus('loading');
        try {
            setUser(await api('/auth/me'));
            setStatus('ready');
        } catch (err) {
            setStatus(err.status === 401 ? 'ready' : 'offline');
        }
    };

    const handleLogin = (userData) => {
        setUser(userData);
        setSessionEnded(false);
        setLoginCount(count => count + 1);
    };

    const handleLogout = async () => {
        if (!(await confirmDiscard())) return;
        try {
            await api('/auth/logout', { method: 'POST' });
        } catch (err) {
            return toastFailure(err, "Couldn't log you out.");
        }
        setUser(null);
        replacePath(HOME);
    };

    const loggedOut = !user || sessionEnded;
    return (
        <LoginCount.Provider value={loginCount}>
            {status === 'loading' && <div className="min-h-screen flex items-center justify-center text-xl text-gray-500">Loading…</div>}
            {status === 'offline' && (
                <div className="max-w-md mx-auto p-4 pt-20">
                    <LoadStatus load={{ status: 'error', retry: checkSession }} what="FlavorFolder" />
                </div>
            )}
            {status === 'ready' && loggedOut && (
                <AuthForm onLogin={handleLogin} notice={sessionEnded ? 'Your session ended. Please log in again.' : ''} />
            )}
            {/* Stays in place, hidden, when a session ends, so an unfinished form is still there after logging in */}
            {user && (
                <div key={user.id} hidden={sessionEnded} className="max-w-5xl mx-auto p-4 md:p-8 print:p-0">
                    <Header user={user} path={path} onLogout={handleLogout} />
                    <main><Page key={path} path={path} /></main>
                </div>
            )}
            <Messages />
        </LoginCount.Provider>
    );
};

const Page = ({ path }) => {
    const { page, id } = findRoute(path);
    switch (page) {
        case 'recipes': return <RecipeList />;
        case 'recipe-new': return <RecipeForm />;
        case 'recipe': return <RecipeDetail id={id} />;
        case 'recipe-edit': return <EditRecipe id={id} />;
        case 'lists': return <MealPlanList />;
        case 'list-new': return <MealPlanForm />;
        case 'list-edit': return <EditMealPlan id={id} />;
        case 'groceries': return <GroceryList id={id} />;
        case 'sections': return <EditSections id={id} />;
    }
};

export default App;
