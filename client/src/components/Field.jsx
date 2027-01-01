import { useId } from 'react';
import { INPUT } from '../lib/classNames.js';

const Field = ({ label, as: Tag = 'input', inputClass = INPUT, className, ...props }) => {
    const id = useId();
    return (
        <div className={className}>
            <label htmlFor={id} className="block text-sm font-bold text-gray-700 mb-1">{label}</label>
            <Tag id={id} className={inputClass} {...props} />
        </div>
    );
};

export default Field;
