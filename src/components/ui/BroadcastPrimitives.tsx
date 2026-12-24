"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface PanelProps {
  children: ReactNode;
  className?: string;
  accentColor?: string;
}

export function Panel({ children, className = "", accentColor }: PanelProps) {
  return (
    <section
      className={`border border-[var(--border)] bg-[var(--surface)] ${className}`}
      style={accentColor ? { borderTopWidth: "2px", borderTopColor: accentColor } : undefined}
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
    <div
      className={`flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3 ${className}`}
    >
      <div className="min-w-0">
        <h2 className="text-sm font-extrabold tracking-tight sm:text-base">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-[var(--muted)]">{subtitle}</p>}
      </div>
      {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

interface AnimatedNumberProps {
  value: number;
  format?: (val: number) => string;
  className?: string;
}

export function AnimatedNumber({ value, format, className = "" }: AnimatedNumberProps) {
  const [displayed, setDisplayed] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const start = prevRef.current;
    const end = value;
    prevRef.current = end;
    if (start === end) return;

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      const id = requestAnimationFrame(() => setDisplayed(end));
      return () => cancelAnimationFrame(id);
    }

    let raf = 0;
    const startTime = performance.now();
    const duration = 280;

    const step = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplayed(start + (end - start) * eased);
      if (p < 1) {
        raf = requestAnimationFrame(step);
      } else {
        setDisplayed(end);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span className={`tabular-nums ${className}`}>
      {format ? format(displayed) : Math.round(displayed)}
    </span>
  );
}

interface SegmentedTabsProps<T extends string> {
  items: ReadonlyArray<{ id: T; label: string; count?: number }>;
  value: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap border border-[var(--border)] bg-[var(--surface-2)]"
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
            className={`min-h-[44px] border-b-2 px-3.5 py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              active
                ? "border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)]"
                : "border-transparent text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
            }`}
          >
            {item.label}
            {typeof item.count === "number" && (
              <span className="ml-1.5 text-[11px] opacity-80">({item.count})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function FormStrip({
  form,
  size = "sm",
}: {
  form: ReadonlyArray<"W" | "D" | "L">;
  size?: "xs" | "sm";
}) {
  if (form.length === 0) {
    return <span className="text-xs text-[var(--muted)]">—</span>;
  }
  const dim = size === "xs" ? "h-5 w-5 text-[11px]" : "h-6 w-6 text-[11px]";
  return (
    <div className="flex items-center gap-1">
      {form.map((f, idx) => (
        <span
          key={idx}
          className={`flex ${dim} items-center justify-center tabular-nums font-extrabold ${
            f === "W"
              ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
              : f === "D"
                ? "bg-[var(--warning)] text-[#0B0E14]"
                : "bg-[var(--danger)] text-white"
          }`}
        >
          {f}
        </span>
      ))}
    </div>
  );
}

export function HairlineMeter({
  value,
  max = 100,
  tone = "accent",
}: {
  value: number;
  max?: number;
  tone?: "accent" | "warning" | "danger" | "auto";
}) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  const resolvedColor =
    tone === "auto"
      ? pct >= 72
        ? "bg-[var(--accent)]"
        : pct >= 48
          ? "bg-[var(--warning)]"
          : "bg-[var(--danger)]"
      : tone === "accent"
        ? "bg-[var(--accent)]"
        : tone === "warning"
          ? "bg-[var(--warning)]"
          : "bg-[var(--danger)]";
  return (
    <div className="h-1.5 w-full overflow-hidden bg-[var(--surface-2)]">
      <div className={`h-full transition-all ${resolvedColor}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
