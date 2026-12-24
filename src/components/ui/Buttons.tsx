import type { ButtonHTMLAttributes } from "react";

const BASE =
  "inline-flex min-h-[44px] items-center justify-center gap-2 px-4 text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)]";

const KINDS = {
  /** One per screen: the thing to do next. */
  primary:
    "bg-[var(--accent)] text-[var(--accent-contrast)] hover:brightness-110 active:translate-y-px",
  secondary:
    "border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--foreground)] hover:border-[var(--accent)]",
  quiet: "px-2 font-bold text-[var(--accent)] underline-offset-4 hover:underline",
} as const;

export function Button({
  kind = "secondary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof KINDS }) {
  return <button type="button" className={`${BASE} ${KINDS[kind]} ${className}`} {...rest} />;
}
