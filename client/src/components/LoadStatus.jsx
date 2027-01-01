import { BUTTON, SOFT } from '../lib/classNames.js';
import { HOME } from '../lib/navigation.js';
import Empty from './Empty.jsx';
import Link from './Link.jsx';

// Shown in place of a page until its data is ready
const LoadStatus = ({ load, what, missing, back = HOME }) => {
    if (load.status === 'loading') return <div className="text-center py-20 text-xl text-gray-500">Loading…</div>;
    if (load.status === 'missing') return (
        <Empty>
            <p>{missing}</p>
            <Link to={back} className={`${BUTTON} ${SOFT}`}>Go back</Link>
        </Empty>
    );
    return (
        <Empty>
            <p role="alert">Couldn't load {what}.</p>
            <button type="button" onClick={load.retry} className={`${BUTTON} ${SOFT}`}>Try again</button>
        </Empty>
    );
};

export default LoadStatus;
