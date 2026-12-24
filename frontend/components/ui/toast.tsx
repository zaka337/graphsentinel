"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, TriangleAlert, X } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from "react";

interface Toast {
  id: number;
  text: string;
  failed: boolean;
}

const Context = createContext<{ success: (text: string) => void; failure: (text: string) => void } | null>(null);

export function useToast() {
  const toast = useContext(Context);
  if (!toast) throw new Error("useToast needs a ToastProvider");
  return toast;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(0);
  const remove = useCallback((id: number) => setToasts((all) => all.filter((toast) => toast.id !== id)), []);
  const add = useCallback(
    (text: string, failed: boolean) => {
      const id = next.current++;
      setToasts((all) => [...all.slice(-2), { id, text, failed }]);
      setTimeout(() => remove(id), failed ? 9000 : 5000);
    },
    [remove],
  );
  const value = useMemo(
    () => ({ success: (text: string) => add(text, false), failure: (text: string) => add(text, true) }),
    [add],
  );

  return (
    <Context.Provider value={value}>
      {children}
      <div className="fixed right-4 bottom-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="flex items-start gap-2.5 rounded-md border border-line-strong bg-raised p-3 text-sm shadow-xl"
            >
              {toast.failed ? (
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-critical" aria-label="Failed" />
              ) : (
                <Check className="mt-0.5 size-4 shrink-0 text-low" aria-label="Done" />
              )}
              <span className="grow">{toast.text}</span>
              <button type="button" onClick={() => remove(toast.id)} aria-label="Dismiss" className="text-faint hover:text-ink">
                <X className="size-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Context.Provider>
  );
}
