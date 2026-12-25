"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  TEAM_TALK_DEFINITIONS,
  computeLiveStandingsAtMinute,
  getGoalFlashesAtMinute,
  type HighlightLevel,
  type LiveMatchSession,
  type MatchEvent,
  type MatchSide,
  type TeamTalkTone,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import {
  playMatchSound,
  startCrowdAmbience,
  stopCrowdAmbience,
  updateCrowdIntensity,
} from "@/ui/sound";
import { ClubCrest } from "./assets/ProceduralAssets";
import { ChoiceCard } from "./Guide";
import { EventBanner } from "./match/EventBanner";
import { FullTimeView } from "./match/FullTimeView";
import { LineupReveal } from "./match/LineupReveal";
import { MomentumGraph } from "./match/MomentumGraph";
import { Pitch2D } from "./match/Pitch2D";
import { PreMatchView } from "./match/PreMatchView";
import { ShootoutBoard } from "./match/ShootoutBoard";
import { TouchlinePanel } from "./match/TouchlinePanel";
import { AveragePositionsMap } from "./ui/AnalyticsCharts";
import { Choice, Panel, SegmentedTabs } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { Sheet } from "./ui/Sheet";

const SPEEDS = [1, 2, 4] as const;
const TICK_MS = { 1: 620, 2: 320, 4: 140 } as const;
const HIGHLIGHT_RATE = { 1: 1, 2: 1.3, 4: 2 } as const;

const BANNER_MS: Partial<Record<MatchEvent["type"], number>> = {
  goal: 2800,
  own_goal: 2800,
  red_card: 2600,
  injury: 2600,
  yellow_card: 1500,
  var_review: 1800,
  substitution: 1500,
};

const FEED_HIGHLIGHTS = new Set<MatchEvent["type"]>([
  "goal", "own_goal", "red_card", "yellow_card", "injury", "substitution", "var_review",
  "halftime", "kickoff", "extra_time", "shootout_kick", "fulltime",
]);

const isGoal = (e: MatchEvent) => e.type === "goal" || e.type === "own_goal";

/** Loudest first: when several things happen in one minute, this one gets the pitch. */
const DRAMA: ReadonlyArray<MatchEvent["type"]> = [
  "goal", "own_goal", "shootout_kick", "red_card", "penalty", "injury", "woodwork", "var_review",
];

function clockLabel(m: LiveMatchSession): string {
  switch (m.status) {
    case "halftime":
      return "Half-time";
    case "extra_time_break":
      return "90 min, level";
    case "penalties":
      return "Penalties";
    case "finished":
      return "Full time";
    default:
      return m.addedMinute > 0 ? `${m.minute}+${m.addedMinute}'` : `${m.minute}'`;
  }
}

function eventMinute(e: MatchEvent): string {
  if (e.type === "shootout_kick") return "Pens";
  return e.addedMinute ? `${e.minute}+${e.addedMinute}'` : `${e.minute}'`;
}

/** A sentence for the break: who has been better, and where the match stands. */
function breakSummary(m: LiveMatchSession, userSide: MatchSide): string {
  const mine = m[userSide];
  const theirs = m[userSide === "home" ? "away" : "home"];
  const xg = mine.stats.xg - theirs.stats.xg;
  const shots = `${mine.stats.shots} shots to ${theirs.stats.shots}`;
  const tired = mine.onPitchIds.filter((id) => (mine.fitnessByPlayerId[id] ?? 100) < 68).length;
  const flow =
    xg > 0.35
      ? `You have made the better chances (${shots}).`
      : xg < -0.35
        ? `They have made the better chances (${shots}).`
        : `Not much between the teams so far (${shots}).`;
  return tired > 0 ? `${flow} ${tired} of your players ${tired === 1 ? "is" : "are"} tiring.` : flow;
}

