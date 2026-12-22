"use client";

import { useEffect, useId, useRef } from "react";

type Props = {
  title: string;
  confirmLabel: string;
  /** For a question about cancelling, where "Annuler" could mean both answers. */
  cancelLabel?: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children: React.ReactNode;
};

/** Mount it to open it. The native dialog keeps the focus inside and closes on Escape. */
export default function ConfirmDialog({ title, confirmLabel, cancelLabel = "Annuler", busy, onConfirm, onCancel, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-xl bg-surface p-6 text-ink backdrop:bg-ink/50"
    >
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="button" className="btn btn-main" disabled={busy} onClick={onConfirm}>
          {busy ? "En cours…" : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
