import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from 'lucide-react';
import { DialogPayload, registerDialogHandler, subscribeToasts, ToastPayload } from '../utils/ui';

export default function PortalUI() {
  const [toasts, setToasts] = useState<ToastPayload[]>([]);
  const [dialog, setDialog] = useState<DialogPayload | null>(null);
  const [inputVal, setInputVal] = useState('');

  useEffect(() => {
    const unsub = subscribeToasts((t) => {
      setToasts((prev) => [...prev, t]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== t.id));
      }, 4200);
    });
    registerDialogHandler((d) => {
      setInputVal('');
      setDialog(d);
    });
    return () => {
      unsub();
      registerDialogHandler(null);
    };
  }, []);

  const closeDialog = (cancelled: boolean) => {
    if (!dialog) return;
    const d = dialog;
    setDialog(null);
    if (d.kind === 'confirm') d.resolve(!cancelled);
    else d.resolve(cancelled ? null : inputVal);
  };

  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDialog(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, inputVal]);

  return (
    <>
      {/* Floating Portal Toasts */}
      <div className="fixed top-20 right-4 z-[100] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: 40, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.95 }}
              className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl shadow-xl backdrop-blur-xl border ${
                t.type === 'success'
                  ? 'bg-emerald-50/95 border-emerald-200 text-emerald-800'
                  : t.type === 'error'
                  ? 'bg-rose-50/95 border-rose-200 text-rose-800'
                  : 'bg-white/95 border-slate-200 text-slate-800'
              }`}
            >
              <div className="shrink-0 mt-0.5">
                {t.type === 'success' && <CheckCircle2 size={18} className="text-emerald-600" />}
                {t.type === 'error' && <AlertCircle size={18} className="text-rose-600" />}
                {t.type === 'info' && <Info size={18} className="text-indigo-600" />}
              </div>
              <p className="text-sm font-bold flex-1 leading-snug">{t.message}</p>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="p-0.5 rounded-lg opacity-60 hover:opacity-100"
              >
                <X size={15} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Portal-Native Confirm / Prompt Modal */}
      <AnimatePresence>
        {dialog && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => closeDialog(true)}
            className="fixed inset-0 z-[110] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => { e.preventDefault(); closeDialog(false); }}
              className="w-full max-w-md bg-white/95 backdrop-blur-xl rounded-3xl p-6 shadow-2xl border border-white space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${dialog.danger ? 'bg-rose-100 text-rose-600' : 'bg-violet-100 text-violet-600'}`}>
                  <AlertTriangle size={20} />
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-extrabold text-slate-800">{dialog.title}</h3>
                  <p className="text-sm font-medium text-slate-600 mt-1 leading-relaxed">{dialog.message}</p>
                </div>
              </div>

              {dialog.kind === 'prompt' && (
                <input
                  autoFocus
                  type="text"
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                  placeholder={dialog.placeholder || 'Type here…'}
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-200 bg-white focus:border-violet-500 focus:ring-4 focus:ring-violet-100 outline-none text-sm font-bold text-slate-800"
                />
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => closeDialog(true)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm transition-colors"
                >
                  {dialog.cancelText || 'Cancel'}
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2.5 rounded-xl text-white font-bold text-sm shadow-md active:scale-95 transition-all ${
                    dialog.danger
                      ? 'bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-600 hover:to-pink-700'
                      : 'bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500'
                  }`}
                >
                  {dialog.confirmText || 'Confirm'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
