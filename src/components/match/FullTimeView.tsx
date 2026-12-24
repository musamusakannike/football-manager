"use client";

import { useMemo, useState } from "react";
import {
  describeLayoff,
  finalizeLiveMatch,
  getResultWinnerSide,
  playerName,
  type LiveMatchSession,
  type MatchSide,
  type Player,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { PlayerAvatar } from "../assets/ProceduralAssets";
import { Panel, SectionBar } from "../ui/BroadcastPrimitives";
import { Button } from "../ui/Buttons";
import { MatchTeams } from "./MatchTeams";
import { MomentumGraph } from "./MomentumGraph";
import { ShootoutBoard } from "./ShootoutBoard";
import { ShotMap } from "./ShotMap";

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

function pressEffect(morale: number, board: number): string {
  const parts = [
    morale !== 0 ? `players ${signed(morale)}` : null,
    board !== 0 ? `board ${signed(board)}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "no effect";
}

export function FullTimeView({
  session,
  userSide,
  playersById,
}: {
  session: LiveMatchSession;
  userSide: MatchSide;
  playersById: ReadonlyMap<string, Player>;
}) {
  const answerLivePress = useGameStore((s) => s.answerLivePress);
  const finishLiveMatch = useGameStore((s) => s.finishLiveMatch);
  const [side, setSide] = useState<MatchSide>(userSide);
  const [showStats, setShowStats] = useState(false);
  const result = useMemo(() => finalizeLiveMatch(session), [session]);

  const homeColor = session.home.colors?.primary ?? "#00E5A0";
  const awayColor = session.away.colors?.primary ?? "#38BDF8";
  const winner = getResultWinnerSide(result);
  const outcome = winner === null ? "draw" : winner === userSide ? "win" : "loss";
  const potm = result.potmPlayerId ? playersById.get(result.potmPlayerId) : undefined;
  const potmPerf = potm ? result.playerPerformances[potm.id] : undefined;
  const potmTeam = potmPerf?.clubId === session.home.clubId ? session.home : session.away;
  const goals = session.events.filter((e) => e.type === "goal" || e.type === "own_goal");
  // Skipped matches still have a story: everything the reporters may ask about is listed here.
  const incidents = session.events.filter(
    (e) => e.type === "var_review" || e.type === "red_card" || e.type === "injury",
  );
  const answered = session.pressQuestions.filter((q) => q.selectedTone).length;

  const ratings = Object.values(result.playerPerformances)
    .filter((p) => p.clubId === session[side].clubId)
    .sort((a, b) => b.rating - a.rating);

  const scorers = (s: MatchSide) => (
    <ul className="min-w-0 space-y-0.5 text-center text-xs text-[var(--muted)]">
      {goals
        .filter((g) => g.side === s)
        .map((g) => (
          <li key={g.id}>
            {playerName(playersById.get(g.playerId ?? ""))} {g.minute}
            {g.addedMinute ? `+${g.addedMinute}` : ""}&apos;{g.type === "own_goal" ? " (own goal)" : ""}
          </li>
        ))}
    </ul>
  );

  const stats: ReadonlyArray<[string, number, number, ((v: number) => string)?]> = [
    ["Possession", session.home.stats.possessionPct, session.away.stats.possessionPct, (v) => `${v}%`],
    ["Shots", session.home.stats.shots, session.away.stats.shots],
    ["On target", session.home.stats.shotsOnTarget, session.away.stats.shotsOnTarget],
    ["Expected goals (chance quality)", session.home.stats.xg, session.away.stats.xg, (v) => v.toFixed(1)],
    ["Corners", session.home.stats.corners, session.away.stats.corners],
    ["Fouls", session.home.stats.fouls, session.away.stats.fouls],
    ["Yellow cards", session.home.stats.yellowCards, session.away.stats.yellowCards],
    ["Red cards", session.home.stats.redCards, session.away.stats.redCards],
  ];

  return (
    <div className="space-y-4">
      <Panel accentColor={session[userSide].colors?.primary} className="celebrate-in">
        <div className="p-4 sm:p-6">
          <p
            className={`text-center text-lg font-black tracking-tight sm:text-2xl ${outcome === "win" ? "text-[var(--accent)]" : outcome === "loss" ? "text-[var(--danger)]" : ""}`}
          >
            {outcome === "win"
              ? result.shootout
                ? "You win on penalties"
                : "You win"
              : outcome === "loss"
                ? result.shootout
                  ? "Beaten on penalties"
                  : "Beaten"
                : "It ends level"}
          </p>
          <div className="mt-4">
            <MatchTeams session={session} userSide={userSide}>
              <p className="whitespace-nowrap text-4xl font-black tabular-nums tracking-tight sm:text-6xl">
                {session.homeGoals}–{session.awayGoals}
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {result.shootout
                  ? `${result.shootout.homeScore}–${result.shootout.awayScore} on penalties`
                  : result.extraTime
                    ? "After extra time"
                    : "Full time"}
              </p>
            </MatchTeams>
          </div>
          {goals.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-3">
              {scorers("home")}
              {scorers("away")}
            </div>
          )}
          {incidents.length > 0 && (
            <ul className="mx-auto mt-4 max-w-xl space-y-1 border-t border-[var(--border)] pt-3 text-[13px] leading-relaxed">
              {incidents.map((e) => (
                <li key={e.id}>
                  <strong className="mr-1.5 tabular-nums">{e.minute}&apos;</strong>
                  <span className="text-[var(--muted)]">{e.text}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex flex-col items-center gap-2">
            <Button kind="primary" onClick={() => finishLiveMatch()} className="min-h-[52px] w-full text-sm sm:w-72">
              Finish and go to the Hub
            </Button>
            {session.pressQuestions.length > 0 && answered < session.pressQuestions.length && (
              <p className="text-xs text-[var(--muted)]">Reporters are waiting below. You can also walk past them.</p>
            )}
          </div>
        </div>
      </Panel>

      {result.shootout && <ShootoutBoard session={session} shootout={result.shootout} />}

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-7">
          {session.pressQuestions.length > 0 && (
            <Panel>
              <SectionBar
                title="Press conference"
                subtitle={
                  answered > 0
                    ? `Your answers so far: ${pressEffect(session.pressMoraleDelta, session.pressBoardDelta)}`
                    : "Optional. Players and board both read what you say."
                }
              />
              <div className="divide-y divide-[var(--border)]">
                {session.pressQuestions.map((q) => (
                  <fieldset key={q.id} className="p-4">
                    <legend className="float-left mb-2 w-full text-[13px] font-bold leading-snug">{q.question}</legend>
                    <div className="clear-both grid gap-1.5">
                      {q.options.map((opt) => {
                        const picked = q.selectedTone === opt.tone;
                        return (
                          <button
                            key={opt.tone}
                            type="button"
                            aria-pressed={picked}
                            onClick={() => answerLivePress(q.id, opt.tone)}
                            className={`flex min-h-[48px] w-full flex-wrap items-center justify-between gap-x-3 border px-3 py-2 text-left text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                              picked
                                ? "border-[var(--accent)] bg-[var(--accent)]/12 font-bold"
                                : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]"
                            }`}
                          >
                            <span className="min-w-0 flex-1 basis-48 leading-snug">{opt.label}</span>
                            <span className="shrink-0 text-xs text-[var(--muted)]">
                              {pressEffect(opt.moraleDelta, opt.boardDelta)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}
              </div>
            </Panel>
          )}

          <Panel>
            <SectionBar
              title="Player ratings"
              subtitle="6 is an ordinary day, 8 is excellent."
              right={
                <div className="flex border border-[var(--border)]">
                  {(["home", "away"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={side === s}
                      onClick={() => setSide(s)}
                      className={`min-h-[44px] px-3 text-xs font-bold ${side === s ? "bg-[var(--foreground)] text-[var(--background)]" : "bg-[var(--surface-2)] text-[var(--muted)]"}`}
                    >
                      {session[s].shortName ?? session[s].clubName}
                    </button>
                  ))}
                </div>
              }
            />
            <ul className="divide-y divide-[var(--border)]">
              {ratings.map((perf) => {
                const p = playersById.get(perf.playerId);
                const notes = [
                  `${perf.minutesPlayed} min`,
                  perf.goals > 0 ? `${perf.goals} goal${perf.goals > 1 ? "s" : ""}` : null,
                  perf.assists > 0 ? `${perf.assists} assist${perf.assists > 1 ? "s" : ""}` : null,
                  (perf.saves ?? 0) > 0 ? `${perf.saves} saves` : null,
                  perf.redCards > 0 ? "sent off" : perf.yellowCards > 0 ? "booked" : null,
                  perf.injuryDays ? `injured, out ${describeLayoff(perf.injuryDays)}` : null,
                ].filter(Boolean);
                return (
                  <li key={perf.playerId} className="flex min-h-[46px] items-center justify-between gap-3 px-4 py-2">
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-semibold">
                        {playerName(p)}{" "}
                        <span className="text-[11px] font-normal text-[var(--muted)]">{p?.positions.primary}</span>
                      </span>
                      <span className="block text-[11px] text-[var(--muted)]">{notes.join(", ")}</span>
                    </span>
                    <span
                      className={`shrink-0 text-base font-black tabular-nums ${perf.rating >= 7.4 ? "text-[var(--accent)]" : perf.rating < 6 ? "text-[var(--danger)]" : ""}`}
                    >
                      {perf.rating.toFixed(1)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        <div className="min-w-0 space-y-4 lg:col-span-5">
          {potm && potmPerf && (
            <Panel accentColor={potmTeam.colors?.primary} className="flex items-center gap-4 p-4">
              <PlayerAvatar
                playerId={potm.id}
                primary={potmTeam.colors?.primary}
                secondary={potmTeam.colors?.secondary}
                size={64}
              />
              <div className="min-w-0">
                <p className="text-xs text-[var(--muted)]">Player of the match</p>
                <p className="truncate text-lg font-black tracking-tight">{playerName(potm)}</p>
                <p className="text-xs text-[var(--muted)]">
                  {potmTeam.clubName}, rated {potmPerf.rating.toFixed(1)}
                </p>
              </div>
            </Panel>
          )}
          <Panel>
            <SectionBar
              title="The match in numbers"
              right={
                <Button kind="quiet" onClick={() => setShowStats((v) => !v)}>
                  {showStats ? "Hide shot map" : "Shot map"}
                </Button>
              }
            />
            <div className="space-y-2.5 p-4 text-xs">
              {stats.map(([label, h, a, fmt]) => {
                const pct = h + a === 0 ? 50 : (h / (h + a)) * 100;
                return (
                  <div key={label}>
                    <div className="flex justify-between gap-2">
                      <strong className="tabular-nums">{fmt ? fmt(h) : h}</strong>
                      <span className="text-center text-[var(--muted)]">{label}</span>
                      <strong className="tabular-nums">{fmt ? fmt(a) : a}</strong>
                    </div>
                    <div className="mt-1 flex h-1.5 gap-0.5 bg-[var(--surface-2)]">
                      <div style={{ width: `${pct}%`, backgroundColor: homeColor }} />
                      <div style={{ width: `${100 - pct}%`, backgroundColor: awayColor }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
          {showStats && (
            <ShotMap
              shots={session.shots}
              homeName={session.home.shortName ?? session.home.clubName}
              awayName={session.away.shortName ?? session.away.clubName}
              homeColor={homeColor}
              awayColor={awayColor}
              homeXg={session.home.stats.xg}
              awayXg={session.away.stats.xg}
            />
          )}
          <MomentumGraph
            history={session.momentumHistory}
            events={session.events}
            homeColor={homeColor}
            awayColor={awayColor}
            homeShort={session.home.shortName ?? "Home"}
            awayShort={session.away.shortName ?? "Away"}
          />
        </div>
      </div>
    </div>
  );
}
