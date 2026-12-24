"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  TEAM_TALK_DEFINITIONS,
  type HighlightLevel,
  type LiveMatchSession,
  type MatchEvent,
  type MatchSide,
  type TeamTalkTone,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { playMatchSound } from "@/ui/sound";
import { ClubCrest } from "./assets/ProceduralAssets";
import { EventBanner } from "./match/EventBanner";
import { FullTimeView } from "./match/FullTimeView";
import { MomentumGraph } from "./match/MomentumGraph";
import { Pitch2D } from "./match/Pitch2D";
import { PreMatchView } from "./match/PreMatchView";
import { ShootoutBoard } from "./match/ShootoutBoard";
import { TouchlinePanel } from "./match/TouchlinePanel";
import { Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";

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
  const showCoachTip = useGameStore((s) => !s.tutorialDismissed && !s.tutorialSteps.coach);

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(2);
  const [detail, setDetail] = useState<HighlightLevel>("key");
  const [pauseOnGoals, setPauseOnGoals] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [feedAll, setFeedAll] = useState(false);
  /** The move on the pitch. While a new one plays, its result stays hidden everywhere else. */
  const [shown, setShown] = useState<{ event: MatchEvent; replay: boolean } | null>(null);
  const [banner, setBanner] = useState<MatchEvent | null>(null);

  const players = career?.database.players;
  const playersById = useMemo(() => new Map((players ?? []).map((p) => [p.id, p])), [players]);
  const match = career?.liveMatch ?? null;
  const userSide: MatchSide = match && match.away.clubId === career?.userClubId ? "away" : "home";

  const announce = useCallback(
    (event: MatchEvent) => {
      if (isGoal(event)) playMatchSound("goal", soundEnabled);
      else if (event.type === "red_card" || event.type === "yellow_card") playMatchSound("card", soundEnabled);
      else if (event.type === "woodwork") playMatchSound("woodwork", soundEnabled);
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
  const homeColor = match.home.colors?.primary ?? "#00E5A0";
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
        primary={t.colors?.primary ?? "#00E5A0"}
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
      <div className="sticky top-[57px] z-20 -mx-3 min-w-0 bg-[var(--background)] px-3 pb-2 sm:mx-0 sm:px-0 lg:static lg:col-span-7">
        <div className="flex min-h-[46px] items-center gap-2 border border-b-0 border-[var(--border)] bg-[var(--surface)] px-2.5 sm:px-4">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            {crest("home")}
            <span className="truncate text-xs font-extrabold sm:text-sm">{match.home.clubName}</span>
          </span>
          <span className="shrink-0 px-1 text-center" aria-live="polite">
            <span className="block text-xl font-black leading-none tabular-nums">
              {homeGoals}–{awayGoals}
            </span>
            <span className="mt-0.5 block text-[11px] font-bold leading-none tabular-nums text-[var(--accent)]">
              {clockLabel(match)}
            </span>
          </span>
          <span className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
            <span className="truncate text-xs font-extrabold sm:text-sm">{match.away.clubName}</span>
            {crest("away")}
          </span>
        </div>

        <Pitch2D
          session={match}
          playersById={playersById}
          highlight={shown?.event ?? null}
          rate={shown?.replay ? 0.8 : HIGHLIGHT_RATE[speed]}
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
            <span className="absolute left-2 top-2 bg-[#0B0E14]/90 px-2 py-1 text-xs font-extrabold text-white">
              Replay
            </span>
          )}
        </Pitch2D>

        <p className="line-clamp-2 min-h-[44px] border border-t-0 border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs leading-snug">
          {latest ? (
            <>
              <strong className="mr-1.5 tabular-nums text-[var(--accent)]">{eventMinute(latest)}</strong>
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
            className="min-w-[88px] flex-1 sm:flex-none"
          >
            {mainAction.label}
          </Button>
          {shown ? (
            <Button onClick={endHighlight}>Skip highlight</Button>
          ) : (
            !inShootout && (
              <div className="flex border border-[var(--border-strong)]" role="group" aria-label="Match speed">
                {SPEEDS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    aria-pressed={speed === sp}
                    onClick={() => setSpeed(sp)}
                    className={`min-h-[44px] min-w-[40px] text-xs font-bold tabular-nums ${speed === sp ? "bg-[var(--foreground)] text-[var(--background)]" : "bg-[var(--surface-2)] text-[var(--muted)]"}`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            )
          )}
          <Button aria-expanded={showOptions} onClick={() => setShowOptions((v) => !v)} className="ml-auto px-3">
            Options
          </Button>
        </div>
        {showOptions && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-xs">
            <label className="flex items-center gap-2">
              Show
              <select
                value={detail}
                onChange={(e) => setDetail(e.target.value as HighlightLevel)}
                className="min-h-[44px] border border-[var(--border-strong)] bg-[var(--surface)] px-2 font-semibold"
              >
                <option value="key">Big moments</option>
                <option value="extended">More moves</option>
                <option value="commentary">Text only</option>
              </select>
            </label>
            <label className="flex min-h-[44px] items-center gap-2 px-1">
              <input
                type="checkbox"
                checked={pauseOnGoals}
                onChange={(e) => setPauseOnGoals(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              Pause after goals
            </label>
            {lastGoal && !shown && (
              <Button
                onClick={() => {
                  setIsPlaying(false);
                  setShown({ event: lastGoal, replay: true });
                }}
              >
                Replay last goal
              </Button>
            )}
            <Button onClick={skipToEnd}>Skip to full time</Button>
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-3 lg:col-span-5 lg:row-span-2">
        {inShootout && (
          <ShootoutBoard session={match} shootout={match.shootout} hideLast={hideLastKick} />
        )}
        {atBreak && (
          <Panel accentColor="var(--accent)" className="celebrate-in p-4">
            <h2 className="text-base font-extrabold tracking-tight">
              {match.status === "halftime" ? "Half-time" : "Extra time is coming"}
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">
              {breakSummary(match, userSide)}{" "}
              {match.status === "halftime"
                ? "Substitutions now do not use up a stoppage."
                : "Two more halves of 15 minutes. You get one extra substitution. Still level after that means penalties."}
            </p>
            {match.status === "halftime" &&
              (match.halfTimeTalkDone ? (
                <p className="mt-3 text-[13px] font-semibold">Your message has been heard.</p>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(["praise", "calm", "motivate", "demand"] as TeamTalkTone[]).map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => sendLiveTeamTalk(tone, "halftime")}
                      className="min-h-[48px] border border-[var(--border-strong)] bg-[var(--surface-2)] p-2.5 text-left hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <span className="block text-[13px] font-bold">{TEAM_TALK_DEFINITIONS[tone].label}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-[var(--muted)]">
                        {TEAM_TALK_DEFINITIONS[tone].description}
                      </span>
                    </button>
                  ))}
                </div>
              ))}
          </Panel>
        )}
        {showCoachTip && !inShootout && (
          <p className="border border-[var(--border)] border-l-4 border-l-[var(--accent)] bg-[var(--surface)] px-3 py-2.5 text-[13px] leading-relaxed">
            <strong>Your turn to coach.</strong>{" "}
            <span className="text-[var(--muted)]">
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

      <div className="min-w-0 space-y-3 lg:col-span-7">
        <MomentumGraph
          history={match.momentumHistory}
          events={events}
          homeColor={homeColor}
          awayColor={awayColor}
          homeShort={match.home.shortName ?? "Home"}
          awayShort={match.away.shortName ?? "Away"}
        />
        <dl className="grid grid-cols-3 gap-px border border-[var(--border)] bg-[var(--border)] text-center">
          {(
            [
              ["Possession", `${match.home.stats.possessionPct}%`, `${match.away.stats.possessionPct}%`],
              ["Shots", match.home.stats.shots, match.away.stats.shots],
              ["On target", match.home.stats.shotsOnTarget, match.away.stats.shotsOnTarget],
            ] as const
          ).map(([label, h, a]) => (
            <div key={label} className="bg-[var(--surface)] px-2 py-2">
              <dt className="text-[11px] text-[var(--muted)]">{label}</dt>
              <dd className="text-[13px] font-extrabold tabular-nums">
                {h} – {a}
              </dd>
            </div>
          ))}
        </dl>
        <Panel>
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] py-1 pl-4 pr-2">
            <h2 className="text-sm font-extrabold">What has happened</h2>
            <Button kind="quiet" onClick={() => setFeedAll((v) => !v)}>
              {feedAll ? "Big moments" : "Everything"}
            </Button>
          </div>
          <ol className="max-h-80 divide-y divide-[var(--border)] overflow-y-auto text-[13px]">
            {feed.map((ev) => (
              <li
                key={ev.id}
                className={`flex gap-3 px-4 py-2.5 ${isGoal(ev) ? "bg-[var(--accent)]/10 font-semibold" : ev.type === "red_card" || ev.type === "injury" ? "bg-[var(--danger)]/8" : ""}`}
              >
                <span className="w-11 shrink-0 font-bold tabular-nums text-[var(--muted)]">{eventMinute(ev)}</span>
                <span className="min-w-0 flex-1 leading-relaxed">{ev.text}</span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </div>
  );
}
