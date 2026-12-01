export type ToastType = 'success' | 'error' | 'info';

export interface ToastPayload {
  id: string;
  message: string;
  type: ToastType;
}

export interface DialogPayload {
  kind: 'confirm' | 'prompt';
  title: string;
  message: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  resolve: (value: any) => void;
}

type ToastListener = (toast: ToastPayload) => void;
type DialogListener = (dialog: DialogPayload) => void;

const toastListeners = new Set<ToastListener>();
let dialogListener: DialogListener | null = null;

export function subscribeToasts(fn: ToastListener) {
  toastListeners.add(fn);
  return () => { toastListeners.delete(fn); };
}

export function registerDialogHandler(fn: DialogListener | null) {
  dialogListener = fn;
}

/** Show a portal-native toast notification (never uses browser alert). */
export function uiToast(message: string, type: ToastType = 'info') {
  const payload: ToastPayload = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    message,
    type,
  };
  toastListeners.forEach((fn) => fn(payload));
}

/** Show a portal-native confirmation modal (never uses browser confirm). */
export function uiConfirm(opts: {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}): Promise<boolean> {
  return new Promise((resolve) => {
    if (!dialogListener) { resolve(false); return; }
    dialogListener({
      kind: 'confirm',
      title: opts.title || 'Please Confirm',
      message: opts.message,
      confirmText: opts.confirmText || 'Confirm',
      cancelText: opts.cancelText || 'Cancel',
      danger: opts.danger ?? true,
      resolve,
    });
  });
}

/** Show a portal-native input prompt modal (never uses browser prompt). */
export function uiPrompt(opts: {
  title?: string;
  message: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}): Promise<string | null> {
  return new Promise((resolve) => {
    if (!dialogListener) { resolve(null); return; }
    dialogListener({
      kind: 'prompt',
      title: opts.title || 'Enter Details',
      message: opts.message,
      placeholder: opts.placeholder || '',
      confirmText: opts.confirmText || 'Submit',
      cancelText: opts.cancelText || 'Cancel',
      danger: opts.danger ?? false,
      resolve,
    });
  });
}

/**
 * Prints HTML using a hidden in-page iframe so it works even when browser pop-ups are blocked
 * (zero window.open calls).
 */
export function printHtmlInFrame(html: string) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    uiToast('Could not open print preview', 'error');
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  };
  setTimeout(triggerPrint, 350);
}
