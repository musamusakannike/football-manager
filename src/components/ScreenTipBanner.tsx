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
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-100"
    >
      <p className="leading-relaxed">
        <strong className="mr-1.5">Tip — {tip.title}:</strong>
        {tip.body}
      </p>
      <button
        type="button"
        onClick={() => dismissScreenTip(tipKey)}
        className="shrink-0 rounded-lg border border-amber-400/50 px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/50"
      >
        Got it
      </button>
    </aside>
  );
}
