"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type ToastInput = {
  message: string;
  /** 「取り消す」などのボタン */
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  tone?: "default" | "error";
};

type ToastState = ToastInput & { id: number };

const ToastContext = createContext<(toast: ToastInput) => void>(() => {});

/** 画面遷移しても消えない通知を出す。アクション付きは長めに表示する */
export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  const show = useCallback((input: ToastInput) => {
    seq.current += 1;
    setBusy(false);
    setToast({ ...input, id: seq.current });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const ms = toast.onAction ? 6000 : 3000;
    const timer = setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, ms);
    return () => clearTimeout(timer);
  }, [toast]);

  const runAction = async () => {
    if (!toast?.onAction || busy) return;
    const id = toast.id;
    setBusy(true);
    try {
      await toast.onAction();
      setToast((current) => (current?.id === id ? null : current));
    } catch (err) {
      show({
        message: err instanceof Error ? err.message : "操作に失敗しました",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast ? (
          <div key={toast.id} className={`toast ${toast.tone === "error" ? "toast-error" : ""}`}>
            <p className="toast-message">{toast.message}</p>
            {toast.onAction && toast.actionLabel ? (
              <button type="button" className="toast-action" onClick={runAction} disabled={busy}>
                {toast.actionLabel}
              </button>
            ) : null}
            <button
              type="button"
              className="toast-close"
              onClick={() => setToast(null)}
              aria-label="閉じる"
            >
              ✕
            </button>
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}
