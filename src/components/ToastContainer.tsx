import { X } from 'lucide-react';
import type { ToastItem } from '../types';

interface Props {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: Props) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-sm shadow-xl border ${
            toast.variant === 'error'
              ? 'bg-red-950 text-red-100 border-red-800'
              : toast.variant === 'success'
                ? 'bg-[#0b0d12] text-white border-[#d6ff4d]/50'
                : 'bg-[#0b0d12] text-white border-white/15'
          }`}
        >
          <span className="flex-1">{toast.message}</span>
          <div className="flex items-center gap-2 shrink-0">
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
                className="mono-label px-3 py-1 rounded-full bg-[#d6ff4d] text-[#0b0d12] hover:brightness-95"
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-full opacity-70 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
