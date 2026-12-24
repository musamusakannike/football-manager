"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  TEAM_TALK_DEFINITIONS,
  finalizeLiveMatch,
  generatePreMatchReport,
  type HighlightLevel,
  type MatchEvent,
  type TeamTalkTone,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { playMatchSound } from "@/ui/sound";
import { ClubCrest, StadiumBackdrop } from "./assets/ProceduralAssets";
import { MomentumGraph } from "./match/MomentumGraph";
import { Pitch2D, type PitchOverlayBanner } from "./match/Pitch2D";
import { ShotMap } from "./match/ShotMap";
import { TouchlinePanel } from "./match/TouchlinePanel";

type PlaybackSpeed = 1 | 2 | 4;

interface AutoPauseConfig {
  goals: boolean;
  redCards: boolean;
  injuries: boolean;
  halftime: boolean;
  momentumSwings: boolean;
}

function formatClock(minute: number, addedMinute: number, status: string): string {
  if (status === "pre_match") return "PRE";
  if (status === "halftime") return "HT";
  if (status === "finished") return "FT";
  if (addedMinute > 0) return `${minute}+${addedMinute}'`;
  return `${minute}'`;
}

export function LiveMatchScreen() {
  const career = useGameStore((s) => s.career);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const stepMatch = useGameStore((s) => s.stepMatch);
  const simMatchToEnd = useGameStore((s) => s.simMatchToEnd);
  const applyLiveTactics = useGameStore((s) => s.applyLiveTactics);
  const sendLiveTeamTalk = useGameStore((s) => s.sendLiveTeamTalk);
  const sendLiveShout = useGameStore((s) => s.sendLiveShout);
  const answerLivePress = useGameStore((s) => s.answerLivePress);
  const dismissAssistantNote = useGameStore((s) => s.dismissAssistantNote);
  const makeLiveSubstitution = useGameStore((s) => s.makeLiveSubstitution);
  const finishLiveMatch = useGameStore((s) => s.finishLiveMatch);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(2);
  const [highlightLevel, setHighlightLevel] = useState<HighlightLevel>("key");
  const [autoPause, setAutoPause] = useState<AutoPauseConfig>({
    goals: true,
    redCards: true,
    injuries: true,
    halftime: true,
    momentumSwings: false,
  });
  const [showAutoPauseMenu, setShowAutoPauseMenu] = useState(false);
  const [commentaryFilter, setCommentaryFilter] = useState<"highlights" | "all">("highlights");
  const [ratingsTab, setRatingsTab] = useState<"home" | "away">("home");

  // Active highlight playback state (drives Pitch2D smoothly from engine sequences)
  const [activeHighlight, setActiveHighlight] = useState<MatchEvent | null>(null);
  const [highlightStepIndex, setHighlightStepIndex] = useState(0);
  const [highlightProgress, setHighlightProgress] = useState(0);
  const [overlayBanner, setOverlayBanner] = useState<PitchOverlayBanner | null>(null);
  const [isReplayingGoal, setIsReplayingGoal] = useState(false);

  const lastProcessedEventCountRef = useRef<number>(career?.liveMatch?.events.length ?? 0);
  const prevMomentumRef = useRef<number>(career?.liveMatch?.momentum ?? 0);

  const playersById = useMemo(
    () => new Map((career?.database.players ?? []).map((p) => [p.id, p])),
    [career],
  );

  const match = career?.liveMatch ?? null;
  const userSide = match && career ? (match.home.clubId === career.userClubId ? "home" : "away") : "home";

  const preMatchReport = useMemo(() => {
    if (!match || match.status !== "pre_match") return null;
    return generatePreMatchReport(match, playersById, userSide);
  }, [match, playersById, userSide]);

  const fullTimeSummary = useMemo(() => {
    if (!match || match.status !== "finished") return null;
    return finalizeLiveMatch(match);
  }, [match]);

  const lastGoalEvent = useMemo(() => {
    if (!match) return null;
    for (let i = match.events.length - 1; i >= 0; i--) {
      const ev = match.events[i];
      if ((ev.type === "goal" || ev.type === "own_goal") && ev.sequence && ev.sequence.length > 0) {
        return ev;
      }
    }
    return null;
  }, [match]);

  const homeAccent = match?.home.colors?.primary;
  const awayAccent = match?.away.colors?.primary;

  // Trigger a highlight animation + broadcast overlay banner
  const startHighlight = useCallback(
    (ev: MatchEvent, replay = false) => {
      setIsReplayingGoal(replay);
      setActiveHighlight(ev);
      setHighlightStepIndex(0);
      setHighlightProgress(0);

      if (ev.type === "goal" || ev.type === "own_goal") {
        playMatchSound("goal", soundEnabled);
        setOverlayBanner({
          kind: "goal",
          title: ev.type === "own_goal" ? "OWN GOAL!" : "GOAL!",
          subtitle: ev.text,
          accent: ev.side === "home" ? homeAccent : awayAccent,
        });
      } else if (ev.type === "red_card" || ev.type === "yellow_card") {
        playMatchSound("card", soundEnabled);
        setOverlayBanner({
          kind: "card",
          title: ev.type === "red_card" ? "RED CARD" : "YELLOW CARD",
          subtitle: ev.text,
        });
      } else if (ev.type === "var_review") {
        setOverlayBanner({ kind: "var", title: "VAR CHECK", subtitle: ev.text });
      } else if (ev.type === "injury") {
        setOverlayBanner({ kind: "injury", title: "PLAYER INJURY", subtitle: ev.text });
      } else if (ev.type === "woodwork") {
        playMatchSound("woodwork", soundEnabled);
      } else if (ev.type === "substitution") {
        setOverlayBanner({ kind: "sub", title: "SUBSTITUTION", subtitle: ev.text });
      }
    },
    [awayAccent, homeAccent, soundEnabled],
  );

  const stepAndProcess = useCallback(
    (minutes: number) => {
      const before = useGameStore.getState().career?.liveMatch;
      if (!before || before.status === "finished") return;
      const prevCount = before.events.length;
      const prevMom = before.momentum;

      stepMatch(minutes);

      const after = useGameStore.getState().career?.liveMatch;
      if (!after) return;

      const newEvents = after.events.slice(prevCount);
      lastProcessedEventCountRef.current = after.events.length;
      prevMomentumRef.current = after.momentum;

      let shouldPause = after.status === "finished" || after.status === "halftime";
      let bestHighlight: MatchEvent | null = null;

      for (const ev of newEvents) {
        if (ev.type === "kickoff") playMatchSound("whistle", soundEnabled);
        if (ev.type === "halftime") {
          playMatchSound("whistle", soundEnabled);
          if (autoPause.halftime) shouldPause = true;
        }
        if (ev.type === "fulltime") {
          playMatchSound("fulltime_whistle", soundEnabled);
          shouldPause = true;
        }
        if (ev.type === "goal" || ev.type === "own_goal") {
          if (autoPause.goals) shouldPause = true;
          bestHighlight = ev;
        }
        if (ev.type === "red_card") {
          if (autoPause.redCards) shouldPause = true;
          if (!bestHighlight) bestHighlight = ev;
        }
        if (ev.type === "injury") {
          if (autoPause.injuries && ev.side === userSide) shouldPause = true;
          if (!bestHighlight) bestHighlight = ev;
        }
        if (ev.type === "var_review" || ev.type === "woodwork" || ev.type === "penalty") {
          if (!bestHighlight) bestHighlight = ev;
        }
        if (
          !bestHighlight &&
          highlightLevel === "extended" &&
          ev.sequence &&
          ev.sequence.length > 0 &&
          (ev.highlightLevel === "key" || ev.highlightLevel === "extended")
        ) {
          bestHighlight = ev;
        }
      }

      if (autoPause.momentumSwings && Math.abs(after.momentum - prevMom) >= 22) {
        shouldPause = true;
      }

      if (shouldPause) {
        setIsPlaying(false);
      }

      if (bestHighlight && highlightLevel !== "commentary" && bestHighlight.sequence && bestHighlight.sequence.length > 0) {
        startHighlight(bestHighlight, false);
      } else if (bestHighlight) {
        if (bestHighlight.type === "goal" || bestHighlight.type === "own_goal") {
          playMatchSound("goal", soundEnabled);
          setOverlayBanner({ kind: "goal", title: "GOAL!", subtitle: bestHighlight.text });
        } else if (bestHighlight.type === "red_card") {
          playMatchSound("card", soundEnabled);
          setOverlayBanner({ kind: "card", title: "RED CARD", subtitle: bestHighlight.text });
        } else if (bestHighlight.type === "injury") {
          setOverlayBanner({ kind: "injury", title: "INJURY", subtitle: bestHighlight.text });
        }
      }
    },
    [autoPause, highlightLevel, soundEnabled, startHighlight, stepMatch, userSide],
  );

  // Clear transient banner after 3.2s
  useEffect(() => {
    if (!overlayBanner) return;
    const t = setTimeout(() => setOverlayBanner(null), 3200);
    return () => clearTimeout(t);
  }, [overlayBanner]);

  // Highlight step animation loop (requestAnimationFrame)
  useEffect(() => {
    if (!activeHighlight?.sequence || activeHighlight.sequence.length === 0) return;
    const seq = activeHighlight.sequence;
    const step = seq[Math.min(seq.length - 1, highlightStepIndex)];
    const duration = Math.max(180, step.durationMs / (isReplayingGoal ? 1 : speed === 4 ? 2 : speed === 2 ? 1.35 : 1));

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const p = Math.min(1, (now - startTs) / duration);
      setHighlightProgress(p);
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else if (highlightStepIndex + 1 < seq.length) {
        setHighlightStepIndex((idx) => idx + 1);
        setHighlightProgress(0);
      } else {
        setActiveHighlight(null);
        setIsReplayingGoal(false);
        setHighlightStepIndex(0);
        setHighlightProgress(0);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeHighlight, highlightStepIndex, isReplayingGoal, speed]);

  // Match clock fast-tick timer (between highlights)
  const canAutoTick =
    isPlaying &&
    !activeHighlight &&
    (match?.status === "first_half" || match?.status === "second_half");

  useEffect(() => {
    if (!canAutoTick) return;
    const intervalMs = speed === 4 ? 140 : speed === 2 ? 320 : 620;
    const timer = setTimeout(() => {
      stepAndProcess(1);
    }, intervalMs);

    return () => clearTimeout(timer);
  }, [canAutoTick, speed, stepAndProcess, match?.minute, match?.addedMinute]);

  if (!career || !match) return null;

  const homeColor = match.home.colors?.primary ?? "#00E5A0";
  const awayColor = match.away.colors?.primary ?? "#38BDF8";
  const isPreMatch = match.status === "pre_match";
  const isHalfTime = match.status === "halftime";
  const isFinished = match.status === "finished";

  const clockLabel = formatClock(match.minute, match.addedMinute, match.status);
  const latestEvent = match.events[match.events.length - 1];

  const handleKickOff = () => {
    playMatchSound("whistle", soundEnabled);
    setIsPlaying(true);
    stepAndProcess(1);
  };

  const handleStartSecondHalf = () => {
    playMatchSound("whistle", soundEnabled);
    setIsPlaying(true);
    stepAndProcess(1);
  };

  const handleReplayGoal = () => {
    if (!lastGoalEvent) return;
    setIsPlaying(false);
    startHighlight(lastGoalEvent, true);
  };

  const handleSkipHighlight = () => {
    setActiveHighlight(null);
    setIsReplayingGoal(false);
    setHighlightStepIndex(0);
    setHighlightProgress(0);
  };

  // =========================================================================
  // VIEW 1: PRE-MATCH BRIEFING, LINEUPS & TEAM TALK
  // =========================================================================
  if (isPreMatch && preMatchReport) {
    return (
      <div className="space-y-4">
        {/* Broadcast Matchday Header with Weather-Reactive Stadium */}
        <section className="border border-[var(--border)] bg-[var(--surface)]">
          <StadiumBackdrop
            stadiumName={match.environment.stadiumName}
            capacity={match.environment.capacity}
            primary={homeColor}
            weather={match.environment.weather}
          />
          <div className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3 text-[11px] font-mono uppercase tracking-wider text-[var(--muted)]">
              <span>
                {match.environment.stadiumName} · {match.environment.attendance.toLocaleString()} /{" "}
                {match.environment.capacity.toLocaleString()}
              </span>
              <span>
                {match.environment.weather} {match.environment.temperatureC}°C · Ref: {match.environment.refereeName} (
                {match.environment.refereeStrictness >= 1.12
                  ? "Strict"
                  : match.environment.refereeStrictness <= 0.9
                    ? "Lenient"
                    : "Balanced"}
                )
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 items-center gap-2 text-center">
              <div className="flex flex-col items-center">
                <ClubCrest
                  clubId={match.home.clubId}
                  shortName={match.home.shortName ?? match.home.clubName.slice(0, 3)}
                  primary={homeColor}
                  secondary={match.home.colors?.secondary ?? "#FFFFFF"}
                  reputation={match.home.reputation}
                  size={44}
                />
                <p className="mt-1.5 text-sm font-extrabold tracking-tight sm:text-lg">{match.home.clubName}</p>
                <p className="font-mono text-xs text-[var(--muted)]">
                  {match.home.tactics.formation} {userSide === "home" ? "· YOU" : ""}
                </p>
              </div>
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-widest text-[var(--accent)]">
                  PRE-MATCH
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold sm:text-4xl">VS</p>
              </div>
              <div className="flex flex-col items-center">
                <ClubCrest
                  clubId={match.away.clubId}
                  shortName={match.away.shortName ?? match.away.clubName.slice(0, 3)}
                  primary={awayColor}
                  secondary={match.away.colors?.secondary ?? "#FFFFFF"}
                  reputation={match.away.reputation}
                  size={44}
                />
                <p className="mt-1.5 text-sm font-extrabold tracking-tight sm:text-lg">{match.away.clubName}</p>
                <p className="font-mono text-xs text-[var(--muted)]">
                  {match.away.tactics.formation} {userSide === "away" ? "· YOU" : ""}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={handleKickOff}
                className="min-h-[46px] bg-[var(--accent)] px-7 py-2.5 text-sm font-extrabold uppercase tracking-wider text-[#081012] transition hover:brightness-110"
              >
                Kick Off Match
              </button>
              <button
                type="button"
                onClick={() => simMatchToEnd()}
                className="min-h-[46px] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-xs font-bold uppercase tracking-wider hover:border-[var(--accent)]"
              >
                Quick Sim to FT
              </button>
            </div>
          </div>
        </section>

        <div className="grid min-w-0 gap-4 lg:grid-cols-12">
          {/* 2D Lineups Pitch */}
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <Pitch2D
              session={match}
              playersById={playersById}
              activeHighlight={null}
              highlightStepIndex={0}
              highlightProgress={0}
              mode="lineup"
            />
          </div>

          {/* Opposition Report & Pre-Match Team Talk */}
          <div className="min-w-0 space-y-4 lg:col-span-5">
            <section className="border border-[var(--border)] bg-[var(--surface)] p-4">
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">
                Opposition Scouting Report
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--foreground)]">
                {preMatchReport.tacticalSummary}
              </p>

              <div className="mt-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                  Key Threats
                </p>
                <ul className="mt-1.5 divide-y divide-[var(--border)] border border-[var(--border)]">
                  {preMatchReport.keyThreats.map((threat) => (
                    <li key={threat.playerId} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-bold">
                          <span className="mr-1.5 font-mono text-[10px] text-[var(--accent)]">
                            {threat.position}
                          </span>
                          {threat.name}
                        </p>
                        <p className="text-[11px] text-[var(--muted)]">{threat.keyTrait}</p>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-extrabold">{threat.ovr}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-3 border-l-2 border-[var(--accent)] bg-[var(--surface-2)] px-3 py-2 text-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  Assistant Recommendation
                </p>
                <p className="mt-0.5 text-[var(--foreground)]">{preMatchReport.assistantRecommendation}</p>
                {preMatchReport.recommendedPatch && (
                  <button
                    type="button"
                    onClick={() => applyLiveTactics(preMatchReport.recommendedPatch!)}
                    className="mt-2 min-h-[38px] border border-[var(--accent)] px-3 py-1 text-[11px] font-bold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[#081012]"
                  >
                    Apply Pre-Match Tweak
                  </button>
                )}
              </div>
            </section>

            {/* Pre-Match Dressing Room Team Talk */}
            <section className="border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">
                  Dressing Room Team Talk
                </p>
                {match.preMatchTalkDone && (
                  <span className="font-mono text-[10px] font-bold text-[var(--accent)]">DELIVERED</span>
                )}
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {(["calm", "motivate", "demand", "no_pressure"] as TeamTalkTone[]).map((tone) => {
                  const def = TEAM_TALK_DEFINITIONS[tone];
                  return (
                    <button
                      key={tone}
                      type="button"
                      disabled={match.preMatchTalkDone}
                      onClick={() => sendLiveTeamTalk(tone, "pre_match")}
                      className="min-h-[48px] border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-left transition hover:border-[var(--accent)] disabled:opacity-50"
                    >
                      <p className="text-xs font-bold">{def.label}</p>
                      <p className="mt-0.5 text-[10px] leading-snug text-[var(--muted)]">{def.description}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: FULL-TIME REPORT (SHOT MAP, RATINGS, POTM, PRESS CONFERENCE)
  // =========================================================================
  if (isFinished && fullTimeSummary) {
    const potm = fullTimeSummary.potmPlayerId ? playersById.get(fullTimeSummary.potmPlayerId) : undefined;
    const potmPerf = fullTimeSummary.potmPlayerId
      ? fullTimeSummary.playerPerformances[fullTimeSummary.potmPlayerId]
      : undefined;

    const ratingsTeamId = ratingsTab === "home" ? match.home.clubId : match.away.clubId;
    const teamRatings = Object.values(fullTimeSummary.playerPerformances)
      .filter((p) => p.clubId === ratingsTeamId)
      .sort((a, b) => b.rating - a.rating);

    return (
      <div className="space-y-4">
        {/* Full-Time Scorebug */}
        <section className="border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5 text-[11px] font-mono uppercase tracking-wider text-[var(--muted)]">
            <span>FULL-TIME REPORT · {match.environment.stadiumName}</span>
            <span>{match.environment.attendance.toLocaleString()} ATT</span>
          </div>

          <div className="mt-4 grid grid-cols-3 items-center gap-2 text-center">
            <div>
              <span className="mx-auto mb-1.5 block h-1.5 w-16" style={{ backgroundColor: homeColor }} />
              <p className="text-base font-extrabold sm:text-xl">{match.home.clubName}</p>
              <p className="font-mono text-xs text-[var(--muted)]">xG {match.home.stats.xg.toFixed(2)}</p>
            </div>
            <div className="font-mono text-4xl font-black tracking-tight sm:text-5xl">
              {match.homeGoals} – {match.awayGoals}
            </div>
            <div>
              <span className="mx-auto mb-1.5 block h-1.5 w-16" style={{ backgroundColor: awayColor }} />
              <p className="text-base font-extrabold sm:text-xl">{match.away.clubName}</p>
              <p className="font-mono text-xs text-[var(--muted)]">xG {match.away.stats.xg.toFixed(2)}</p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {potm && potmPerf && (
              <div className="border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-3.5 py-2 text-xs">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                  Player of the Match:{" "}
                </span>
                <strong>{potm.displayName ?? `${potm.firstName} ${potm.lastName}`}</strong>{" "}
                <span className="font-mono font-bold text-[var(--accent)]">{potmPerf.rating.toFixed(1)}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => finishLiveMatch()}
              className="min-h-[46px] bg-[var(--accent)] px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#081012] hover:brightness-110"
            >
              Continue to Manager Hub →
            </button>
          </div>
        </section>

        {/* Shot Map + Momentum + Match Stats */}
        <div className="grid min-w-0 gap-4 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <ShotMap
              shots={match.shots}
              homeName={match.home.shortName ?? match.home.clubName}
              awayName={match.away.shortName ?? match.away.clubName}
              homeColor={homeColor}
              awayColor={awayColor}
              homeXg={match.home.stats.xg}
              awayXg={match.away.stats.xg}
            />
            <MomentumGraph
              history={match.momentumHistory}
              events={match.events}
              homeColor={homeColor}
              awayColor={awayColor}
              homeShort={match.home.shortName ?? "HOM"}
              awayShort={match.away.shortName ?? "AWY"}
            />
          </div>

          {/* Match Stats + Press Conference */}
          <div className="min-w-0 space-y-4 lg:col-span-5">
            <section className="border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--muted)]">
                Match Telemetry
              </h3>
              <div className="mt-3 space-y-2 text-xs">
                {[
                  { label: "Possession", h: match.home.stats.possessionPct, a: match.away.stats.possessionPct, fmt: (v: number) => `${v}%` },
                  { label: "Expected Goals", h: match.home.stats.xg, a: match.away.stats.xg, fmt: (v: number) => v.toFixed(2) },
                  { label: "Total Shots", h: match.home.stats.shots, a: match.away.stats.shots },
                  { label: "On Target", h: match.home.stats.shotsOnTarget, a: match.away.stats.shotsOnTarget },
                  { label: "Corners", h: match.home.stats.corners, a: match.away.stats.corners },
                  { label: "Fouls", h: match.home.stats.fouls, a: match.away.stats.fouls },
                  { label: "Yellow / Red", h: match.home.stats.yellowCards, a: match.away.stats.yellowCards, fmt: (v: number, isH: boolean) => `${v}/${isH ? match.home.stats.redCards : match.away.stats.redCards}` },
                ].map((row) => {
                  const total = Math.max(0.01, row.h + row.a);
                  const hPct = Math.round((row.h / total) * 100);
                  return (
                    <div key={row.label}>
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="font-bold">{row.fmt ? row.fmt(row.h, true) : row.h}</span>
                        <span className="font-sans text-[var(--muted)]">{row.label}</span>
                        <span className="font-bold">{row.fmt ? row.fmt(row.a, false) : row.a}</span>
                      </div>
                      <div className="mt-1 flex h-1.5 w-full overflow-hidden bg-[var(--surface-2)]">
                        <div style={{ width: `${hPct}%`, backgroundColor: homeColor }} />
                        <div style={{ width: `${100 - hPct}%`, backgroundColor: awayColor }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Post-Match Press Conference */}
            {match.pressQuestions.length > 0 && (
              <section className="border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">
                    Post-Match Press Conference
                  </h3>
                  <span className="font-mono text-[10px] text-[var(--muted)]">
                    Morale {match.pressMoraleDelta >= 0 ? `+${match.pressMoraleDelta}` : match.pressMoraleDelta} · Board{" "}
                    {match.pressBoardDelta >= 0 ? `+${match.pressBoardDelta}` : match.pressBoardDelta}
                  </span>
                </div>
                <div className="mt-3 space-y-3">
                  {match.pressQuestions.map((q) => (
                    <div key={q.id} className="border border-[var(--border)] bg-[var(--surface-2)] p-3 text-xs">
                      <p className="font-mono text-[10px] font-bold uppercase text-[var(--muted)]">{q.topic}</p>
                      <p className="mt-0.5 font-semibold leading-snug">{q.question}</p>
                      <div className="mt-2 space-y-1.5">
                        {q.options.map((opt) => {
                          const picked = q.selectedTone === opt.tone;
                          return (
                            <button
                              key={opt.tone}
                              type="button"
                              onClick={() => answerLivePress(q.id, opt.tone)}
                              className={`flex min-h-[40px] w-full items-center justify-between gap-2 border px-2.5 py-1.5 text-left text-[11px] transition ${
                                picked
                                  ? "border-[var(--accent)] bg-[var(--accent)]/15 font-bold"
                                  : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]"
                              }`}
                            >
                              <span>{opt.label}</span>
                              <span className="shrink-0 font-mono text-[10px] text-[var(--muted)]">
                                M{opt.moraleDelta >= 0 ? `+${opt.moraleDelta}` : opt.moraleDelta} B
                                {opt.boardDelta >= 0 ? `+${opt.boardDelta}` : opt.boardDelta}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Full-Time Player Ratings */}
        <section className="border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--muted)]">
              Action-Based Player Ratings
            </h3>
            <div className="flex border border-[var(--border)]">
              {(["home", "away"] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setRatingsTab(side)}
                  className={`min-h-[38px] px-3 text-xs font-bold ${
                    ratingsTab === side
                      ? "bg-[var(--accent)] text-[#081012]"
                      : "bg-[var(--surface-2)] text-[var(--muted)]"
                  }`}
                >
                  {side === "home" ? match.home.clubName : match.away.clubName}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 divide-y divide-[var(--border)] border border-[var(--border)]">
            {teamRatings.map((perf) => {
              const p = playersById.get(perf.playerId);
              const isPotm = perf.playerId === fullTimeSummary.potmPlayerId;
              return (
                <div
                  key={perf.playerId}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">
                      <span className="mr-1.5 font-mono text-[10px] text-[var(--muted)]">
                        {p?.positions.primary ?? "—"}
                      </span>
                      {p ? `${p.firstName} ${p.lastName}` : perf.playerId}
                      {isPotm && (
                        <span className="ml-1.5 bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-[#081012]">
                          POTM
                        </span>
                      )}
                      {perf.injured && (
                        <span className="ml-1.5 bg-rose-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-rose-400">
                          INJ {perf.injuryDays}d
                        </span>
                      )}
                    </p>
                    <p className="font-mono text-[10px] text-[var(--muted)]">
                      {perf.minutesPlayed}&apos; · G:{perf.goals} A:{perf.assists} KP:{perf.keyPasses ?? 0} Tkl:
                      {perf.tacklesWon ?? 0} Sav:{perf.saves ?? 0} · Fit {perf.fitnessEnd}%
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-1 font-mono text-xs font-extrabold ${
                      perf.rating >= 7.8
                        ? "bg-[var(--accent)]/20 text-[var(--accent)]"
                        : perf.rating >= 6.8
                          ? "bg-[var(--surface-2)] text-[var(--foreground)]"
                          : "bg-rose-500/15 text-rose-400"
                    }`}
                  >
                    {perf.rating.toFixed(1)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: LIVE MATCH & HALF-TIME BROADCAST ROOM
  // =========================================================================
  const filteredCommentary =
    commentaryFilter === "highlights"
      ? match.events.filter(
          (e) =>
            e.highlightLevel === "key" ||
            e.type === "goal" ||
            e.type === "own_goal" ||
            e.type === "red_card" ||
            e.type === "yellow_card" ||
            e.type === "injury" ||
            e.type === "substitution" ||
            e.type === "var_review" ||
            e.type === "halftime" ||
            e.type === "kickoff",
        )
      : match.events;

  return (
    <div className="min-w-0 space-y-3">
      {/* Broadcast Scorebug */}
      <section className="min-w-0 border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
            {/* Home */}
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
              <span className="truncate text-xs font-extrabold sm:text-sm">{match.home.clubName}</span>
              <span className="h-5 w-1.5 shrink-0" style={{ backgroundColor: homeColor }} />
            </div>

            {/* Score & Clock */}
            <div className="flex shrink-0 items-center gap-2 border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 font-mono">
              <span className="text-lg font-black tabular-nums sm:text-xl">
                {match.homeGoals}–{match.awayGoals}
              </span>
              <span className="border-l border-[var(--border)] pl-2 text-xs font-extrabold text-[var(--accent)] tabular-nums">
                {clockLabel}
              </span>
            </div>

            {/* Away */}
            <div className="flex min-w-0 flex-1 items-center gap-2 text-left">
              <span className="h-5 w-1.5 shrink-0" style={{ backgroundColor: awayColor }} />
              <span className="truncate text-xs font-extrabold sm:text-sm">{match.away.clubName}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundEnabled ? "Mute match audio" : "Enable match audio"}
            className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 font-mono text-[10px] font-bold uppercase tracking-wider hover:border-[var(--accent)]"
          >
            SFX: {soundEnabled ? "ON" : "OFF"}
          </button>
        </div>
      </section>

      {/* Main Split: Left = Sticky 2D Pitch + Controls + Momentum + Commentary | Right = Touchline Panel */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-12">
        {/* Sticky Pitch & Broadcast Deck */}
        <div className="min-w-0 space-y-3 lg:col-span-7">
          {/* Sticky wrapper on phones so pitch stays visible while managing touchline panel below! */}
          <div className="sticky top-[57px] z-20 min-w-0 max-w-full space-y-2 bg-[var(--background)] pb-1 lg:static lg:bg-transparent lg:pb-0">
            <Pitch2D
              session={match}
              playersById={playersById}
              activeHighlight={activeHighlight}
              highlightStepIndex={highlightStepIndex}
              highlightProgress={highlightProgress}
              overlayBanner={overlayBanner}
              compact
            />

            {/* Short Live Commentary Ticker */}
            <div className="flex min-w-0 items-center justify-between gap-2 border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
              <p className="min-w-0 flex-1 truncate font-medium">
                {latestEvent ? (
                  <>
                    <span className="mr-1.5 font-mono font-bold text-[var(--accent)]">
                      {latestEvent.addedMinute
                        ? `${latestEvent.minute}+${latestEvent.addedMinute}'`
                        : `${latestEvent.minute}'`}
                    </span>
                    {latestEvent.text}
                  </>
                ) : (
                  "Waiting for kick-off..."
                )}
              </p>
              {activeHighlight && (
                <button
                  type="button"
                  onClick={handleSkipHighlight}
                  className="min-h-[36px] shrink-0 border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-[10px] font-bold uppercase hover:border-[var(--accent)]"
                >
                  Skip
                </button>
              )}
            </div>

            {/* Playback & Highlight Controls */}
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-1.5 border border-[var(--border)] bg-[var(--surface)] p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {isHalfTime ? (
                  <button
                    type="button"
                    onClick={handleStartSecondHalf}
                    className="min-h-[44px] bg-[var(--accent)] px-4 text-xs font-extrabold uppercase tracking-wider text-[#081012]"
                  >
                    Start 2nd Half
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    className="min-h-[44px] min-w-[78px] bg-[var(--accent)] px-3.5 text-xs font-extrabold uppercase tracking-wider text-[#081012]"
                  >
                    {isPlaying ? "Pause" : "Play"}
                  </button>
                )}

                {/* Speed 1x / 2x / 4x */}
                <div className="flex border border-[var(--border)]">
                  {([1, 2, 4] as PlaybackSpeed[]).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      className={`min-h-[44px] px-2.5 font-mono text-xs font-bold ${
                        speed === sp
                          ? "bg-[var(--foreground)] text-[var(--background)]"
                          : "bg-[var(--surface-2)] text-[var(--muted)]"
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>

                {/* Highlight level */}
                <select
                  aria-label="Highlight detail level"
                  value={highlightLevel}
                  onChange={(e) => setHighlightLevel(e.target.value as HighlightLevel)}
                  className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-2 text-xs font-semibold"
                >
                  <option value="key">Key Moments</option>
                  <option value="extended">Extended</option>
                  <option value="commentary">Commentary Only</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {lastGoalEvent && (
                  <button
                    type="button"
                    onClick={handleReplayGoal}
                    className="min-h-[44px] border border-[var(--accent)]/60 bg-[var(--surface-2)] px-2.5 text-[11px] font-bold text-[var(--accent)]"
                  >
                    Replay Goal
                  </button>
                )}
                {!isHalfTime && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      stepAndProcess(1);
                    }}
                    className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 font-mono text-[11px] font-bold"
                  >
                    +1m
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAutoPauseMenu((v) => !v)}
                  className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[11px] font-semibold"
                >
                  Auto-Pause
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    simMatchToEnd();
                  }}
                  className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--foreground)]"
                >
                  Skip FT
                </button>
              </div>
            </div>

            {/* Auto-Pause Toggles Drawer */}
            {showAutoPauseMenu && (
              <div className="flex flex-wrap items-center gap-3 border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-xs">
                <span className="font-mono text-[10px] font-bold uppercase text-[var(--muted)]">
                  Auto-Pause On:
                </span>
                {(
                  [
                    ["goals", "Goals"],
                    ["redCards", "Red Cards"],
                    ["injuries", "Injuries"],
                    ["halftime", "Half-Time"],
                    ["momentumSwings", "Momentum Swings"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex min-h-[36px] cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={autoPause[key]}
                      onChange={(e) => setAutoPause((prev) => ({ ...prev, [key]: e.target.checked }))}
                      className="accent-[var(--accent)]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Half-Time Dressing Room Talk Banner */}
          {isHalfTime && (
            <section className="border border-[var(--accent)]/50 bg-[var(--surface)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">
                    Half-Time Interval · Substitutions Now Free (0 Windows Used)
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">
                    Deliver a half-time team talk and make any tactical or personnel changes before starting the second half.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartSecondHalf}
                  className="min-h-[44px] bg-[var(--accent)] px-4 text-xs font-extrabold uppercase tracking-wider text-[#081012]"
                >
                  Start 2nd Half →
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(["praise", "calm", "motivate", "demand"] as TeamTalkTone[]).map((tone) => {
                  const def = TEAM_TALK_DEFINITIONS[tone];
                  return (
                    <button
                      key={tone}
                      type="button"
                      disabled={match.halfTimeTalkDone}
                      onClick={() => sendLiveTeamTalk(tone, "halftime")}
                      className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] p-2 text-left text-xs hover:border-[var(--accent)] disabled:opacity-50"
                    >
                      <p className="font-bold">{def.label}</p>
                      <p className="mt-0.5 line-clamp-2 text-[10px] text-[var(--muted)]">{def.description}</p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Momentum Graph */}
          <MomentumGraph
            history={match.momentumHistory}
            events={match.events}
            homeColor={homeColor}
            awayColor={awayColor}
            homeShort={match.home.shortName ?? "HOM"}
            awayShort={match.away.shortName ?? "AWY"}
          />

          {/* Compact Live Telemetry Strip */}
          <div className="grid grid-cols-2 gap-px border border-[var(--border)] bg-[var(--border)] text-center font-mono text-xs sm:grid-cols-4">
            {[
              { label: "POSS", h: `${match.home.stats.possessionPct}%`, a: `${match.away.stats.possessionPct}%` },
              { label: "SHOTS", h: `${match.home.stats.shots} (${match.home.stats.shotsOnTarget})`, a: `${match.away.stats.shots} (${match.away.stats.shotsOnTarget})` },
              { label: "xG", h: match.home.stats.xg.toFixed(2), a: match.away.stats.xg.toFixed(2) },
              { label: "COR / FLS", h: `${match.home.stats.corners}/${match.home.stats.fouls}`, a: `${match.away.stats.corners}/${match.away.stats.fouls}` },
            ].map((item) => (
              <div key={item.label} className="bg-[var(--surface)] px-2 py-2">
                <p className="text-[10px] text-[var(--muted)]">{item.label}</p>
                <p className="mt-0.5 font-bold tabular-nums">
                  {item.h} <span className="text-[var(--muted)]">·</span> {item.a}
                </p>
              </div>
            ))}
          </div>

          {/* Live Commentary Feed */}
          <section className="min-w-0 border border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--muted)]">
                Match Feed ({filteredCommentary.length})
              </span>
              <div className="flex gap-1">
                {(["highlights", "all"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setCommentaryFilter(f)}
                    className={`min-h-[36px] px-2.5 text-[10px] font-bold uppercase ${
                      commentaryFilter === f
                        ? "bg-[var(--accent)] text-[#081012]"
                        : "bg-[var(--surface-2)] text-[var(--muted)]"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <ul className="mt-2 max-h-56 divide-y divide-[var(--border)] overflow-y-auto pr-1 text-xs">
              {[...filteredCommentary].reverse().map((ev, idx) => (
                <li
                  key={ev.id ?? `${ev.minute}-${idx}`}
                  className={`flex items-start gap-2.5 py-2 ${
                    ev.type === "goal" || ev.type === "own_goal"
                      ? "bg-[var(--accent)]/10 px-2 font-semibold"
                      : ev.type === "red_card" || ev.type === "injury"
                        ? "bg-rose-500/10 px-2"
                        : ""
                  }`}
                >
                  <span className="w-10 shrink-0 font-mono text-[11px] font-bold text-[var(--muted)] tabular-nums">
                    {ev.addedMinute ? `${ev.minute}+${ev.addedMinute}'` : `${ev.minute}'`}
                  </span>
                  <span className="min-w-0 flex-1 leading-relaxed">{ev.text}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right Column: Touchline Management Panel */}
        <div className="min-w-0 lg:col-span-5">
          <TouchlinePanel
            session={match}
            userSide={userSide}
            playersById={playersById}
            onApplyTactics={applyLiveTactics}
            onMakeSub={makeLiveSubstitution}
            onSendShout={sendLiveShout}
            onDismissNote={dismissAssistantNote}
          />
        </div>
      </div>
    </div>
  );
}
