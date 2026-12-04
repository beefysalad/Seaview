"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CheckCircle2 } from "lucide-react";

type Toast = { id: number; message: string };
const ToastContext = createContext<(message: string) => void>(() => undefined);

export function useToast() { return useContext(ToastContext); }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, message }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4500);
  }, []);
  return <ToastContext.Provider value={push}>
    {children}
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-4 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6">
      {toasts.map((toast) => <p key={toast.id} className="pointer-events-auto flex max-w-sm items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm shadow-lg">
        <CheckCircle2 className="size-4 shrink-0 text-primary" aria-hidden="true" />{toast.message}
      </p>)}
    </div>
  </ToastContext.Provider>;
}
