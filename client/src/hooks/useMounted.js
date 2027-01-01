import { useEffect, useRef } from 'react';

// Lets a save that finishes after the user has left the page avoid moving them
export const useMounted = () => {
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);
    return mounted;
};
