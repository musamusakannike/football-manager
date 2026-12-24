"use client";

import { useState } from "react";
import { GLOSSARY } from "@/ui/glossary";

interface TermHintProps {
  termKey: keyof typeof GLOSSARY;
  label?: string;
  className?: string;
}

export function TermHint({ termKey, label, className = "" }: TermHintProps) {
  const [open, setOpen] = useState(false);
  const entry = GLOSSARY[termKey];
  if (!entry) return <span>{label ?? termKey}</span>;

  return (
    <span className={`relative inline-flex items-center ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="relative inline-flex items-center gap-0.5 border-b border-dotted border-[var(--muted)] text-inherit before:absolute before:-inset-x-2 before:-inset-y-3.5 hover:text-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        aria-expanded={open}
        title={entry.short}
      >
        <span>{label ?? termKey}</span>
        <span className="text-[10px] opacity-75" aria-hidden="true">?</span>
      </button>

      {open && (
        <span
          role="dialog"
          aria-label={entry.term}
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-4 bottom-20 z-50 mx-auto max-w-sm border border-[var(--border-strong)] bg-[var(--surface)] p-3.5 text-left text-xs text-[var(--foreground)] shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-full sm:left-0 sm:mb-2 sm:w-64"
        >
          <span className="mb-1 flex items-center justify-between gap-2 text-[13px] font-bold text-[var(--accent)]">
            <span>{entry.term}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-[44px] border border-[var(--border)] px-3 text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
              aria-label="Close explanation"
            >
              Close
            </button>
          </span>
          <span className="block font-sans leading-relaxed text-[var(--muted)]">
            {entry.explanation}
          </span>
        </span>
      )}
    </span>
  );
}
