"use client";

import { useState } from "react";
import { GLOSSARY } from "@/ui/glossary";
import { Sheet } from "./ui/Sheet";

interface TermHintProps {
  termKey: keyof typeof GLOSSARY;
  label?: string;
  className?: string;
}

/** A football word the player can tap to have explained. */
export function TermHint({ termKey, label, className = "" }: TermHintProps) {
  const [open, setOpen] = useState(false);
  const entry = GLOSSARY[termKey];
  if (!entry) return <span>{label ?? termKey}</span>;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-haspopup="dialog"
        title={entry.short}
        className={`relative inline underline decoration-dotted underline-offset-4 before:absolute before:-inset-x-2 before:-inset-y-3 hover:text-[var(--foreground)] ${className}`}
      >
        {label ?? termKey}
      </button>
      {open && (
        <Sheet title={entry.term} onClose={() => setOpen(false)}>
          <p className="text-sm leading-relaxed">{entry.explanation}</p>
        </Sheet>
      )}
    </>
  );
}
