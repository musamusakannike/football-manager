"use client";

import { useEffect, type CSSProperties } from "react";
import { useGameStore } from "@/store/gameStore";
import { StadiumBackdropImage } from "./assets/ModularArt";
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
      className="fixed inset-0 z-40 flex items-center justify-center overflow-hidden bg-[#050B18]/85 p-5"
      onClick={dismiss}
    >
      <StadiumBackdropImage variant="night" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10">
        {Array.from({ length: 28 }).map((_, i) => (
          <span
            key={i}
            className="confetti"
            style={
              {
                left: `${(i * 37) % 100}%`,
                backgroundColor: i % 3 === 0 ? "#FACC15" : i % 2 ? club.colors.primary : club.colors.secondary,
                animationDelay: `${(i % 9) * 0.16}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div
        className="celebrate-in relative z-20 w-full max-w-md rounded-3xl border-2 border-[#FACC15] bg-[#0B162C]/95 p-8 text-center text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center gap-4">
          <ClubCrest
            clubId={club.id}
            shortName={club.shortName}
            primary={club.colors.primary}
            secondary={club.colors.secondary}
            reputation={club.reputation}
            size={isTrophy ? 68 : 88}
          />
          {isTrophy && <TrophyGraphic kind={celebration.kind === "title" ? "league" : "domestic_cup"} size={96} />}
        </div>
        <h2 id="celebration-title" className="mt-4 display text-4xl text-[#FACC15]">
          {celebration.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#CBD5E1]">{celebration.detail}</p>
        <Button kind="primary" autoFocus onClick={dismiss} className="mt-6 w-full text-base">
          CARRY ON
        </Button>
      </div>
    </div>
  );
}
