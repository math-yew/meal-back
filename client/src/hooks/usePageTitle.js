import { useContext, useEffect } from 'react';
import { LoginCount } from './useLoad.js';

export const usePageTitle = (title) => {
    const loginCount = useContext(LoginCount); // the login page changes the title, so set it again afterwards
    useEffect(() => { document.title = title ? `${title} – FlavorFolder` : 'FlavorFolder'; }, [title, loginCount]);
};
