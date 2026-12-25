"use client";

import { useEffect, useMemo, useState } from "react";
import {
  getFormationCoords,
  getFormationSlots,
  getUserLeagueTable,
  ordinal,
  type LiveMatchSession,
  type MatchSide,
  type Player,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { ManagerBust, PlayerBust, StadiumBackdropImage } from "../assets/ModularArt";
import { ClubCrest } from "../assets/ProceduralAssets";
import { FormStrip } from "../ui/BroadcastPrimitives";
import { Button } from "../ui/Buttons";
import { ArrowRightIcon } from "../ui/Icons";

const REVEAL_DURATION_MS = 6000;

export function LineupReveal({
  session,
  userSide,
  playersById,
  onContinue,
}: {
  session: LiveMatchSession;
  userSide: MatchSide;
  playersById: ReadonlyMap<string, Player>;
  onContinue: () => void;
}) {
  const career = useGameStore((s) => s.career);
  const [remainingMs, setRemainingMs] = useState(REVEAL_DURATION_MS);

  useEffect(() => {
    const start = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const left = Math.max(0, REVEAL_DURATION_MS - elapsed);
      setRemainingMs(left);
      if (left <= 0) {
        window.clearInterval(timer);
        onContinue();
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [onContinue]);

  const leagueStanding = useMemo(() => {
    if (!career) return null;
    const table = getUserLeagueTable(career);
    return table.find((r) => r.clubId === career.userClubId) ?? null;
  }, [career]);

  if (!career) return null;

  const userTeam = session[userSide];
  const oppTeam = session[userSide === "home" ? "away" : "home"];
  const userPrimary = userTeam.colors?.primary ?? "#1D4ED8";
  const userSecondary = userTeam.colors?.secondary ?? "#FACC15";

  const coords = getFormationCoords(userTeam.tactics);
  const slots = getFormationSlots(userTeam.tactics);
  const starters = userTeam.tactics.lineup.slice(0, 11);
  const subs = userTeam.tactics.bench
    .map((id) => playersById.get(id))
    .filter((p): p is Player => Boolean(p));

  const progressPct = Math.max(0, Math.min(100, (remainingMs / REVEAL_DURATION_MS) * 100));
  const secondsLeft = Math.ceil(remainingMs / 1000);

  return (
    <div
      onClick={onContinue}
      role="region"
      aria-label="Starting line-up reveal"
      className="animate-broadcast-in relative overflow-hidden rounded-3xl border-2 border-[#345388] bg-[#071021] text-white shadow-[0_24px_70px_rgba(2,8,23,0.75)] cursor-pointer"
    >
      <StadiumBackdropImage variant="tunnel" priority />

      <div className="relative z-10 p-4 sm:p-6">
        {/* Top Broadcast Matchup Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#21375E] pb-3.5">
          <div className="flex items-center gap-3">
            <ClubCrest
              clubId={userTeam.clubId}
              shortName={userTeam.shortName ?? userTeam.clubName.slice(0, 3)}
              primary={userPrimary}
              secondary={userSecondary}
              reputation={userTeam.reputation}
              size={44}
            />
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#FACC15]">
                STARTING XI · {userTeam.tactics.customFormation?.name ?? userTeam.tactics.formation}
              </p>
              <h1 className="display text-2xl sm:text-3xl">{userTeam.clubName}</h1>
            </div>
          </div>

          {/* Opponent Badge */}
          <div className="flex items-center gap-2.5 rounded-xl border border-[#2A4576] bg-[#0B162C]/90 px-3 py-2">
            <span className="display text-xs text-[#94A8C7]">VS</span>
            <ClubCrest
              clubId={oppTeam.clubId}
              shortName={oppTeam.shortName ?? oppTeam.clubName.slice(0, 3)}
              primary={oppTeam.colors?.primary ?? "#334155"}
              secondary={oppTeam.colors?.secondary ?? "#FFFFFF"}
              reputation={oppTeam.reputation}
              size={30}
            />
            <span className="display text-sm sm:text-base">{oppTeam.clubName}</span>
          </div>
        </div>

        {/* Main Reveal Layout: Pitch Formation + Manager & Subs Rail */}
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.85fr)]">
          {/* 11 Starters on Lush Stadium Pitch */}
          <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl border-2 border-[#2A5C3B] bg-[#1D5B34] shadow-inner sm:aspect-[16/13]">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <rect key={i} x={0} y={i * 16.66} width={100} height={8.33} fill="#ffffff" fillOpacity="0.04" />
              ))}
              <g fill="none" stroke="#ffffff" strokeOpacity="0.38" strokeWidth="0.45">
                <rect x="3" y="3" width="94" height="94" />
                <line x1="3" y1="50" x2="97" y2="50" />
                <circle cx="50" cy="50" r="10" />
                <rect x="24" y="3" width="52" height="15" />
                <rect x="24" y="82" width="52" height="15" />
              </g>
            </svg>

            {starters.map((pid, idx) => {
              const player = playersById.get(pid);
              const coord = coords[idx] ?? { x: 50, y: 50 };
              const leftPct = Math.max(11, Math.min(89, coord.y));
              const topPct = idx === 0 ? 86 : Math.max(11, 9 + (91 - coord.x) * 0.83);
              const shirtNum = idx + 1;
              return (
                <div
                  key={`${pid}-${idx}`}
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    transform: "translate(-50%, -50%)",
                  }}
                  className="absolute z-10 flex w-auto max-w-[92px] flex-col items-center"
                >
                  <PlayerBust
                    playerId={pid}
                    primary={idx === 0 ? "#FACC15" : userPrimary}
                    secondary={idx === 0 ? "#091326" : userSecondary}
                    size={42}
                    shirtNumber={shirtNum}
                    className="rounded-xl border-white/80 shadow-lg"
                  />
                  <div className="mt-1 flex max-w-[84px] items-center gap-1 rounded-md border border-[#345388] bg-[#071021]/95 px-1.5 py-0.5 leading-tight shadow">
                    <span className="shrink-0 text-[10px] font-black leading-tight tabular-nums text-[#FACC15]">
                      {shirtNum}
                    </span>
                    <span className="truncate text-[10px] font-extrabold uppercase leading-tight tracking-tight text-white sm:text-[11px]">
                      {player ? player.lastName : slots[idx]}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: Manager Card + Substitutes Strip */}
          <div className="flex flex-col gap-3">
            {/* Manager Broadcast Card */}
            <div className="rounded-2xl border border-[#2A4576] bg-[#0B162C]/92 p-4 shadow-lg">
              <div className="flex items-center gap-3.5">
                <ManagerBust seedId={`mgr_${career.managerName}`} accent="#FACC15" size={76} priority />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-widest text-[#FACC15]">
                    HEAD COACH
                  </p>
                  <p className="display truncate text-2xl">{career.managerName}</p>
                  <p className="mt-0.5 text-xs text-[#94A8C7]">{session.environment.stadiumName}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#21375E] pt-3">
                <div className="rounded-xl bg-[#162849] px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A8C7]">
                    LEAGUE POSITION
                  </p>
                  <p className="display mt-0.5 text-xl text-[#FACC15]">
                    {leagueStanding && leagueStanding.played > 0
                      ? `${ordinal(leagueStanding.position)} · ${leagueStanding.points} PTS`
                      : "SEASON OPENER"}
                  </p>
                </div>
                <div className="rounded-xl bg-[#162849] px-3 py-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A8C7]">
                    RECENT FORM
                  </p>
                  <div className="mt-1">
                    <FormStrip form={leagueStanding?.form ?? []} size="xs" />
                  </div>
                </div>
              </div>
            </div>

            {/* Substitutes Strip */}
            <div className="rounded-2xl border border-[#2A4576] bg-[#0B162C]/92 p-4 shadow-lg">
              <p className="display text-sm tracking-wider text-[#FACC15]">SUBSTITUTES BENCH</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {subs.map((p, idx) => (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A4576] bg-[#162849] px-2.5 py-1 text-xs font-bold text-white"
                  >
                    <span className="text-[10px] font-black tabular-nums text-[#FACC15]">
                      {idx + 12}
                    </span>
                    <span className="truncate max-w-[110px]">{p.lastName}</span>
                    <span className="text-[10px] font-semibold text-[#94A8C7]">
                      {p.positions.primary}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            {/* Countdown Progress & Skip Button */}
            <div
              className="rounded-2xl border border-[#2A4576] bg-[#0B162C]/95 p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#94A8C7]">
                <span>TAP ANYWHERE TO CONTINUE</span>
                <span className="tabular-nums text-[#FACC15]">{secondsLeft}s</span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#162849]">
                <div
                  className="h-full rounded-full bg-[#FACC15] transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <Button
                kind="primary"
                onClick={onContinue}
                className="mt-3 min-h-[52px] w-full text-base"
              >
                SKIP TO KICK-OFF
                <ArrowRightIcon size={18} />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
