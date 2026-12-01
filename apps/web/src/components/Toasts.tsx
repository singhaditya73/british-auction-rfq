import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertIcon, CheckIcon, InfoIcon, XIcon } from "./Icons";

type ToastTone = "success" | "warning" | "error" | "info";

interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
}

interface ToastItem extends ToastInput {
  id: string;
  tone: ToastTone;
}

interface ToastContextValue {
  push: (input: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
const MAX_TOASTS = 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (input: ToastInput) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      const tone = input.tone ?? "success";
      setToasts((current) => [...current.slice(-(MAX_TOASTS - 1)), { ...input, id, tone }]);
      const timer = setTimeout(() => dismiss(id), 6_500);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const activeTimers = timers.current;
    return () => {
      for (const timer of activeTimers.values()) clearTimeout(timer);
      activeTimers.clear();
    };
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-end gap-2.5 p-4 sm:inset-x-auto sm:bottom-5 sm:right-5"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const icon =
    toast.tone === "success" ? (
      <CheckIcon className="size-4" />
    ) : toast.tone === "info" ? (
      <InfoIcon className="size-4" />
    ) : (
      <AlertIcon className="size-4" />
    );

  const iconTone =
    toast.tone === "success"
      ? "text-forest"
      : toast.tone === "warning"
        ? "text-amber"
        : toast.tone === "error"
          ? "text-rust"
          : "text-sky";

  return (
    <div
      className="toast toast-enter"
      data-tone={toast.tone}
      role={toast.tone === "error" ? "alert" : "status"}
    >
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 shrink-0 ${iconTone}`}>{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold leading-5 text-ink">
            {toast.title}
          </p>
          {toast.description && (
            <p className="mt-0.5 text-[12px] leading-[1.45] text-muted">
              {toast.description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          className="-m-1 shrink-0 rounded-[3px] p-1 text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/25"
          aria-label="Dismiss notification"
        >
          <XIcon className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
