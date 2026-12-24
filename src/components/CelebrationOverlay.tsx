"use client";

import { useEffect, type CSSProperties } from "react";
import { useGameStore } from "@/store/gameStore";
import { ClubCrest, TrophyGraphic } from "./assets/ProceduralAssets";
import { Button } from "./ui/Buttons";

/** A short, skippable moment for the big days. Paper strips are plain divs in club colours. */
export function CelebrationOverlay() {
  const celebration = useGameStore((s) => s.career?.pulse.celebration ?? null);
  const club = useGameStore((s) =>
    s.career?.database.clubs.find((c) => c.id === s.career?.userClubId),
  );
  const dismiss = useGameStore((s) => s.dismissCelebration);

  useEffect(() => {
    if (!celebration) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [celebration, dismiss]);

  if (!celebration || !club) return null;
  const isTrophy = celebration.kind === "trophy" || celebration.kind === "title";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/70 p-5"
      onClick={dismiss}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {Array.from({ length: 28 }).map((_, i) => (
          <span
            key={i}
            className="confetti"
            style={
              {
                left: `${(i * 37) % 100}%`,
                backgroundColor: i % 3 === 0 ? "#F8FAFC" : i % 2 ? club.colors.primary : club.colors.secondary,
                animationDelay: `${(i % 9) * 0.16}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div
        className="celebrate-in relative w-full max-w-md rounded-2xl bg-[var(--club)] p-8 text-center text-[var(--club-ink)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center gap-4">
          <ClubCrest
            clubId={club.id}
            shortName={club.shortName}
            primary={club.colors.primary}
            secondary={club.colors.secondary}
            reputation={club.reputation}
            size={isTrophy ? 64 : 84}
          />
          {isTrophy && <TrophyGraphic kind={celebration.kind === "title" ? "league" : "domestic_cup"} size={96} />}
        </div>
        <h2 id="celebration-title" className="mt-4 display text-3xl">
          {celebration.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed">{celebration.detail}</p>
        <Button kind="club" autoFocus onClick={dismiss} className="mt-5 w-full">
          Carry on
        </Button>
      </div>
    </div>
  );
}
