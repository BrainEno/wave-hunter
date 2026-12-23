/**
 * Atelier Press — Lightweight Non-Intrusive Toast Notification System.
 */

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Icon } from '../icons/Icon';

export type ToastTone = 'info' | 'ok' | 'warn';

export interface ToastItem {
  readonly id: number;
  readonly tone: ToastTone;
  readonly message: string;
}

export interface ToastContextValue {
  readonly pushToast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextToastId = 1;

export function ToastProvider({ children }: { readonly children: ReactNode }): React.ReactElement {
  const [toasts, setToasts] = useState<readonly ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastTone = 'info') => {
      const id = nextToastId++;
      setToasts((prev) => [...prev.slice(-2), { id, tone, message }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 3200);
    },
    [dismiss],
  );

  const value = useMemo<ToastContextValue>(() => ({ pushToast }), [pushToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="ds-toast-stack" aria-live="polite" aria-atomic="true">
        {toasts.map((toast) => (
          <div key={toast.id} className={`ds-toast ds-toast--${toast.tone}`} role="status">
            <Icon
              name={toast.tone === 'ok' ? 'check' : toast.tone === 'warn' ? 'warning' : 'info'}
              size={15}
            />
            <span>{toast.message}</span>
            <button
              type="button"
              className="ds-toast__close"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss"
            >
              <Icon name="close" size={13} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Dispatch transient UI confirmations without blocking workflows. */
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (ctx === null) {
    return { pushToast: () => undefined };
  }
  return ctx;
}
