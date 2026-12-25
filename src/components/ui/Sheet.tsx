"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "./Icons";

/** Every pop-up in the game: slides up on phones, centred on larger screens. Escape or a tap outside closes it. */
export function Sheet({
  title,
  onClose,
  children,
  width = "sm:max-w-md",
  header,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
  /** Replaces the plain title when the sheet has its own heading. */
  header?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) {
      el.showModal();
      // The browser would pick the close button. React's autoFocus runs too early to help.
      (el.querySelector<HTMLElement>("[data-autofocus]") ?? el).focus();
    }
    return () => el?.close();
  }, []);

  return createPortal(
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label={title}
      className={`sheet ${width}`}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onClick={(e) => {
        // The page behind must not react to taps in here.
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="p-4 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          {header ?? <h2 className="display pt-1.5 text-2xl leading-none">{title}</h2>}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
          >
            <CloseIcon size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}
