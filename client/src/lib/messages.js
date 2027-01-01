let showToast = () => {}; // set by Messages
let openConfirm = async () => false;
export const setMessageHandlers = (handlers) => { ({ showToast, openConfirm } = handlers); }; // called by Messages

export const toastSuccess = (text) => showToast({ kind: 'success', text });
// An ended session already shows the login page with its own message
export const toastFailure = (err, text) => {
    if (err.status === 401) return;
    showToast({ kind: 'error', text: `${text} ${err.status === 0 ? 'Check your connection and try again.' : 'Please try again.'}` });
};

// Asks the user to confirm. Resolves to true or false.
export const confirmAction = (options) => openConfirm(options);
