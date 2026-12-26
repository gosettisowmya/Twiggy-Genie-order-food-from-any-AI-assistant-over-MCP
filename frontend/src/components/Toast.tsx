import React, { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  type: 'ok' | 'err' | 'info';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
  autoHideMs?: number;
}

export const Toast: React.FC<ToastProps> = ({ toast, onDismiss, autoHideMs = 4500 }) => {
  useEffect(() => {
    if (!toast || toast.type === 'err') return;
    const t = setTimeout(onDismiss, autoHideMs);
    return () => clearTimeout(t);
  }, [toast, onDismiss, autoHideMs]);

  if (!toast) return null;

  const styles =
    toast.type === 'ok'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
      : toast.type === 'err'
      ? 'bg-rose-50 border-rose-200 text-rose-800'
      : 'bg-twiggy-50 border-twiggy-200 text-twiggy-800';
  const Icon = toast.type === 'ok' ? CheckCircle2 : toast.type === 'err' ? AlertCircle : Info;

  return (
    <div
      role="status"
      className={`animate-fade-in flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs sm:text-sm font-semibold shadow-card ${styles}`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <Icon className="w-4 h-4 shrink-0" />
        <span className="break-words">{toast.text}</span>
      </span>
      <button type="button" onClick={onDismiss} className="p-1 rounded-lg hover:bg-black/5 shrink-0" aria-label="Dismiss">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
