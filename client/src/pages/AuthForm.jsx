import { useState } from 'react';
import { api } from '../lib/api.js';
import { BUTTON, SOLID, CARD } from '../lib/classNames.js';
import Field from '../components/Field.jsx';
import { useMounted } from '../hooks/useMounted.js';
import { usePageTitle } from '../hooks/usePageTitle.js';

const AuthForm = ({ onLogin, notice }) => {
    const [isRegistering, setIsRegistering] = useState(false);
    const [formData, setFormData] = useState({ username: '', email: '', password: '' });
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const mounted = useMounted();
    usePageTitle(isRegistering ? 'Sign up' : 'Log in');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setBusy(true);
        try {
            onLogin(await api(isRegistering ? '/auth/register' : '/auth/login', { method: 'POST', body: formData }));
        } catch (err) {
            if (err.status === 0) setError("Couldn't reach the server. Check your connection and try again.");
            else setError((err.status < 500 && err.serverMessage) || 'Something went wrong. Please try again.');
        } finally {
            if (mounted.current) setBusy(false);
        }
    };
    const bind = (name) => ({ name, value: formData[name], onChange: e => setFormData({ ...formData, [name]: e.target.value }) });

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-100 p-4">
            <form onSubmit={handleSubmit} className={`${CARD} w-full max-w-md`}>
                <div className="text-center mb-8">
                    <h1 className="text-3xl font-bold text-orange-600 mb-2">FlavorFolder</h1>
                    <h2 className="text-xl font-semibold text-gray-800">{isRegistering ? 'Create an Account' : 'Welcome Back'}</h2>
                </div>

                {notice && !error && <p role="status" className="bg-yellow-50 text-yellow-900 p-3 rounded-lg mb-4 text-sm text-center border border-yellow-300">{notice}</p>}
                {error && <p role="alert" className="bg-red-50 text-red-700 p-3 rounded-lg mb-4 text-sm text-center border border-red-200">{error}</p>}

                <div className="space-y-4">
                    {isRegistering && <Field label="Username" required maxLength={50} autoComplete="username" {...bind('username')} />}
                    <Field label="Email" type="email" required maxLength={100} autoComplete="email" {...bind('email')} />
                    <Field label="Password" type="password" required autoComplete={isRegistering ? 'new-password' : 'current-password'} {...bind('password')} />
                </div>

                <button type="submit" disabled={busy} className={`${BUTTON} ${SOLID} w-full py-3 mt-8 mb-4`}>
                    {isRegistering ? 'Sign up' : 'Log in'}
                </button>

                <p className="text-center text-sm text-gray-600">
                    {isRegistering ? 'Already have an account?' : "Don't have an account?"}
                    <button type="button" onClick={() => { setIsRegistering(!isRegistering); setError(''); }} className="text-orange-700 font-bold ml-1 hover:underline">
                        {isRegistering ? 'Log in here' : 'Sign up here'}
                    </button>
                </p>
            </form>
        </div>
    );
};

export default AuthForm;
