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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#05070b]/90 p-5"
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
        className="celebrate-in relative w-full max-w-md border border-[#323d55] bg-[#12161f] p-6 text-center text-[#f1f5f9]"
        style={{ borderTop: `4px solid ${club.colors.primary}` }}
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
        <h2 id="celebration-title" className="mt-4 text-2xl font-black tracking-tight">
          {celebration.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#a9b6cb]">{celebration.detail}</p>
        <Button kind="primary" autoFocus onClick={dismiss} className="mt-5 w-full">
          Carry on
        </Button>
      </div>
    </div>
  );
}
