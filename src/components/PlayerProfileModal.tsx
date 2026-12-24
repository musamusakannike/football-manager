"use client";

import {
  calculatePlayerOverall,
  getAgeOnDate,
  type CoreAttributeKey,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TermHint } from "./TermHint";

const ATTRIBUTE_GROUPS: ReadonlyArray<{
  title: string;
  keys: readonly CoreAttributeKey[];
}> = [
  { title: "Physical", keys: ["pace", "acceleration", "stamina", "strength"] },
  { title: "Technical", keys: ["passing", "dribbling", "shooting", "finishing", "heading"] },
  { title: "Defending & GK", keys: ["tackling", "marking", "goalkeeping"] },
  { title: "Mental", keys: ["vision", "positioning", "composure", "decisions"] },
];

function formatMoney(eur?: number): string {
  if (!eur) return "—";
  if (eur >= 1_000_000) return `€${(eur / 1_000_000).toFixed(1)}M`;
  if (eur >= 1_000) return `€${Math.round(eur / 1_000)}K`;
  return `€${eur}`;
}

export function PlayerProfileModal() {
  const career = useGameStore((s) => s.career);
  const selectedPlayerId = useGameStore((s) => s.selectedPlayerId);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);

  if (!career || !selectedPlayerId) return null;

  const player = career.database.players.find((p) => p.id === selectedPlayerId);
  if (!player) return null;

  const club = career.database.clubs.find((c) => c.id === player.clubId);
  const nation = career.database.nations.find((n) => n.id === player.nationId);
  const pState = career.playerStateById[player.id];
  const ovr = calculatePlayerOverall(player);
  const age = getAgeOnDate(player.dateOfBirth, career.currentDate);
  const avgRating =
    pState && pState.seasonStats.appearances > 0
      ? (pState.seasonStats.ratingSum / pState.seasonStats.appearances).toFixed(1)
      : "—";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${player.firstName} ${player.lastName} profile`}
      onClick={() => setSelectedPlayerId(null)}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">
                {player.positions.primary}
              </span>
              {player.positions.secondary.map((pos) => (
                <span
                  key={pos}
                  className="rounded-md bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  {pos}
                </span>
              ))}
            </div>
            <h2 className="mt-1.5 text-xl font-bold">
              {player.displayName ?? `${player.firstName} ${player.lastName}`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {club?.name ?? "Free Agent"} · {nation?.name ?? player.nationId} · Age {age} ·{" "}
              {player.preferredFoot} foot
              {player.heightCm ? ` · ${player.heightCm} cm` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedPlayerId(null)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Close
          </button>
        </div>

        {/* Summary Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          <div className="rounded-xl bg-slate-100 p-2.5 text-center dark:bg-slate-800/80">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              <TermHint termKey="OVR" />
            </p>
            <p className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">{ovr}</p>
          </div>
          <div className="rounded-xl bg-slate-100 p-2.5 text-center dark:bg-slate-800/80">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              <TermHint termKey="POT" />
            </p>
            <p className="text-lg font-extrabold">{player.potential ?? "—"}</p>
          </div>
          <div className="rounded-xl bg-slate-100 p-2.5 text-center dark:bg-slate-800/80">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              <TermHint termKey="Fitness" />
            </p>
            <p className="text-lg font-extrabold">{Math.round(pState?.fitness ?? 100)}%</p>
          </div>
          <div className="rounded-xl bg-slate-100 p-2.5 text-center dark:bg-slate-800/80">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              <TermHint termKey="Morale" />
            </p>
            <p className="text-lg font-extrabold">{pState?.morale ?? 70}</p>
          </div>
          <div className="rounded-xl bg-slate-100 p-2.5 text-center dark:bg-slate-800/80">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Value</p>
            <p className="text-sm font-bold leading-7">{formatMoney(player.marketValueEur)}</p>
          </div>
          <div className="rounded-xl bg-slate-100 p-2.5 text-center dark:bg-slate-800/80">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              <TermHint termKey="Wage" />
            </p>
            <p className="text-sm font-bold leading-7">
              {player.contract ? `${formatMoney(player.contract.weeklyWageEur)}/w` : "—"}
            </p>
          </div>
        </div>

        {/* Season Stats */}
        {pState && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-800">
            <span className="font-semibold text-slate-500 dark:text-slate-400">
              Season {career.season} Stats
            </span>
            <div className="flex flex-wrap gap-3 font-medium">
              <span>Apps: <strong>{pState.seasonStats.appearances}</strong></span>
              <span>Goals: <strong>{pState.seasonStats.goals}</strong></span>
              <span>Assists: <strong>{pState.seasonStats.assists}</strong></span>
              <span>Avg Rating: <strong>{avgRating}</strong></span>
              {player.contract && (
                <span>Contract: <strong>{player.contract.expiresYear}</strong></span>
              )}
            </div>
          </div>
        )}

        {/* 16 Core Attributes */}
        {player.attributes && (
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {ATTRIBUTE_GROUPS.map((group) => (
              <div
                key={group.title}
                className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
              >
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {group.title}
                </h3>
                <div className="mt-2.5 space-y-2">
                  {group.keys.map((key) => {
                    const val = player.attributes?.[key] ?? 0;
                    const barColor =
                      val >= 80
                        ? "bg-emerald-500"
                        : val >= 65
                          ? "bg-sky-500"
                          : val >= 50
                            ? "bg-amber-500"
                            : "bg-slate-400";
                    return (
                      <div key={key} className="space-y-0.5">
                        <div className="flex justify-between text-xs">
                          <span className="capitalize text-slate-600 dark:text-slate-300">
                            {key}
                          </span>
                          <span className="font-mono font-bold">{val}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${Math.min(100, val)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