export function LiveMatchScreen() {
  const career = useGameStore((s) => s.career);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const stepMatch = useGameStore((s) => s.stepMatch);
  const simMatchToEnd = useGameStore((s) => s.simMatchToEnd);
  const applyLiveTactics = useGameStore((s) => s.applyLiveTactics);
  const sendLiveTeamTalk = useGameStore((s) => s.sendLiveTeamTalk);
  const sendLiveShout = useGameStore((s) => s.sendLiveShout);
  const dismissAssistantNote = useGameStore((s) => s.dismissAssistantNote);
  const makeLiveSubstitution = useGameStore((s) => s.makeLiveSubstitution);
  const seenLineupRevealIds = useGameStore((s) => s.seenLineupRevealIds);
  const markLineupRevealSeen = useGameStore((s) => s.markLineupRevealSeen);
  const showCoachTip = useGameStore((s) => !s.tutorialDismissed && !s.tutorialSteps.coach);

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(2);
  const [detail, setDetail] = useState<HighlightLevel>("key");
  const [pauseOnGoals, setPauseOnGoals] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [below, setBelow] = useState<"feed" | "stats" | "live_table">("feed");
  const [feedAll, setFeedAll] = useState(false);
  const [slowMoReplay, setSlowMoReplay] = useState(false);
  /** The move on the pitch. While a new one plays, its result stays hidden everywhere else. */
  const [shown, setShown] = useState<{ event: MatchEvent; replay: boolean } | null>(null);
  const [banner, setBanner] = useState<MatchEvent | null>(null);

  const players = career?.database.players;
  const playersById = useMemo(() => new Map((players ?? []).map((p) => [p.id, p])), [players]);
  const match = career?.liveMatch ?? null;
  const userSide: MatchSide = match && match.away.clubId === career?.userClubId ? "away" : "home";

  // Dynamic ambient stadium crowd bed synced to match momentum & late-game tension
  useEffect(() => {
    const active =
      soundEnabled &&
      match &&
      ["first_half", "second_half", "extra_time", "penalties"].includes(match.status);
    if (active) {
      startCrowdAmbience(true);
      const lateTension = match.minute >= 80 && Math.abs(match.homeGoals - match.awayGoals) <= 1 ? 0.35 : 0;
      const intensity = Math.min(1, Math.abs(match.momentum) / 110 + lateTension + (match.status === "penalties" ? 0.5 : 0));
      updateCrowdIntensity(intensity, true);
    } else {
      stopCrowdAmbience();
    }
    return () => {
      if (!active) stopCrowdAmbience();
    };
  }, [soundEnabled, match?.status, match?.momentum, match?.minute, match?.homeGoals, match?.awayGoals, match]);

  useEffect(() => () => stopCrowdAmbience(), []);

  const announce = useCallback(
    (event: MatchEvent) => {
      if (isGoal(event)) playMatchSound("goal", soundEnabled);
      else if (event.type === "red_card" || event.type === "yellow_card") playMatchSound("card", soundEnabled);
      else if (event.type === "woodwork") playMatchSound("woodwork", soundEnabled);
      else if (event.type === "save" || event.type === "chance") playMatchSound("near_miss", soundEnabled);
      else if (event.type === "shootout_kick" && event.shotOutcome === "goal") playMatchSound("goal", soundEnabled);
      if (BANNER_MS[event.type]) setBanner(event);
    },
    [soundEnabled],
  );

  const tick = useCallback(() => {
    const before = useGameStore.getState().career?.liveMatch;
    if (!before || before.status === "finished") return;
    stepMatch(1);
    const after = useGameStore.getState().career?.liveMatch;
    if (!after) return;

    const fresh = after.events.slice(before.events.length);
    if (fresh.some((e) => e.type === "kickoff" || e.type === "halftime" || e.type === "extra_time")) {
      playMatchSound("whistle", soundEnabled);
    }
    if (after.status === "finished") playMatchSound("fulltime_whistle", soundEnabled);

    const mine = (e: MatchEvent) => e.side === userSide;
    const mustStop =
      ["finished", "halftime", "extra_time_break", "penalties"].includes(after.status) ||
      fresh.some((e) => (e.type === "injury" || e.type === "red_card") && mine(e)) ||
      (pauseOnGoals && fresh.some(isGoal));
    if (mustStop) setIsPlaying(false);

    let star: MatchEvent | undefined;
    for (const type of DRAMA) {
      star = fresh.find((e) => e.type === type);
      if (star) break;
    }
    star ??= detail === "extended" ? fresh.find((e) => e.sequence?.length && e.highlightLevel !== "commentary") : undefined;
    star ??= fresh.find((e) => e.type === "yellow_card" || e.type === "substitution");
    if (!star) return;
    if (detail !== "commentary" && star.sequence && star.sequence.length > 0) {
      setBanner(null);
      setShown({ event: star, replay: false });
    } else {
      announce(star);
    }
  }, [announce, detail, pauseOnGoals, soundEnabled, stepMatch, userSide]);

  const endHighlight = useCallback(() => {
    setShown((cur) => {
      if (cur && !cur.replay) queueMicrotask(() => announce(cur.event));
      return null;
    });
  }, [announce]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), (BANNER_MS[banner.type] ?? 1600) / (speed === 4 ? 1.6 : 1));
    return () => clearTimeout(t);
  }, [banner, speed]);

  const running =
    isPlaying &&
    !shown &&
    !(banner && (isGoal(banner) || banner.type === "red_card")) &&
    ["first_half", "second_half", "extra_time"].includes(match?.status ?? "");
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(tick, TICK_MS[speed]);
    return () => clearTimeout(t);
  }, [running, speed, tick, match?.minute, match?.addedMinute, match?.status]);

  if (!career || !match) return null;

  const start = () => {
    setIsPlaying(true);
    tick();
  };
  const skipToEnd = () => {
    setIsPlaying(false);
    setShown(null);
    setBanner(null);
    simMatchToEnd();
  };

  if (match.status === "pre_match") {
    if (!seenLineupRevealIds[match.fixtureId]) {
      return (
        <LineupReveal
          session={match}
          userSide={userSide}
          playersById={playersById}
          onContinue={() => markLineupRevealSeen(match.fixtureId)}
        />
      );
    }
    return (
      <PreMatchView
        session={match}
        userSide={userSide}
        playersById={playersById}
        onKickOff={start}
        onSkip={skipToEnd}
      />
    );
  }
  // Let the last kick or a late winner play out before the report takes over.
  if (match.status === "finished" && !shown && !banner) {
    return <FullTimeView session={match} userSide={userSide} playersById={playersById} />;
  }

  // Nothing on screen gives away a move that is still being shown.
  const hiddenFrom = shown && !shown.replay ? match.events.findIndex((e) => e.id === shown.event.id) : -1;
  const events = hiddenFrom >= 0 ? match.events.slice(0, hiddenFrom) : match.events;
  const hiddenGoals = hiddenFrom >= 0 ? match.events.slice(hiddenFrom).filter(isGoal) : [];
  const homeGoals = match.homeGoals - hiddenGoals.filter((e) => e.side === "home").length;
  const awayGoals = match.awayGoals - hiddenGoals.filter((e) => e.side === "away").length;

  const lastGoal = [...events].reverse().find((e) => isGoal(e) && e.sequence?.length);
  const latest = events[events.length - 1];
  const feed = (feedAll ? events : events.filter((e) => FEED_HIGHLIGHTS.has(e.type) || e.highlightLevel === "key")).slice().reverse();
  const homeColor = match.home.colors?.primary ?? "#17201b";
  const awayColor = match.away.colors?.primary ?? "#38BDF8";
  const atBreak = !shown && (match.status === "halftime" || match.status === "extra_time_break");
  const inShootout = Boolean(match.shootout) || match.status === "penalties";
  const hideLastKick = Boolean(shown && !shown.replay && shown.event.type === "shootout_kick");

  const crest = (side: MatchSide) => {
    const t = match[side];
    return (
      <ClubCrest
        clubId={t.clubId}
        shortName={t.shortName ?? t.clubName.slice(0, 3)}
        primary={t.colors?.primary ?? "#17201b"}
        secondary={t.colors?.secondary ?? "#FFFFFF"}
        reputation={t.reputation}
        size={26}
      />
    );
  };

  const mainAction =
    match.status === "halftime"
      ? { label: "Start second half", run: start }
      : match.status === "extra_time_break"
        ? { label: "Start extra time", run: start }
        : match.status === "penalties"
          ? { label: (match.shootout?.kicks.length ?? 0) === 0 ? "First penalty" : "Next penalty", run: tick }
          : { label: isPlaying ? "Pause" : "Play", run: () => setIsPlaying((p) => !p) };

  return (
    <div className="min-w-0 space-y-3 lg:grid lg:grid-cols-12 lg:items-start lg:gap-4 lg:space-y-0">
      {/* Stays in view on phones while you manage underneath */}
      <div className="sticky top-16 z-20 -mx-3 min-w-0 bg-[var(--background)] px-3 pb-2 sm:mx-0 sm:px-0 lg:static lg:col-span-7">
        <div className="mb-1.5 flex min-h-[54px] items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-md">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {crest("home")}
            <span className="display truncate text-base leading-tight sm:text-lg">{match.home.clubName}</span>
          </span>
          <span className="shrink-0 rounded-xl bg-[#071021] px-3 py-1 text-center text-white" aria-live="polite">
            <span className="display block text-2xl leading-none tabular-nums text-[#FACC15] sm:text-3xl">
              {homeGoals}–{awayGoals}
            </span>
            <span className="mt-0.5 block text-[11px] font-extrabold uppercase leading-none tabular-nums text-[#94A8C7]">
              {clockLabel(match)}
            </span>
          </span>
          <span className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
            <span className="display truncate text-base leading-tight sm:text-lg">{match.away.clubName}</span>
            {crest("away")}
          </span>
        </div>

        <Pitch2D
          session={match}
          playersById={playersById}
          highlight={shown?.event ?? null}
          rate={shown?.replay ? (slowMoReplay ? 0.45 : 0.85) : HIGHLIGHT_RATE[speed]}
          onHighlightEnd={endHighlight}
        >
          {banner && (
            <EventBanner
              key={banner.id}
              event={banner}
              team={match[banner.side ?? "home"]}
              score={`${homeGoals}–${awayGoals}`}
              onDismiss={() => setBanner(null)}
            />
          )}
          {shown?.replay && (
            <button
              type="button"
              onClick={() => setSlowMoReplay((s) => !s)}
              className="absolute left-2 top-2 rounded bg-[#0B0E14]/90 px-2.5 py-1 text-xs font-semibold text-white"
            >
              Replay · {slowMoReplay ? "0.5× Slow-Mo" : "1×"}
            </button>
          )}
        </Pitch2D>

        {match.aroundTheGrounds && match.aroundTheGrounds.length > 0 && (() => {
          const flashes = getGoalFlashesAtMinute(match, match.minute);
          if (flashes.length === 0) return null;
          return (
            <div className="mt-1.5 flex items-center gap-2 rounded-lg bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold">
              <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                Elsewhere
              </span>
              <span className="truncate">{flashes.map((f) => f.headline).join("  ·  ")}</span>
            </div>
          );
        })()}

        <p className="line-clamp-2 min-h-[48px] px-1 pt-2 text-sm leading-snug">
          {latest ? (
            <>
              <strong className="mr-1.5 tabular-nums">{eventMinute(latest)}</strong>
              {latest.text}
            </>
          ) : (
            "The teams are out."
          )}
        </p>

        <div className="mt-2 flex items-stretch gap-1.5">
          <Button
            kind="primary"
            disabled={match.status === "finished" || (match.status === "penalties" && Boolean(shown))}
            onClick={mainAction.run}
            className="min-w-[104px] flex-1 sm:flex-none"
          >
            {mainAction.label}
          </Button>
          {shown ? (
            <Button onClick={endHighlight}>Skip highlight</Button>
          ) : (
            !inShootout && (
              <Choice
                label="Match speed"
                className="w-36 !bg-[var(--surface)]"
                value={String(speed)}
                onChange={(v) => setSpeed(Number(v) as typeof speed)}
                options={SPEEDS.map((sp) => ({ id: String(sp), label: `${sp}×` }))}
              />
            )
          )}
          <Button
            kind="ghost"
            onClick={() => {
              setIsPlaying(false);
              setShowOptions(true);
            }}
            className="ml-auto px-3"
          >
            Options
          </Button>
        </div>
        {showOptions && (
          <Sheet title="Match options" onClose={() => setShowOptions(false)} width="sm:max-w-sm">
            <p className="text-sm font-semibold">What to show</p>
            <Choice
              label="What to show"
              className="mt-1.5"
              value={detail}
              onChange={setDetail}
              options={[
                { id: "key", label: "Big moments" },
                { id: "extended", label: "More moves" },
                { id: "commentary", label: "Text only" },
              ]}
            />
            <label className="mt-3 flex min-h-[48px] items-center gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                checked={pauseOnGoals}
                onChange={(e) => setPauseOnGoals(e.target.checked)}
                className="h-5 w-5 accent-[var(--foreground)]"
              />
              Pause after every goal
            </label>
            <div className="mt-3 space-y-2">
              {lastGoal && !shown && (
                <Button
                  className="w-full"
                  onClick={() => {
                    setShowOptions(false);
                    setShown({ event: lastGoal, replay: true });
                  }}
                >
                  Replay the last goal
                </Button>
              )}
              <Button
                className="w-full"
                onClick={() => {
                  setShowOptions(false);
                  skipToEnd();
                }}
              >
                Skip to full time
              </Button>
            </div>
          </Sheet>
        )}
      </div>

      <div className="min-w-0 space-y-3 lg:col-span-5 lg:row-span-2">
        {inShootout && (
          <ShootoutBoard session={match} shootout={match.shootout} hideLast={hideLastKick} />
        )}
        {atBreak && (
          <Panel className="celebrate-in p-5">
            <h2 className="text-lg font-bold">
              {match.status === "halftime" ? "Half-time" : "Extra time is coming"}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
              {breakSummary(match, userSide)}{" "}
              {match.status === "halftime"
                ? "Substitutions now do not use up a stoppage."
                : "Two more halves of 15 minutes. You get one extra substitution. Still level after that means penalties."}
            </p>
            {match.status === "halftime" &&
              (match.halfTimeTalkDone ? (
                <p className="mt-3 text-[13px] font-semibold">Your message has been heard.</p>
              ) : (
                <div className="mt-4 space-y-2">
                  {(["praise", "calm", "motivate", "demand"] as TeamTalkTone[]).map((tone) => (
                    <ChoiceCard
                      key={tone}
                      label={TEAM_TALK_DEFINITIONS[tone].label}
                      effect={TEAM_TALK_DEFINITIONS[tone].description}
                      onClick={() => sendLiveTeamTalk(tone, "halftime")}
                    />
                  ))}
                </div>
              ))}
          </Panel>
        )}
        {showCoachTip && !inShootout && (
          <p className="rounded-xl bg-[var(--club)] px-4 py-3 text-sm leading-relaxed text-[var(--club-ink)]">
            <strong>Your turn to coach.</strong>{" "}
            <span>
              Try one shout below, or open Subs and swap a tired player. The effect shows on the pitch within a few
              minutes.
            </span>
          </p>
        )}
        {!inShootout && (
          <TouchlinePanel
            session={match}
            userSide={userSide}
            playersById={playersById}
            onApplyTactics={applyLiveTactics}
            onMakeSub={makeLiveSubstitution}
            onSendShout={sendLiveShout}
            onDismissNote={dismissAssistantNote}
          />
        )}
      </div>

      <Panel className="min-w-0 px-4 pb-4 pt-1 sm:px-5 lg:col-span-7">
        <SegmentedTabs
          ariaLabel="Match details"
          value={below}
          onChange={setBelow}
          items={[
            { id: "feed", label: "What has happened" },
            { id: "stats", label: "Numbers" },
            ...(match.aroundTheGrounds && match.aroundTheGrounds.length > 0
              ? [{ id: "live_table" as const, label: "Live Table" }]
              : []),
          ]}
        />
        {below === "live_table" ? (
          <div className="pt-3">
            <p className="mb-2 text-xs text-[var(--muted)]">
              As-it-stands table updating live with every goal around the league.
            </p>
            <div className="divide-y divide-[var(--border)] text-xs">
              {computeLiveStandingsAtMinute(career, match, match.minute).map((row) => (
                <div
                  key={row.clubId}
                  className={`flex items-center gap-2 py-2 ${row.isUserClub ? "font-bold text-[var(--foreground)]" : ""}`}
                >
                  <span className="w-5 tabular-nums text-[var(--muted)]">{row.position}</span>
                  <span className="w-6 text-[10px] font-bold">
                    {row.positionDelta > 0 ? (
                      <span className="text-emerald-500">↑{row.positionDelta}</span>
                    ) : row.positionDelta < 0 ? (
                      <span className="text-rose-500">↓{Math.abs(row.positionDelta)}</span>
                    ) : (
                      <span className="text-[var(--muted)]">–</span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{row.clubName}</span>
                  {row.liveScore && (
                    <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--muted)]">
                      {row.liveScore} {row.liveOpponentShort}
                    </span>
                  )}
                  <span className="w-7 text-right font-bold tabular-nums">{row.points}</span>
                </div>
              ))}
            </div>
          </div>
        ) : below === "stats" ? (
          <div className="space-y-5 pt-4">
            <MomentumGraph
              history={match.momentumHistory}
              events={events}
              homeColor={homeColor}
              awayColor={awayColor}
              homeShort={match.home.shortName ?? "Home"}
              awayShort={match.away.shortName ?? "Away"}
            />
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[var(--muted)]">
                Average Tactical Shape ({match[userSide].clubName})
              </p>
              <AveragePositionsMap team={match[userSide]} playersById={playersById} />
            </div>
            <dl className="text-sm">
              {(
                [
                  ["Possession", `${match.home.stats.possessionPct}%`, `${match.away.stats.possessionPct}%`],
                  ["Shots", match.home.stats.shots, match.away.stats.shots],
                  ["On target", match.home.stats.shotsOnTarget, match.away.stats.shotsOnTarget],
                ] as const
              ).map(([label, h, a]) => (
                <div key={label} className="grid grid-cols-[1fr_auto_1fr] items-center border-t border-[var(--border)] py-2.5">
                  <dd className="font-bold tabular-nums">{h}</dd>
                  <dt className="text-[var(--muted)]">{label}</dt>
                  <dd className="text-right font-bold tabular-nums">{a}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : (
          <>
            <ol className="max-h-72 divide-y divide-[var(--border)] overflow-y-auto text-sm">
              {feed.map((ev) => (
                <li key={ev.id} className={`flex gap-3 py-2.5 ${isGoal(ev) ? "font-bold" : ""}`}>
                  <span className="w-12 shrink-0 tabular-nums text-[var(--muted)]">{eventMinute(ev)}</span>
                  <span className={`min-w-0 flex-1 leading-relaxed ${ev.type === "red_card" || ev.type === "injury" ? "text-[var(--danger)]" : ""}`}>
                    {ev.text}
                  </span>
                </li>
              ))}
            </ol>
            <Button kind="quiet" onClick={() => setFeedAll((v) => !v)} className="!px-0 text-[var(--muted)]">
              {feedAll ? "Show big moments only" : "Show every event"}
            </Button>
          </>
        )}
      </Panel>
    </div>
  );
}
