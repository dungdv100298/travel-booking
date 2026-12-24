"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

type DialogProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Không cho đóng bằng Esc hoặc nút ✕, dùng khi người dùng buộc phải chọn. */
  dismissible?: boolean;
};

/** Dùng <dialog> gốc: trình duyệt tự giữ focus bên trong và trả focus khi đóng. */
export function Dialog({ title, onClose, children, dismissible = true }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg overflow-y-auto rounded-xl bg-white p-4 text-ink shadow-xl sm:p-6"
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-xl font-semibold">
          {title}
        </h2>
        {dismissible ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface"
          >
            <X aria-hidden className="size-5" />
          </button>
        ) : null}
      </div>
      {children}
    </dialog>
  );
}
