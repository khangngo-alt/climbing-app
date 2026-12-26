// A short message that fades by itself and never gets in the way.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const hide = () => setToast(null);
    const timer = setTimeout(hide, 2800);
    // moving on dismisses it, so it doesn't cover something on the next screen
    window.addEventListener('pointerdown', hide);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', hide);
    };
  }, [toast]);

  return (
    <ToastContext.Provider value={(message) => setToast({ message })}>
      {children}
      {/* always here, so screen readers notice when it fills */}
      <div role="status" className="pointer-events-none absolute inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-nav">
        {toast && (
          <p className="mb-2 animate-rise rounded-2xl border border-line bg-raised px-4 py-3 text-center text-[14px] font-semibold shadow-lg motion-reduce:animate-none">
            {toast.message}
          </p>
        )}
      </div>
    </ToastContext.Provider>
  );
}
