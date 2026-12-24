"use client";

import type { ReactNode } from "react";
import { ChevronIcon } from "./Icons";

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl bg-[var(--surface)] ${className}`}>{children}</section>;
}

interface SectionBarProps {
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  className?: string;
}

export function SectionBar({ title, subtitle, right, className = "" }: SectionBarProps) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pb-2 pt-4 sm:px-5 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-base font-bold">{title}</h2>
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
      className={`flex gap-5 overflow-x-auto border-b border-[var(--border-strong)] [scrollbar-width:none] ${className}`}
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
            className={`min-h-[44px] shrink-0 !rounded-none border-b-[3px] pt-1 text-sm font-semibold -outline-offset-2 ${
              active
                ? "border-[var(--foreground)] text-[var(--foreground)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            {item.label}
            {Boolean(item.count) && <span className="ml-1.5 tabular-nums text-[var(--muted)]">{item.count}</span>}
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
    <div role="group" aria-label={label} className={`flex rounded-[9px] bg-[var(--surface-2)] p-0.5 ${className}`}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          disabled={disabled}
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-[44px] min-w-0 flex-1 px-2 text-xs font-semibold leading-tight disabled:opacity-50 ${
            value === o.id
              ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
              : "text-[var(--muted)] hover:text-[var(--foreground)]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Extra options that stay out of the way until asked for. */
export function More({ label, note, children, className = "" }: { label: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={`group ${className}`}>
      <summary className="flex min-h-[48px] list-none items-center justify-between gap-3 rounded-lg text-sm font-semibold">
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

const FORM_TONE = { W: "var(--good)", D: "var(--muted)", L: "var(--danger)" } as const;

export function FormStrip({ form }: { form: ReadonlyArray<"W" | "D" | "L">; size?: "xs" | "sm" }) {
  if (form.length === 0) return <span className="text-xs text-[var(--muted)]">–</span>;
  return (
    <span className="inline-flex gap-0.5">
      {form.map((f, idx) => (
        <span
          key={idx}
          className="flex h-5 w-5 items-center justify-center rounded text-[12px] font-semibold"
          style={{ color: FORM_TONE[f], backgroundColor: `color-mix(in srgb, ${FORM_TONE[f]} 14%, transparent)` }}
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
    tone === "plain" ? "var(--foreground)" : pct >= 72 ? "var(--good)" : pct >= 48 ? "var(--warning)" : "var(--danger)";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-hover)]">
      <div className="h-full rounded-full transition-[width]" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
}
