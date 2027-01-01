import { INPUT } from '../lib/classNames.js';

const SearchBox = ({ label, value, onChange }) => (
    <input type="search" aria-label={label} placeholder={label} className={INPUT} value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); /* don't submit a surrounding form */ }} />
);
export const titleMatches = (recipe, search) => recipe.title.toLowerCase().includes(search.trim().toLowerCase());

export default SearchBox;
