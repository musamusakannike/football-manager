"use client";

import { chartColor } from "@/ui/color";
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
import { PlayerBust } from "../assets/ModularArt";
import { Choice, More, Panel, SegmentedTabs } from "../ui/BroadcastPrimitives";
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
  const [tab, setTab] = useState<"story" | "press" | "ratings" | "numbers">("story");
  const result = useMemo(() => finalizeLiveMatch(session), [session]);

  const homeColor = session.home.colors?.primary ?? "#17201b";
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
    <div className="mx-auto max-w-3xl space-y-4">
      <Panel className="celebrate-in">
        <div className="p-4 sm:p-6">
          <p
            className={`display text-center text-2xl sm:text-3xl ${outcome === "win" ? "text-[var(--good)]" : outcome === "loss" ? "text-[var(--danger)]" : "text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#0B1D3A]"}`}
          >
            {outcome === "win"
              ? result.shootout
                ? "You win on penalties"
                : "Victory!"
              : outcome === "loss"
                ? result.shootout
                  ? "Beaten on penalties"
                  : "Full-time defeat"
                : "Honours even"}
          </p>
          <div className="mt-4">
            <MatchTeams session={session} userSide={userSide}>
              <p className="display whitespace-nowrap text-5xl tabular-nums sm:text-7xl">
                {session.homeGoals}–{session.awayGoals}
              </p>
              <p className="mt-1 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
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
          <div className="mt-5 flex flex-col items-center gap-2">
            <Button kind="primary" onClick={() => finishLiveMatch()} className="min-h-[56px] w-full text-lg sm:w-72">
              CONTINUE
            </Button>
            {session.pressQuestions.length > 0 && answered < session.pressQuestions.length && (
              <p className="text-xs text-[var(--muted)]">Reporters are waiting, but you can walk past them.</p>
            )}
          </div>
        </div>
      </Panel>

      {result.shootout && <ShootoutBoard session={session} shootout={result.shootout} />}

      <Panel className="px-4 pb-5 pt-2 sm:px-5">
        <SegmentedTabs
          ariaLabel="Match report"
          value={tab}
          onChange={setTab}
          items={[
            { id: "story", label: "Report" },
            ...(session.pressQuestions.length > 0
              ? [{ id: "press" as const, label: "Press", count: session.pressQuestions.length - answered }]
              : []),
            { id: "ratings", label: "Ratings" },
            { id: "numbers", label: "Numbers" },
          ]}
        />
        <div className="pt-4">
          {tab === "story" && (
            <>
              {potm && potmPerf && (
                <div className="flex items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
                  <PlayerBust
                    playerId={potm.id}
                    primary={potmTeam.colors?.primary}
                    secondary={potmTeam.colors?.secondary}
                    size={68}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold uppercase tracking-widest text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#2563EB]">
                      Player of the match
                    </p>
                    <p className="display text-2xl leading-tight">{playerName(potm)}</p>
                    <p className="text-sm font-semibold text-[var(--muted)]">
                      {potmTeam.clubName} · Rated <strong className="text-[var(--foreground)]">{potmPerf.rating.toFixed(1)}</strong>
                    </p>
                  </div>
                </div>
              )}
              {incidents.length > 0 && (
                <ul className="mt-5 max-w-prose space-y-2 border-t border-[var(--border)] pt-4 text-sm leading-relaxed">
                  {incidents.map((e) => (
                    <li key={e.id}>
                      <strong className="mr-1.5 tabular-nums">{e.minute}&apos;</strong>
                      <span className="text-[var(--muted)]">{e.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {tab === "press" && (
            <>
              <p className="mb-4 text-sm text-[var(--muted)]">
                {answered > 0
                  ? `Your answers so far: ${pressEffect(session.pressMoraleDelta, session.pressBoardDelta)}.`
                  : "Optional. Your players and the board both read what you say."}
              </p>
              <div>
                {session.pressQuestions.map((q) => (
                  <fieldset key={q.id} className="pb-5">
                    <legend className="float-left mb-2 w-full text-sm font-semibold leading-snug">{q.question}</legend>
                    <div className="clear-both grid gap-1.5">
                      {q.options.map((opt) => {
                        const picked = q.selectedTone === opt.tone;
                        return (
                          <button
                            key={opt.tone}
                            type="button"
                            aria-pressed={picked}
                            onClick={() => answerLivePress(q.id, opt.tone)}
                            className={`flex min-h-[48px] w-full flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-left text-sm ${
                              picked
                                ? "bg-[var(--accent)] text-[var(--accent-contrast)] font-semibold"
                                : "bg-[var(--surface-2)] hover:bg-[var(--surface-hover)]"
                            }`}
                          >
                            <span className="min-w-0 flex-1 basis-48 leading-snug">{opt.label}</span>
                            <span className={`shrink-0 text-xs ${picked ? "" : "text-[var(--muted)]"}`}>
                              {pressEffect(opt.moraleDelta, opt.boardDelta)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}
              </div>
            </>
          )}

          {tab === "ratings" && (
            <>
              <Choice
                label="Which team"
                value={side}
                onChange={setSide}
                options={(["home", "away"] as const).map((id) => ({ id, label: session[id].clubName }))}
              />
              <p className="mt-3 text-sm text-[var(--muted)]">6 is an ordinary day, 8 is excellent.</p>
              <ul className="mt-1 divide-y divide-[var(--border)]">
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
                  <li key={perf.playerId} className="flex min-h-[46px] items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">
                        {playerName(p)}{" "}
                        <span className="text-[12px] font-normal text-[var(--muted)]">{p?.positions.primary}</span>
                      </span>
                      <span className="block text-[12px] text-[var(--muted)]">{notes.join(", ")}</span>
                    </span>
                    <span
                      className={`shrink-0 text-base font-bold tabular-nums ${perf.rating >= 7.4 ? "text-[var(--good)]" : perf.rating < 6 ? "text-[var(--danger)]" : ""}`}
                    >
                      {perf.rating.toFixed(1)}
                    </span>
                  </li>
                );
              })}
              </ul>
            </>
          )}

          {tab === "numbers" && (
            <>
              <div className="space-y-3 text-sm">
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
                      <div style={{ width: `${pct}%`, backgroundColor: chartColor(homeColor) }} />
                      <div style={{ width: `${100 - pct}%`, backgroundColor: chartColor(awayColor) }} />
                    </div>
                  </div>
                );
              })}
              </div>
              <More label="Shot map and momentum" className="mt-4 border-t border-[var(--border)] pt-1">
                <div className="space-y-5 pt-2">
          <MomentumGraph
            history={session.momentumHistory}
            events={session.events}
            homeColor={homeColor}
            awayColor={awayColor}
            homeShort={session.home.shortName ?? "Home"}
            awayShort={session.away.shortName ?? "Away"}
          />
            <ShotMap
              shots={session.shots}
              homeName={session.home.shortName ?? session.home.clubName}
              awayName={session.away.shortName ?? session.away.clubName}
              homeColor={homeColor}
              awayColor={awayColor}
              homeXg={session.home.stats.xg}
              awayXg={session.away.stats.xg}
            />
                </div>
              </More>
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}
