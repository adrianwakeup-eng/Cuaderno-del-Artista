import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import {
  resolveActiveConfirmDialog,
  subscribeConfirmDialog,
  type ConfirmDialogRequest,
} from '../utils/confirmDialog';

/**
 * App-wide confirmation modal rendered in the browser top-layer via `<dialog>.showModal()`.
 * Always appears above every view, panel, and even other native `<dialog>` overlays
 * (such as Tarot del Día and Notas de Guitarra).
 */
export const GlobalConfirmDialog: React.FC = () => {
  const [request, setRequest] = useState<ConfirmDialogRequest | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    return subscribeConfirmDialog(setRequest);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (request) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          dialog.setAttribute('open', 'true');
        }
      }
      // Focus "Cancelar" by default so an accidental Enter never deletes data
      window.requestAnimationFrame(() => {
        cancelBtnRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [request]);

  const handleCancel = () => {
    resolveActiveConfirmDialog(false);
  };

  const handleConfirm = () => {
    resolveActiveConfirmDialog(true);
  };

  const opts = request?.options;
  const isWarning = opts?.tone === 'warning';

  return (
    <dialog
      ref={dialogRef}
      aria-modal="true"
      aria-labelledby="atelier-confirm-title"
      aria-describedby="atelier-confirm-desc"
      className="atelier-confirm-dialog m-auto bg-transparent p-4 max-w-md w-[min(92vw,28rem)] overflow-visible focus:outline-none"
      onCancel={(e) => {
        e.preventDefault();
        handleCancel();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') {
          e.stopPropagation();
        }
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          handleCancel();
        }
      }}
    >
      {opts && (
        <div
          className="relative rounded-2xl leather-panel bg-[#241309] p-5 border border-[#e3b366]/70 shadow-[0_24px_64px_rgba(0,0,0,0.82)] text-[#f6e3c2] space-y-3.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Cerrar confirmación"
            className="absolute top-3.5 right-3.5 p-1 rounded-lg text-[#d7b585]/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-3 pr-7">
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                isWarning
                  ? 'bg-[#6b4212]/45 border-[#e8b45a]/60 text-[#f8cb73]'
                  : 'bg-[#7c1d28]/50 border-[#e0707b]/55 text-[#ff9ea7]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3
                id="atelier-confirm-title"
                className="font-display text-base sm:text-[17px] leading-snug text-[#ffebc2]"
              >
                {opts.title}
              </h3>
              {opts.itemName && (
                <p className="mt-1 inline-block max-w-full truncate rounded-md bg-[#3a1f0f] border border-[#c99552]/40 px-2 py-0.5 text-xs font-semibold text-[#ffe2a8]">
                  {opts.itemName}
                </p>
              )}
            </div>
          </div>

          <div id="atelier-confirm-desc" className="space-y-1.5 text-xs sm:text-sm text-[#e8d1ae] leading-relaxed">
            <p>{opts.message}</p>
            {opts.detail && (
              <p className="text-[11px] sm:text-xs text-[#cbb089]">{opts.detail}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#c99552]/25">
            <button
              ref={cancelBtnRef}
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 rounded-xl bg-[#381f10] hover:bg-[#522e17] border border-[#c99552]/45 text-xs font-medium text-[#f5dfb8] transition-colors cursor-pointer"
            >
              {opts.cancelLabel ?? 'Cancelar'}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-md transition-all cursor-pointer ${
                isWarning
                  ? 'bg-gradient-to-b from-[#cf8e3b] to-[#985c1b] hover:brightness-110 border border-[#f5c879]/50'
                  : 'bg-gradient-to-b from-[#a52734] to-[#7c1b25] hover:brightness-110 border border-[#f29aa2]/45'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{opts.confirmLabel ?? 'Sí, eliminar'}</span>
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
};
