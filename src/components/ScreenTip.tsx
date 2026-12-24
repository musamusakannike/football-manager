"use client";

import { useGameStore } from "@/store/gameStore";
import { SCREEN_TIPS } from "@/ui/glossary";
import { useGuideStep } from "./Guide";
import { CloseIcon } from "./ui/Icons";

/** One sentence on a first visit. Quiet while the first-week guide is talking. */
export function ScreenTip({ tipKey }: { tipKey: string }) {
  const seen = useGameStore((s) => Boolean(s.seenScreenTips[tipKey]));
  const dismissScreenTip = useGameStore((s) => s.dismissScreenTip);
  const guiding = useGuideStep() !== null;
  const tip = SCREEN_TIPS[tipKey];
  if (seen || guiding || !tip) return null;

  return (
    <p className="mb-3 flex items-center gap-2 text-sm text-[var(--muted)]">
      <span className="max-w-prose">{tip}</span>
      <button
        type="button"
        onClick={() => dismissScreenTip(tipKey)}
        aria-label="Hide this tip"
        className="flex h-11 w-11 shrink-0 items-center justify-center hover:text-[var(--foreground)]"
      >
        <CloseIcon size={16} />
      </button>
    </p>
  );
}
