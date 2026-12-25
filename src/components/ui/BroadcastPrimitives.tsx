"use client";

import type { ReactNode } from "react";
import { ChevronIcon } from "./Icons";

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[0_8px_24px_rgb(2_8_23/0.22)] ${className}`}
    >
      {children}
    </section>
  );
}

interface SectionBarProps {
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  className?: string;
}

export function SectionBar({ title, subtitle, right, className = "" }: SectionBarProps) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pb-2.5 pt-4 sm:px-5 ${className}`}>
      <div className="min-w-0">
        <h2 className="display text-lg tracking-wide">{title}</h2>
        {subtitle && <p className="mt-0.5 max-w-prose text-xs text-[var(--muted)]">{subtitle}</p>}
      </div>
      {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

interface SegmentedTabsProps<T extends string> {
  items: ReadonlyArray<{ id: T; label: string; count?: number }>;
  value: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  className?: string;
}

/** Splits a screen into parts, so only one is on show. */
export function SegmentedTabs<T extends string>({ items, value, onChange, ariaLabel, className = "" }: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex gap-2 overflow-x-auto border-b border-[var(--border)] pb-2 [scrollbar-width:none] ${className}`}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`display min-h-[42px] shrink-0 rounded-xl px-3.5 text-sm tracking-wide transition-colors -outline-offset-2 ${
              active
                ? "border-b-2 border-[#CA8A04] bg-[#FACC15] text-[#091326] shadow-sm"
                : "bg-[var(--surface-2)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
            }`}
          >
            {item.label}
            {Boolean(item.count) && (
              <span
                className={`ml-1.5 inline-flex min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-black tabular-nums ${
                  active ? "bg-[#091326] text-[#FACC15]" : "bg-[#DC2626] text-white"
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Pick one of a few short options. */
export function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled,
  className = "",
}: {
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`flex gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1 ${className}`}
    >
      {options.map((o) => {
        const active = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onChange(o.id)}
            className={`min-h-[42px] min-w-0 flex-1 rounded-lg px-2 text-xs font-extrabold uppercase tracking-wide leading-tight transition-colors disabled:opacity-50 ${
              active
                ? "border-b-2 border-[#CA8A04] bg-[#FACC15] text-[#091326] shadow-sm"
                : "text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Extra options that stay out of the way until asked for. */
export function More({ label, note, children, className = "" }: { label: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={`group ${className}`}>
      <summary className="flex min-h-[48px] list-none items-center justify-between gap-3 rounded-lg text-sm font-bold">
        <span>
          {label}
          {note && <span className="ml-2 font-normal text-[var(--muted)]">{note}</span>}
        </span>
        <ChevronIcon size={18} className="text-[var(--muted)] transition-transform group-open:rotate-90" />
      </summary>
      {children}
    </details>
  );
}

const FORM_STYLE = {
  W: { bg: "#16A34A", fg: "#FFFFFF" },
  D: { bg: "#64748B", fg: "#FFFFFF" },
  L: { bg: "#DC2626", fg: "#FFFFFF" },
} as const;

export function FormStrip({ form, size = "sm" }: { form: ReadonlyArray<"W" | "D" | "L">; size?: "xs" | "sm" }) {
  if (form.length === 0) return <span className="text-xs text-[var(--muted)]">–</span>;
  const dim = size === "xs" ? "h-5 w-5 text-[11px]" : "h-6 w-6 text-xs";
  return (
    <span className="inline-flex gap-1">
      {form.map((f, idx) => (
        <span
          key={idx}
          className={`flex ${dim} items-center justify-center rounded-md font-black shadow-xs`}
          style={{ backgroundColor: FORM_STYLE[f].bg, color: FORM_STYLE[f].fg }}
        >
          {f}
        </span>
      ))}
    </span>
  );
}

export function HairlineMeter({ value, max = 100, tone = "plain" }: { value: number; max?: number; tone?: "plain" | "auto" }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  const color =
    tone === "plain" ? "#2563EB" : pct >= 72 ? "var(--good)" : pct >= 48 ? "var(--warning)" : "var(--danger)";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
      <div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
}
