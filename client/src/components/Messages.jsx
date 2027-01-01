import { useEffect, useId, useRef, useState } from 'react';
import { BUTTON, SOLID, GRAY } from '../lib/classNames.js';
import { setMessageHandlers } from '../lib/messages.js';

const Messages = () => {
    const [toast, setToast] = useState(null);
    const [request, setRequest] = useState(null);
    const dialog = useRef(null);
    const pending = useRef(null);
    const titleId = useId();
    const messageId = useId();

    const finish = (answer) => {
        pending.current?.(answer);
        pending.current = null;
        dialog.current?.close(); // returns focus to where it was
        setRequest(null);
    };

    useEffect(() => {
        setMessageHandlers({
            showToast: setToast,
            openConfirm: (options) => new Promise(resolve => {
                pending.current?.(false);
                pending.current = resolve;
                setRequest(options);
            })
        });
    }, []);

    useEffect(() => {
        if (request && !dialog.current.open) dialog.current.showModal();
    }, [request]);

    useEffect(() => {
        if (toast?.kind !== 'success') return;
        const timer = setTimeout(() => setToast(null), 4000);
        return () => clearTimeout(timer);
    }, [toast]);

    return (
        <>
            {request && (
                <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={messageId}
                    onCancel={e => { e.preventDefault(); finish(false); }}
                    className="rounded-2xl shadow-2xl p-6 w-[calc(100%-2rem)] max-w-md text-gray-900">
                    <h2 id={titleId} className="text-xl font-bold mb-2 break-words">{request.title}</h2>
                    <p id={messageId} className="text-gray-600 mb-6">{request.message}</p>
                    <div className="flex flex-wrap justify-end gap-3">
                        {/* First in the dialog, so it gets the focus */}
                        <button type="button" onClick={() => finish(false)} className={`${BUTTON} ${GRAY}`}>{request.cancelLabel || 'Cancel'}</button>
                        <button type="button" onClick={() => finish(true)}
                            className={`${BUTTON} ${request.danger ? 'bg-red-600 text-white hover:bg-red-700' : SOLID}`}>
                            {request.confirmLabel}
                        </button>
                    </div>
                </dialog>
            )}
            <div className="fixed bottom-4 inset-x-4 z-50 flex justify-center pointer-events-none print:hidden">
                <div role="status">
                    {toast?.kind === 'success' && (
                        <p className="bg-gray-900 text-white px-5 py-3 rounded-xl shadow-xl font-medium">✓ {toast.text}</p>
                    )}
                </div>
                {toast?.kind === 'error' && (
                    <div role="alert" className="pointer-events-auto bg-red-50 text-red-800 border border-red-300 pl-5 pr-2 py-2 rounded-xl shadow-xl flex items-center gap-3">
                        <span>{toast.text}</span>
                        <button type="button" aria-label="Dismiss message" onClick={() => setToast(null)} className="text-xl font-bold px-3 py-1 rounded-lg hover:bg-red-100">×</button>
                    </div>
                )}
            </div>
        </>
    );
};

export default Messages;
