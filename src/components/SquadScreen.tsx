"use client";

import { useMemo, useState } from "react";
import { calculatePlayerOverall, getAgeOnDate, getPlayerAvailability, getPositionGroup, playerName, YELLOWS_PER_BAN } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TONE_TEXT, formatMoney, readFitness, readMorale, readRatings } from "@/ui/readings";
import { PlayerAvatar } from "./assets/ProceduralAssets";
import { Panel } from "./ui/BroadcastPrimitives";
import { TermHint } from "./TermHint";

type PosFilter = "ALL" | "GK" | "DEF" | "MID" | "FWD";
type SortBy = "role" | "ovr" | "age" | "fitness" | "value" | "goals";

const ROLE_ORDER = { Starts: 0, Bench: 1, Reserve: 2 } as const;
const GROUP_ORDER: Record<string, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

export function SquadScreen() {
  const career = useGameStore((s) => s.career);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);

  const [posFilter, setPosFilter] = useState<PosFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortBy>("role");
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
        const roleTag: "Starts" | "Bench" | "Reserve" = starterSet.has(player.id)
          ? "Starts"
          : benchSet.has(player.id)
            ? "Bench"
            : "Reserve";

        return {
          player,
          group,
          ovr,
          age,
          fitness: Math.round(ps?.fitness ?? 100),
          morale: ps?.morale ?? 70,
          availability: getPlayerAvailability(ps, career.currentDate),
          form: readRatings(ps?.recentRatings ?? []),
          oneBookingAway: ps?.yellowsTowardBan === YELLOWS_PER_BAN - 1,
          leaving: career.pulse.leavingPlayerIds.includes(player.id),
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
        if (sortBy === "role") {
          return (
            ROLE_ORDER[a.roleTag] - ROLE_ORDER[b.roleTag] ||
            GROUP_ORDER[a.group] - GROUP_ORDER[b.group] ||
            b.ovr - a.ovr
          );
        }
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
                className={`min-h-[44px] px-2.5 text-xs font-bold transition ${
                  posFilter === g
                    ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                    : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
                }`}
              >
                {{ ALL: "All", GK: "Keepers", DEF: "Defence", MID: "Midfield", FWD: "Attack" }[g]}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search player"
              className="min-h-[44px] flex-1 border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs sm:w-44 sm:flex-none"
            />
            <select
              aria-label="Sort squad"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-semibold"
            >
              <option value="role">Your team first</option>
              <option value="ovr">Best players</option>
              <option value="value">Most valuable</option>
              <option value="fitness">Freshest</option>
              <option value="age">Youngest</option>
              <option value="goals">Top scorers</option>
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
                        className={`mr-1.5 inline-block px-1 py-0.5 text-[11px] font-extrabold ${
                          row.roleTag === "Starts"
                            ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                            : row.roleTag === "Bench"
                              ? "bg-[var(--surface-2)] text-[var(--foreground)]"
                              : "text-[var(--muted)]"
                        }`}
                      >
                        {row.roleTag}
                      </span>
                      {playerName(row.player)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                      {row.player.positions.primary}, {row.age}.{" "}
                      {row.availability.available ? (
                        <>
                          <span className={TONE_TEXT[readFitness(row.fitness).tone]}>{readFitness(row.fitness).label}</span>
                          {row.apps > 0 && `, ${row.form.label.toLowerCase()}`}
                          {row.goals > 0 && `, ${row.goals} goal${row.goals === 1 ? "" : "s"}`}
                        </>
                      ) : (
                        <span className="text-[var(--danger)]">{row.availability.detail}</span>
                      )}
                      {row.availability.available && row.oneBookingAway && (
                        <span className="text-[var(--warning)]"> One yellow from a ban.</span>
                      )}
                      {row.leaving && <span className="text-[var(--warning)]"> Leaves in summer.</span>}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right tabular-nums ">
                  <p className="text-sm font-black text-[var(--accent)]">{row.ovr}</p>
                  <p className="text-[11px] text-[var(--muted)]">{formatMoney(row.player.marketValueEur)}</p>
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
            <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-[11px] text-[var(--muted)]">
              <th className="px-3 py-3">Role</th>
              <th className="px-3 py-3">Player</th>
              <th className="px-2 py-3 text-center">Pos</th>
              <th className="px-2 py-3 text-center">Age</th>
              <th className="px-2 py-3 text-center"><TermHint termKey="OVR" /></th>
              <th className="px-2 py-3 text-center"><TermHint termKey="POT" /></th>
              <th className="px-2 py-3 text-center"><TermHint termKey="Fitness" /></th>
              <th className="px-2 py-3 text-center"><TermHint termKey="Morale" /></th>
              <th className="px-2 py-3 text-center">Last matches</th>
              <th className="px-2 py-3 text-center">Goals / assists</th>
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
                    className={`inline-block px-1.5 py-0.5 text-[11px] font-bold ${
                      row.roleTag === "Starts"
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : row.roleTag === "Bench"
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
                    <button
                      type="button"
                      className="min-h-[44px] text-left font-bold hover:text-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      {playerName(row.player)}
                    </button>
                    {!row.availability.available ? (
                      <span
                        title={row.availability.detail}
                        className="bg-[var(--danger)]/15 px-1.5 py-0.5 text-[11px] font-bold text-[var(--danger)]"
                      >
                        {row.availability.short}
                      </span>
                    ) : (
                      row.oneBookingAway && (
                        <span className="text-[11px] text-[var(--warning)]">One yellow from a ban</span>
                      )
                    )}
                    {row.leaving && <span className="text-[11px] text-[var(--warning)]">Leaves in summer</span>}
                  </div>
                </td>
                <td className="px-2 py-2.5 text-center tabular-nums font-bold">{row.player.positions.primary}</td>
                <td className="px-2 py-2.5 text-center tabular-nums text-[var(--muted)]">{row.age}</td>
                <td className="px-2 py-2.5 text-center tabular-nums font-extrabold text-[var(--accent)]">{row.ovr}</td>
                <td className="px-2 py-2.5 text-center tabular-nums ">{Math.max(row.ovr, row.player.potential ?? 0)}</td>
                <td className="px-2 py-2.5 text-center tabular-nums ">
                  <span className={TONE_TEXT[readFitness(row.fitness).tone]}>{readFitness(row.fitness).label}</span>{" "}
                  <span className="text-[var(--muted)]">{row.fitness}%</span>
                </td>
                <td className={`px-2 py-2.5 text-center ${TONE_TEXT[readMorale(row.morale).tone]}`}>
                  {readMorale(row.morale).label}
                </td>
                <td className="px-2 py-2.5 text-center text-[var(--muted)]">
                  {row.form.average === null ? "–" : `${row.form.label} (${row.form.average.toFixed(1)})`}
                </td>
                <td className="px-2 py-2.5 text-center tabular-nums text-[var(--muted)]">
                  {row.goals} / {row.assists}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums ">{formatMoney(row.player.marketValueEur)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
    </div>
  );
}
