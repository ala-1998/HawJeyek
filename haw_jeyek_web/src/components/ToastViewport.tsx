import { useEffect } from 'react';
import { useToastStore } from '../store/toast.store';

const TOAST_DURATION_MS = 4000;

export default function ToastViewport() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  useEffect(() => {
    const timers = toasts.map((toast) =>
      window.setTimeout(() => dismiss(toast.id), TOAST_DURATION_MS),
    );

    return () => timers.forEach(window.clearTimeout);
  }, [dismiss, toasts]);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-20 z-[80] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-6 sm:items-end sm:px-0"
      aria-live="polite"
      aria-relevant="additions"
      aria-label="Notifications"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-xl px-4 py-3 text-sm font-bold text-white shadow-xl sm:w-auto ${
            toast.kind === 'success' ? 'bg-green-700' : 'bg-red-700'
          }`}
        >
          <span aria-hidden="true" className="text-base leading-5">
            {toast.kind === 'success' ? '✓' : '!'}
          </span>
          <span className="min-w-0 flex-1 break-words">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            aria-label="Fermer la notification"
            className="-mr-1 rounded px-1 text-white/80 hover:bg-white/15 hover:text-white"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
