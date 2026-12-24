"use client";

import { useMemo, useState } from "react";
import {
  calculatePlayerOverall,
  getAgeOnDate,
  getPositionGroup,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TermHint } from "./TermHint";

type PosFilter = "ALL" | "GK" | "DEF" | "MID" | "FWD";
type SortBy = "ovr" | "age" | "fitness" | "value" | "goals";

const GROUP_ORDER: Record<string, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

function formatMoney(eur?: number): string {
  if (!eur) return "—";
  if (eur >= 1_000_000) return `€${(eur / 1_000_000).toFixed(1)}M`;
  if (eur >= 1_000) return `€${Math.round(eur / 1_000)}K`;
  return `€${eur}`;
}

export function SquadScreen() {
  const career = useGameStore((s) => s.career);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);

  const [posFilter, setPosFilter] = useState<PosFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortBy>("ovr");
  const [query, setQuery] = useState("");

  const squadRows = useMemo(() => {
    if (!career) return [];
    const tactics = career.tacticsByClubId[career.userClubId];
    const starterSet = new Set(tactics?.lineup ?? []);
    const benchSet = new Set(tactics?.bench ?? []);
    const q = query.trim().toLowerCase();

    return career.database.players
      .filter((p) => p.clubId === career.userClubId)
      .map((player) => {
        const group = getPositionGroup(player.positions.primary);
        const ovr = calculatePlayerOverall(player);
        const age = getAgeOnDate(player.dateOfBirth, career.currentDate);
        const ps = career.playerStateById[player.id];
        const roleTag: "XI" | "SUB" | "RES" = starterSet.has(player.id)
          ? "XI"
          : benchSet.has(player.id)
            ? "SUB"
            : "RES";

        return {
          player,
          group,
          ovr,
          age,
          fitness: Math.round(ps?.fitness ?? 100),
          morale: ps?.morale ?? 70,
          goals: ps?.seasonStats.goals ?? 0,
          assists: ps?.seasonStats.assists ?? 0,
          apps: ps?.seasonStats.appearances ?? 0,
          roleTag,
        };
      })
      .filter((row) => {
        if (posFilter !== "ALL" && row.group !== posFilter) return false;
        if (q) {
          const full = `${row.player.firstName} ${row.player.lastName} ${row.player.positions.primary}`.toLowerCase();
          if (!full.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "ovr") return b.ovr - a.ovr;
        if (sortBy === "age") return a.age - b.age;
        if (sortBy === "fitness") return b.fitness - a.fitness;
        if (sortBy === "value") return (b.player.marketValueEur ?? 0) - (a.player.marketValueEur ?? 0);
        if (sortBy === "goals") return b.goals - a.goals || b.ovr - a.ovr;
        return GROUP_ORDER[a.group] - GROUP_ORDER[b.group];
      });
  }, [career, posFilter, sortBy, query]);

  if (!career) return null;

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "GK", "DEF", "MID", "FWD"] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setPosFilter(g)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                posFilter === g
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search player..."
            className="w-40 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
          <select
            aria-label="Sort squad"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="ovr">Sort: OVR</option>
            <option value="value">Sort: Value</option>
            <option value="fitness">Sort: Fitness</option>
            <option value="age">Sort: Youngest</option>
            <option value="goals">Sort: Goals</option>
          </select>
        </div>
      </div>

      {/* Squad Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <table className="w-full min-w-[600px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="px-3.5 py-3">Role</th>
              <th className="px-3 py-3">Player</th>
              <th className="px-2 py-3 text-center">Pos</th>
              <th className="px-2 py-3 text-center">Age</th>
              <th className="px-2 py-3 text-center">
                <TermHint termKey="OVR" />
              </th>
              <th className="px-2 py-3 text-center">
                <TermHint termKey="POT" />
              </th>
              <th className="px-2 py-3 text-center">
                <TermHint termKey="Fitness" />
              </th>
              <th className="px-2 py-3 text-center">G / A</th>
              <th className="px-3.5 py-3 text-right">Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {squadRows.map((row) => (
              <tr
                key={row.player.id}
                onClick={() => setSelectedPlayerId(row.player.id)}
                className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
              >
                <td className="px-3.5 py-2.5">
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      row.roleTag === "XI"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : row.roleTag === "SUB"
                          ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"
                          : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {row.roleTag}
                  </span>
                </td>
                <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                  {row.player.firstName} {row.player.lastName}
                </td>
                <td className="px-2 py-2.5 text-center font-mono font-bold text-slate-600 dark:text-slate-300">
                  {row.player.positions.primary}
                </td>
                <td className="px-2 py-2.5 text-center text-slate-500">{row.age}</td>
                <td className="px-2 py-2.5 text-center font-bold text-emerald-600 dark:text-emerald-400">
                  {row.ovr}
                </td>
                <td className="px-2 py-2.5 text-center text-slate-600 dark:text-slate-300">
                  {row.player.potential ?? "—"}
                </td>
                <td className="px-2 py-2.5 text-center">
                  <span
                    className={`font-semibold ${
                      row.fitness >= 80
                        ? "text-emerald-600 dark:text-emerald-400"
                        : row.fitness >= 60
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {row.fitness}%
                  </span>
                </td>
                <td className="px-2 py-2.5 text-center text-slate-500">
                  {row.goals} / {row.assists}
                </td>
                <td className="px-3.5 py-2.5 text-right font-mono text-slate-600 dark:text-slate-300">
                  {formatMoney(row.player.marketValueEur)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-center text-xs text-slate-500 dark:text-slate-400">
        Tap any player to inspect their full attributes, contract, and season stats.
      </p>
    </div>
  );
}
