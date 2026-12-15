import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

/**
 * Accessible confirmation modal built on native <dialog>.showModal().
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onClose,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const result = dialog.returnValue;
    dialog.returnValue = '';
    if (result === 'confirm') {
      onConfirm?.();
    }
    onClose?.();
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={handleClose}
      className="p-0"
    >
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                danger ? 'bg-rose-500/15 text-rose-400' : 'bg-sky-500/15 text-sky-400'
              }`}
            >
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 id={titleId} className="text-lg font-bold text-white">
              {title}
            </h1>
          </div>
          <form method="dialog">
            <button
              type="submit"
              value="cancel"
              aria-label="Close confirmation dialog"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-300">{message}</p>

        <form method="dialog" className="mt-6 flex justify-end gap-3">
          <button
            type="submit"
            value="cancel"
            autoFocus
            className="rounded-xl border border-slate-600/60 bg-slate-800/70 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700"
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            value="confirm"
            className={`rounded-xl px-4 py-2 text-sm font-semibold text-white ${
              danger
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'btn-gradient'
            }`}
          >
            {confirmLabel}
          </button>
        </form>
      </div>
    </dialog>
  );
}
