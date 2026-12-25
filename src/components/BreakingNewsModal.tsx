"use client";

import { useEffect } from "react";
import { getLatestBreakingNews } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatDate } from "@/ui/readings";
import {
  EditorialArtImage,
  ManagerBust,
  PlayerBust,
  StadiumBackdropImage,
} from "./assets/ModularArt";
import { ClubCrest } from "./assets/ProceduralAssets";
import { Button } from "./ui/Buttons";
import { ArrowRightIcon } from "./ui/Icons";

/**
 * Full-screen dramatic Breaking News broadcast takeover for club appointments,
 * big wins, marquee transfers, trophies, and sackings.
 */
export function BreakingNewsModal() {
  const career = useGameStore((s) => s.career);
  const dismissedIds = useGameStore((s) => s.dismissedBreakingNewsIds);
  const dismissBreakingNews = useGameStore((s) => s.dismissBreakingNews);
  const dismissCelebration = useGameStore((s) => s.dismissCelebration);

  const item = career ? getLatestBreakingNews(career) : null;
  const visible = Boolean(item && !dismissedIds[item.id]);

  const handleContinue = () => {
    if (!item) return;
    dismissBreakingNews(item.id);
    if (item.kind === "trophy") {
      dismissCelebration();
    }
  };

  useEffect(() => {
    if (!visible || !item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        dismissBreakingNews(item.id);
        if (item.kind === "trophy") dismissCelebration();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, item, dismissBreakingNews, dismissCelebration]);

  if (!career || !item || !visible) return null;

  const club = career.database.clubs.find((c) => c.id === career.userClubId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="breaking-news-headline"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#050B18] p-4 sm:p-6"
    >
      <StadiumBackdropImage variant="night" priority />

      {/* Dramatic stadium spotlight & crimson accent glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(220,38,38,0.28),transparent_60%)]"
      />

      <div className="animate-breaking-in relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-[#345388] bg-[#0B162C]/95 text-white shadow-[0_30px_90px_rgba(0,0,0,0.85)] backdrop-blur-md">
        {/* Bold Crimson BREAKING NEWS Ribbon */}
        <div className="relative overflow-hidden border-b-4 border-[#FACC15] bg-[#DC2626] px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-3 w-3 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FACC15] opacity-85" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-[#FACC15]" />
              </span>
              <span className="display text-lg tracking-wider text-white sm:text-xl">
                {item.banner}
              </span>
            </div>
            <span className="rounded-md bg-[#091326]/70 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#FACC15]">
              {formatDate(item.date, true)}
            </span>
          </div>
        </div>

        {/* Main Broadcast Content */}
        <div className="p-5 sm:p-8">
          <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
            {/* Large Semi-3D Portrait */}
            <div className="relative shrink-0">
              {item.portraitKind === "manager" ? (
                <ManagerBust
                  seedId={item.portraitSeedId}
                  accent="#FACC15"
                  size={136}
                  priority
                  className="ring-4 ring-[#FACC15]/25"
                />
              ) : item.portraitKind === "player" ? (
                <PlayerBust
                  playerId={item.portraitSeedId}
                  primary={item.clubPrimary}
                  secondary={item.clubSecondary}
                  size={136}
                  className="rounded-2xl border-[#FACC15] ring-4 ring-[#FACC15]/25"
                />
              ) : (
                <div className="relative h-[136px] w-[136px] overflow-hidden rounded-2xl border-2 border-[#FACC15] bg-[#071021] shadow-lg ring-4 ring-[#FACC15]/25">
                  <EditorialArtImage kind="trophy" className="h-full w-full" />
                </div>
              )}

              {club && (
                <div className="absolute -bottom-3 -right-3 rounded-xl border-2 border-[#345388] bg-[#071021] p-1 shadow-xl">
                  <ClubCrest
                    clubId={club.id}
                    shortName={club.shortName}
                    primary={club.colors.primary}
                    secondary={club.colors.secondary}
                    reputation={club.reputation}
                    size={42}
                  />
                </div>
              )}
            </div>

            {/* Giant Condensed Headline & Subhead */}
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <p className="inline-flex items-center gap-2 rounded-full border border-[#345388] bg-[#162849] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#FACC15]">
                {item.clubName}
              </p>
              <h1
                id="breaking-news-headline"
                className="display mt-3 text-3xl leading-[0.98] text-white sm:text-5xl"
              >
                {item.headline}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#CBD5E1] sm:text-base">
                {item.subhead}
              </p>
            </div>
          </div>

          {/* Lower Third Ticker + Primary CTA */}
          <div className="mt-7 flex flex-col gap-3 border-t border-[#21375E] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-center text-xs font-bold uppercase tracking-widest text-[#94A8C7] sm:text-left">
              TOUCHLINE SPORTS NETWORK · LIVE DESK
            </p>
            <Button
              kind="primary"
              autoFocus
              onClick={handleContinue}
              className="min-h-[54px] w-full px-8 text-lg sm:w-auto"
            >
              CONTINUE
              <ArrowRightIcon size={20} />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
