"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import { calculatePlayerOverall, getAgeOnDate, getPlayerAvailability, getPositionGroup, playerName, YELLOWS_PER_BAN } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { POSITION_NAMES, TONE_TEXT, formatMoney, readFitness, readMorale, readRatings } from "@/ui/readings";
import { PlayerBust } from "./assets/ModularArt";
import { Choice, Panel } from "./ui/BroadcastPrimitives";
import { TermHint } from "./TermHint";

type PosFilter = "ALL" | "GK" | "DEF" | "MID" | "FWD" | "OUT";
type View = "condition" | "season" | "contract";
type SortBy = "role" | "ovr" | "age" | "fitness" | "value" | "goals";

const ROLE_TITLES = { Starts: "Starting eleven", Bench: "Bench", Reserve: "Not in the squad" } as const;
const ROLE_ORDER = { Starts: 0, Bench: 1, Reserve: 2 } as const;
const GROUP_ORDER: Record<string, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

export function SquadScreen() {
  const career = useGameStore((s) => s.career);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);

  const [posFilter, setPosFilter] = useState<PosFilter>("ALL");
  const [view, setView] = useState<View>("condition");
  const [sortBy, setSortBy] = useState<SortBy>("role");

  const userClub = career?.database.clubs.find((c) => c.id === career.userClubId);

  const squadRows = useMemo(() => {
    if (!career) return [];
    const tactics = career.tacticsByClubId[career.userClubId];
    const starterSet = new Set(tactics?.lineup ?? []);
    const benchSet = new Set(tactics?.bench ?? []);
    const lineupIdx = new Map((tactics?.lineup ?? []).map((id, i) => [id, i + 1]));
    const benchIdx = new Map((tactics?.bench ?? []).map((id, i) => [id, i + 12]));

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
          shirtNumber: lineupIdx.get(player.id) ?? benchIdx.get(player.id),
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
        if (posFilter === "OUT" && row.availability.available) return false;
        if (posFilter !== "ALL" && posFilter !== "OUT" && row.group !== posFilter) return false;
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
  }, [career, posFilter, sortBy]);

  if (!career) return null;

  type Row = (typeof squadRows)[number];
  const warning = (row: Row): ReactNode =>
    !row.availability.available ? (
      <span className="font-semibold text-[var(--danger)]">{row.availability.detail}</span>
    ) : row.leaving ? (
      <span className="font-semibold text-[var(--warning)]">Leaves in the summer</span>
    ) : row.oneBookingAway ? (
      <span className="font-semibold text-[var(--warning)]">One yellow card from a ban</span>
    ) : null;

  const columns: ReadonlyArray<{ head: ReactNode; cell: (row: Row) => ReactNode; phone?: boolean }> = {
    condition: [
      { head: <TermHint termKey="Fitness" />, cell: (r: Row) => <span className={`font-semibold ${TONE_TEXT[readFitness(r.fitness).tone]}`}>{readFitness(r.fitness).label}</span>, phone: true },
      { head: <TermHint termKey="Morale" label="Mood" />, cell: (r: Row) => <span className={`font-semibold ${TONE_TEXT[readMorale(r.morale).tone]}`}>{readMorale(r.morale).label}</span> },
    ],
    season: [
      { head: "Played", cell: (r: Row) => r.apps },
      { head: "Goals", cell: (r: Row) => r.goals, phone: true },
      { head: "Assists", cell: (r: Row) => r.assists },
      { head: "Form", cell: (r: Row) => (r.form.average === null ? "–" : r.form.average.toFixed(1)) },
    ],
    contract: [
      { head: "Age", cell: (r: Row) => r.age },
      { head: "Wage a week", cell: (r: Row) => formatMoney(r.player.contract?.weeklyWageEur) },
      { head: "Until", cell: (r: Row) => r.player.contract?.expiresYear ?? "–", phone: true },
      { head: "Value", cell: (r: Row) => formatMoney(r.player.marketValueEur) },
    ],
  }[view];
  const grouped = sortBy === "role";

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Choice
          label="What to show"
          value={view}
          onChange={setView}
          className="w-full !bg-[var(--surface)] sm:w-80"
          options={[
            { id: "condition", label: "Condition" },
            { id: "season", label: "Season" },
            { id: "contract", label: "Contract" },
          ]}
        />
        <select
          aria-label="Which players"
          value={posFilter}
          onChange={(e) => setPosFilter(e.target.value as PosFilter)}
          className="min-h-[44px] flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold sm:ml-auto sm:flex-none"
        >
          <option value="ALL">Everyone</option>
          <option value="GK">Goalkeepers</option>
          <option value="DEF">Defenders</option>
          <option value="MID">Midfielders</option>
          <option value="FWD">Attackers</option>
          <option value="OUT">Injured or banned</option>
        </select>
        <select
          aria-label="Order"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortBy)}
          className="min-h-[44px] flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold sm:flex-none"
        >
          <option value="role">Your team first</option>
          <option value="ovr">Best first</option>
          <option value="value">Most valuable</option>
          <option value="fitness">Freshest</option>
          <option value="age">Youngest</option>
          <option value="goals">Top scorers</option>
        </select>
      </div>

      <Panel className="overflow-hidden">
        {squadRows.length === 0 ? (
          <p className="p-5 text-sm text-[var(--muted)]">
            {posFilter === "OUT" ? "Nobody is injured or banned." : "No players here."}
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                <th className="py-3 pl-4 sm:pl-5">Player</th>
                {columns.map((c, i) => (
                  <th key={i} className={`px-2 py-3 text-right ${c.phone ? "" : "hidden sm:table-cell"}`}>
                    {c.head}
                  </th>
                ))}
                <th className="py-3 pl-2 pr-4 text-right sm:pr-5">
                  <TermHint termKey="OVR" label="OVR" />
                </th>
              </tr>
            </thead>
            <tbody>
              {squadRows.map((row, i) => (
                <Fragment key={row.player.id}>
                  {grouped && row.roleTag !== squadRows[i - 1]?.roleTag && (
                    <tr>
                      <th
                        colSpan={columns.length + 2}
                        scope="rowgroup"
                        className="display bg-[var(--surface-2)] px-4 py-2 text-xs tracking-widest text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#0B1D3A] sm:px-5"
                      >
                        {ROLE_TITLES[row.roleTag]}
                      </th>
                    </tr>
                  )}
                  <tr
                    onClick={() => setSelectedPlayerId(row.player.id)}
                    className="cursor-pointer border-t border-[var(--border)] transition-colors hover:bg-[var(--surface-2)]"
                  >
                    <td className="py-2 pl-4 sm:pl-5">
                      <span className="flex items-center gap-3">
                        <PlayerBust
                          playerId={row.player.id}
                          primary={row.player.positions.primary === "GK" ? "#FACC15" : userClub?.colors.primary}
                          secondary={row.player.positions.primary === "GK" ? "#091326" : userClub?.colors.secondary}
                          shirtNumber={row.shirtNumber}
                          size={44}
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPlayerId(row.player.id);
                          }}
                          className="min-h-[44px] min-w-0 text-left"
                        >
                          <span className="block font-bold leading-tight">{playerName(row.player)}</span>
                          <span className="mt-0.5 block text-xs leading-snug text-[var(--muted)]">
                            {warning(row) ?? POSITION_NAMES[row.player.positions.primary]}
                          </span>
                        </button>
                      </span>
                    </td>
                    {columns.map((c, j) => (
                      <td key={j} className={`px-2 py-2 text-right tabular-nums ${c.phone ? "" : "hidden sm:table-cell"}`}>
                        {c.cell(row)}
                      </td>
                    ))}
                    <td className="py-2 pl-2 pr-4 text-right sm:pr-5">
                      <span className="display inline-flex h-8 min-w-9 items-center justify-center rounded-lg bg-[var(--surface-2)] px-2 text-base tabular-nums text-[var(--foreground)]">
                        {row.ovr}
                      </span>
                    </td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}
