import type { ButtonHTMLAttributes } from "react";

const BASE =
  "inline-flex min-h-[44px] items-center justify-center gap-2 px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45";

const KINDS = {
  /** One per screen: the thing to do next. */
  primary: "bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-90",
  /** The same, when it sits on the club's own colour. */
  club: "bg-[var(--club-ink)] text-[var(--club)] hover:opacity-90",
  secondary: "bg-[var(--surface-2)] text-[var(--foreground)] hover:bg-[var(--surface-hover)]",
  danger: "bg-[var(--surface-2)] text-[var(--danger)] hover:bg-[var(--surface-hover)]",
  quiet: "px-2 text-[var(--foreground)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-current",
} as const;

export function Button({
  kind = "secondary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof KINDS }) {
  return <button type="button" className={`${BASE} ${KINDS[kind]} ${className}`} {...rest} />;
}
