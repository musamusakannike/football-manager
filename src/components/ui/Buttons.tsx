import type { ButtonHTMLAttributes } from "react";

const BASE =
  "inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold tracking-wide transition-all duration-100 select-none disabled:cursor-not-allowed disabled:opacity-45 disabled:active:translate-y-0";

const CHUNKY =
  "display text-[15px] tracking-wider shadow-sm active:translate-y-0.5 active:border-b-2";

const KINDS = {
  /** One per screen: vivid game yellow primary CTA with gold 3D bevel. */
  primary: `${CHUNKY} bg-[#FACC15] text-[#091326] border-b-4 border-[#CA8A04] hover:brightness-105`,
  /** Hero/club CTA: vivid game yellow with high contrast on stadium/club cards. */
  club: `${CHUNKY} bg-[#FACC15] text-[#091326] border-b-4 border-[#CA8A04] hover:brightness-105`,
  /** Secondary action: electric game blue with crisp white uppercase type. */
  secondary: `${CHUNKY} bg-[#2563EB] text-white border-b-4 border-[#1D4ED8] hover:brightness-110`,
  /** Neutral bold navy surface button for low-emphasis controls. */
  ghost:
    "display text-[15px] tracking-wider bg-[var(--surface-2)] text-[var(--foreground)] border border-[var(--border-strong)] border-b-4 hover:bg-[var(--surface-hover)] active:translate-y-0.5 active:border-b-2",
  /** Destructive crimson sports action. */
  danger: `${CHUNKY} bg-[#DC2626] text-white border-b-4 border-[#991B1B] hover:brightness-110`,
  /** Inline understated link button. */
  quiet:
    "min-h-[40px] px-2 text-sm font-semibold tracking-normal text-[var(--foreground)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-current",
} as const;

export function Button({
  kind = "secondary",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof KINDS }) {
  return <button type="button" className={`${BASE} ${KINDS[kind]} ${className}`} {...rest} />;
}
