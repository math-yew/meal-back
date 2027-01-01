import { navigate } from '../lib/navigation.js';

const Link = ({ to, children, ...props }) => (
    <a href={`#${to}`} {...props} onClick={e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // new tab or window
        e.preventDefault();
        navigate(to);
    }}>{children}</a>
);

export default Link;
