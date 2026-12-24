"use client";

import { useMemo, useState } from "react";
import { MENTALITIES, type Mentality } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TermHint } from "./TermHint";

const MENTALITY_LABELS: Record<Mentality, string> = {
  very_defensive: "Very Defensive",
  defensive: "Defensive",
  balanced: "Balanced",
  attacking: "Attacking",
  very_attacking: "Very Attacking",
};

export function LiveMatchScreen() {
  const career = useGameStore((s) => s.career);
  const stepMatch = useGameStore((s) => s.stepMatch);
  const simMatchToEnd = useGameStore((s) => s.simMatchToEnd);
  const setLiveMentality = useGameStore((s) => s.setLiveMentality);
  const makeLiveSubstitution = useGameStore((s) => s.makeLiveSubstitution);
  const finishLiveMatch = useGameStore((s) => s.finishLiveMatch);

  const [outPlayerId, setOutPlayerId] = useState("");
  const [inPlayerId, setInPlayerId] = useState("");
  const [subError, setSubError] = useState<string | null>(null);

  const playersById = useMemo(
    () => new Map((career?.database.players ?? []).map((p) => [p.id, p])),
    [career],
  );

  if (!career?.liveMatch) return null;
  const match = career.liveMatch;
  const isUserHome = match.home.clubId === career.userClubId;
  const userTeam = isUserHome ? match.home : match.away;
  const isFinished = match.status === "finished";

  const handleSub = () => {
    if (!outPlayerId || !inPlayerId) return;
    const res = makeLiveSubstitution(outPlayerId, inPlayerId);
    if (!res.ok) {
      setSubError(res.reason ?? "Could not make substitution.");
    } else {
      setSubError(null);
      setOutPlayerId("");
      setInPlayerId("");
    }
  };

  const formatName = (id: string) => {
    const p = playersById.get(id);
    if (!p) return id;
    return `${p.firstName[0]}. ${p.lastName} (${p.positions.primary})`;
  };

  return (
    <div className="space-y-5">
      {/* Scoreboard Header */}
      <section className="rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white shadow-md dark:border-slate-800">
        <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400">
          <span>Matchday Simulation</span>
          <span className="rounded-full bg-emerald-600/20 px-2.5 py-0.5 font-bold text-emerald-300">
            {isFinished
              ? "Full-Time"
              : match.status === "halftime"
                ? "Half-Time"
                : match.minute === 0
                  ? "Pre-Match"
                  : `${match.minute}'`}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 items-center gap-2 text-center">
          <div>
            <p className="text-base font-bold sm:text-xl">{match.home.clubName}</p>
            <p className="text-xs text-slate-400">
              {match.home.tactics.formation} {isUserHome ? "· You" : ""}
            </p>
          </div>
          <div className="text-3xl font-extrabold tracking-tight sm:text-5xl">
            {match.homeGoals} – {match.awayGoals}
          </div>
          <div>
            <p className="text-base font-bold sm:text-xl">{match.away.clubName}</p>
            <p className="text-xs text-slate-400">
              {match.away.tactics.formation} {!isUserHome ? "· You" : ""}
            </p>
          </div>
        </div>

        {/* Simulation Controls */}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {!isFinished ? (
            <>
              <button
                type="button"
                onClick={() => stepMatch(1)}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                +1 Min
              </button>
              <button
                type="button"
                onClick={() => stepMatch(15)}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                +15 Min
              </button>
              {match.minute < 45 && (
                <button
                  type="button"
                  onClick={() => stepMatch(45 - match.minute)}
                  className="rounded-xl border border-slate-600 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                >
                  To Half-Time
                </button>
              )}
              <button
                type="button"
                onClick={() => simMatchToEnd()}
                className="rounded-xl border border-slate-600 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                Sim to Full-Time
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => finishLiveMatch()}
              className="rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              Finish Match & Continue →
            </button>
          )}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Touchline Controls + Stats */}
        <div className="space-y-5 lg:col-span-5">
          {/* Mentality Control */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <TermHint termKey="Mentality" label="Touchline Mentality" />
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {MENTALITIES.map((m) => {
                const active = userTeam.tactics.mentality === m;
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={isFinished}
                    onClick={() => setLiveMentality(m)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? "border-emerald-500 bg-emerald-600 text-white"
                        : "border-slate-200 hover:bg-slate-100 dark:border-slate-800 dark:hover:bg-slate-800"
                    } disabled:opacity-50`}
                  >
                    {MENTALITY_LABELS[m]}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Substitutions Control */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Substitutions
              </h3>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {userTeam.substitutionsUsed} / {userTeam.maxSubstitutions} used
              </span>
            </div>

            <div className="mt-3 space-y-2">
              <select
                value={outPlayerId}
                disabled={isFinished || userTeam.substitutionsUsed >= userTeam.maxSubstitutions}
                onChange={(e) => setOutPlayerId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Player coming OFF...</option>
                {userTeam.onPitchIds
                  .filter((id) => !userTeam.sentOffIds.includes(id))
                  .map((id) => (
                    <option key={id} value={id}>
                      {formatName(id)} — {Math.round(userTeam.fitnessByPlayerId[id] ?? 100)}% fit
                    </option>
                  ))}
              </select>

              <select
                value={inPlayerId}
                disabled={isFinished || userTeam.substitutionsUsed >= userTeam.maxSubstitutions}
                onChange={(e) => setInPlayerId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">Bench player coming ON...</option>
                {userTeam.benchIds.map((id) => (
                  <option key={id} value={id}>
                    {formatName(id)} — {Math.round(userTeam.fitnessByPlayerId[id] ?? 100)}% fit
                  </option>
                ))}
              </select>

              {subError && <p className="text-xs text-rose-500">{subError}</p>}

              <button
                type="button"
                disabled={isFinished || !outPlayerId || !inPlayerId}
                onClick={handleSub}
                className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                Make Substitution
              </button>
            </div>
          </section>

          {/* Live Match Stats */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Match Stats
            </h3>
            <div className="mt-3 space-y-2.5 text-xs">
              {[
                { label: "Possession", h: `${match.home.stats.possessionPct}%`, a: `${match.away.stats.possessionPct}%` },
                { label: "Shots", h: match.home.stats.shots, a: match.away.stats.shots },
                { label: "On Target", h: match.home.stats.shotsOnTarget, a: match.away.stats.shotsOnTarget },
                { label: <TermHint termKey="xG" label="xG" />, h: match.home.stats.xg.toFixed(2), a: match.away.stats.xg.toFixed(2) },
                { label: "Corners", h: match.home.stats.corners, a: match.away.stats.corners },
                { label: "Fouls", h: match.home.stats.fouls, a: match.away.stats.fouls },
                { label: "Yellow Cards", h: match.home.stats.yellowCards, a: match.away.stats.yellowCards },
              ].map((row, idx) => (
                <div key={idx} className="grid grid-cols-3 items-center text-center">
                  <span className="font-bold">{row.h}</span>
                  <span className="text-slate-500 dark:text-slate-400">{row.label}</span>
                  <span className="font-bold">{row.a}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Live Commentary Feed */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-7">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Live Commentary ({match.events.length})
          </h3>
          {match.events.length === 0 ? (
            <p className="mt-6 text-center text-sm text-slate-500">
              Press <strong>+1 Min</strong> or <strong>+15 Min</strong> to kick off the match.
            </p>
          ) : (
            <ul className="mt-3 max-h-[520px] space-y-2 overflow-y-auto pr-1">
              {[...match.events].reverse().map((ev, idx) => {
                const badgeStyle =
                  ev.type === "goal"
                    ? "border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40"
                    : ev.type === "red_card"
                      ? "border-rose-500/40 bg-rose-50 dark:bg-rose-950/40"
                      : ev.type === "yellow_card"
                        ? "border-amber-500/40 bg-amber-50 dark:bg-amber-950/30"
                        : "border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50";
                return (
                  <li
                    key={`${ev.minute}-${idx}`}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${badgeStyle}`}
                  >
                    <span className="w-8 shrink-0 font-mono font-bold text-slate-500 dark:text-slate-400">
                      {ev.minute}&apos;
                    </span>
                    <span className="leading-relaxed">{ev.text}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
