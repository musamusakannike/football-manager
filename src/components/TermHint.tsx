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
        className="inline-flex items-center gap-0.5 border-b border-dotted border-slate-400 dark:border-slate-500 text-inherit hover:text-emerald-600 dark:hover:text-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-xs"
        aria-expanded={open}
        title={entry.short}
      >
        <span>{label ?? termKey}</span>
        <span className="text-[10px] opacity-70" aria-hidden="true">?</span>
      </button>

      {open && (
        <span
          role="dialog"
          aria-label={entry.term}
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-4 bottom-20 z-50 mx-auto max-w-sm rounded-xl border border-slate-200 bg-white p-3.5 text-left text-xs text-slate-700 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:absolute sm:inset-x-auto sm:bottom-full sm:left-0 sm:mb-2 sm:w-64"
        >
          <span className="mb-1 flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-white">
            <span>{entry.term}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close explanation"
            >
              Close
            </button>
          </span>
          <span className="block text-slate-600 dark:text-slate-300 leading-relaxed">
            {entry.explanation}
          </span>
        </span>
      )}
    </span>
  );
}
