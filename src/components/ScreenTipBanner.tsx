"use client";

import { SCREEN_TIPS } from "@/ui/glossary";
import { useGameStore } from "@/store/gameStore";

interface ScreenTipBannerProps {
  tipKey: keyof typeof SCREEN_TIPS;
}

export function ScreenTipBanner({ tipKey }: ScreenTipBannerProps) {
  const seen = useGameStore((s) => Boolean(s.seenScreenTips[tipKey]));
  const dismissScreenTip = useGameStore((s) => s.dismissScreenTip);

  if (seen) return null;
  const tip = SCREEN_TIPS[tipKey];
  if (!tip) return null;

  return (
    <aside
      aria-label={`Tip: ${tip.title}`}
      className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border)] border-l-3 border-l-amber-500 bg-[var(--surface)] px-3.5 py-2.5 text-xs"
    >
      <p className="leading-relaxed text-[var(--muted)]">
        <strong className="mr-1.5 font-mono uppercase text-[var(--foreground)]">
          TIP · {tip.title}:
        </strong>
        {tip.body}
      </p>
      <button
        type="button"
        onClick={() => dismissScreenTip(tipKey)}
        className="min-h-[44px] shrink-0 border border-[var(--border)] bg-[var(--surface-2)] px-3.5 font-mono text-[11px] font-bold uppercase hover:border-[var(--accent)]"
      >
        Got it
      </button>
    </aside>
  );
}
