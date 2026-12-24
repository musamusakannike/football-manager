"use client";

import { useMemo, useState } from "react";
import { calculatePlayerOverall, getAgeOnDate, getPositionGroup } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { PlayerAvatar } from "./assets/ProceduralAssets";
import { Panel } from "./ui/BroadcastPrimitives";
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

  const userClub = career?.database.clubs.find((c) => c.id === career.userClubId);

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
          injuryDays: ps?.injuryDays ?? 0,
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
      {/* Controls Bar */}
      <Panel className="p-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap border border-[var(--border)]">
            {(["ALL", "GK", "DEF", "MID", "FWD"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setPosFilter(g)}
                className={`min-h-[44px] px-3 font-mono text-xs font-bold transition ${
                  posFilter === g
                    ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                    : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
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
              className="min-h-[44px] flex-1 border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs sm:w-44 sm:flex-none"
            />
            <select
              aria-label="Sort squad"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold"
            >
              <option value="ovr">Sort: OVR</option>
              <option value="value">Sort: Value</option>
              <option value="fitness">Sort: Fitness</option>
              <option value="age">Sort: Youngest</option>
              <option value="goals">Sort: Goals</option>
            </select>
          </div>
        </div>
      </Panel>

      {/* Mobile Readable List (< md) — Zero Horizontal Scroll */}
      <Panel className="md:hidden">
        <ul className="divide-y divide-[var(--border)]">
          {squadRows.map((row) => (
            <li key={row.player.id}>
              <button
                type="button"
                onClick={() => setSelectedPlayerId(row.player.id)}
                className="flex min-h-[60px] w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left hover:bg-[var(--surface-hover)]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <PlayerAvatar
                    playerId={row.player.id}
                    primary={userClub?.colors.primary}
                    secondary={userClub?.colors.secondary}
                    size={36}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold">
                      <span
                        className={`mr-1.5 inline-block px-1 py-0.5 font-mono text-[9px] font-extrabold ${
                          row.roleTag === "XI"
                            ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                            : row.roleTag === "SUB"
                              ? "bg-[var(--surface-2)] text-[var(--foreground)]"
                              : "text-[var(--muted)]"
                        }`}
                      >
                        {row.roleTag}
                      </span>
                      {row.player.firstName} {row.player.lastName}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-[var(--muted)]">
                      {row.player.positions.primary} · Age {row.age} · Fit {row.fitness}% · G/A {row.goals}/{row.assists}
                      {row.injuryDays > 0 && <span className="ml-1 text-rose-400">· INJ {row.injuryDays}d</span>}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right font-mono">
                  <p className="text-sm font-black text-[var(--accent)]">{row.ovr}</p>
                  <p className="text-[10px] text-[var(--muted)]">{formatMoney(row.player.marketValueEur)}</p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      {/* Desktop Data Table (md+) */}
      <Panel className="hidden md:block">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
              <th className="px-3 py-3">Role</th>
              <th className="px-3 py-3">Player</th>
              <th className="px-2 py-3 text-center">Pos</th>
              <th className="px-2 py-3 text-center">Age</th>
              <th className="px-2 py-3 text-center"><TermHint termKey="OVR" /></th>
              <th className="px-2 py-3 text-center"><TermHint termKey="POT" /></th>
              <th className="px-2 py-3 text-center"><TermHint termKey="Fitness" /></th>
              <th className="px-2 py-3 text-center">G / A</th>
              <th className="px-3 py-3 text-right">Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {squadRows.map((row) => (
              <tr
                key={row.player.id}
                onClick={() => setSelectedPlayerId(row.player.id)}
                className="cursor-pointer transition hover:bg-[var(--surface-hover)]"
              >
                <td className="px-3 py-2.5">
                  <span
                    className={`inline-block px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      row.roleTag === "XI"
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : row.roleTag === "SUB"
                          ? "border border-[var(--border)] bg-[var(--surface-2)]"
                          : "text-[var(--muted)]"
                    }`}
                  >
                    {row.roleTag}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <PlayerAvatar
                      playerId={row.player.id}
                      primary={userClub?.colors.primary}
                      secondary={userClub?.colors.secondary}
                      size={28}
                    />
                    <span className="font-bold">
                      {row.player.firstName} {row.player.lastName}
                    </span>
                    {row.injuryDays > 0 && (
                      <span className="bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-400">
                        INJ {row.injuryDays}d
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-2 py-2.5 text-center font-mono font-bold">{row.player.positions.primary}</td>
                <td className="px-2 py-2.5 text-center font-mono text-[var(--muted)]">{row.age}</td>
                <td className="px-2 py-2.5 text-center font-mono font-extrabold text-[var(--accent)]">{row.ovr}</td>
                <td className="px-2 py-2.5 text-center font-mono">{row.player.potential ?? "—"}</td>
                <td className="px-2 py-2.5 text-center font-mono">
                  <span
                    className={
                      row.fitness >= 80
                        ? "text-[var(--accent)]"
                        : row.fitness >= 60
                          ? "text-amber-400"
                          : "text-rose-400"
                    }
                  >
                    {row.fitness}%
                  </span>
                </td>
                <td className="px-2 py-2.5 text-center font-mono text-[var(--muted)]">
                  {row.goals} / {row.assists}
                </td>
                <td className="px-3 py-2.5 text-right font-mono">{formatMoney(row.player.marketValueEur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
