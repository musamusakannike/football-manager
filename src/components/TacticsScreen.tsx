"use client";

import { useMemo, useState } from "react";
import {
  CORNER_ROUTINES,
  FORMATION_IDS,
  FORMATIONS,
  calculatePlayerOverall,
  getFormationFamiliarity,
  getPlayerAvailability,
  getPositionFit,
  normalizeTactics,
  playerName,
  type CornerRoutine,
  type FormationId,
  type Player,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { inkOn } from "@/ui/color";
import { POSITION_NAMES, readFitness } from "@/ui/readings";
import { PlayerJob, TeamStyle } from "./TeamStyle";
import { HairlineMeter, More, Panel, SegmentedTabs } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";

type Side = "bench" | "style" | "jobs";

const CORNER_LABELS: Record<CornerRoutine, string> = {
  mixed: "Mixed delivery",
  near_post: "Near-post flick",
  far_post: "Far-post overload",
  short: "Short routine",
};

export function TacticsScreen() {
  const career = useGameStore((s) => s.career);
  const setFormation = useGameStore((s) => s.setFormation);
  const updateClubTacticsPatch = useGameStore((s) => s.updateClubTacticsPatch);
  const pickBestXI = useGameStore((s) => s.pickBestXI);
  const swapSquadPlayers = useGameStore((s) => s.swapSquadPlayers);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);

  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [side, setSide] = useState<Side>("bench");
  const [roleTargetId, setRoleTargetId] = useState<string>("");

  const playersById = useMemo(
    () => new Map((career?.database.players ?? []).map((p) => [p.id, p])),
    [career],
  );

  if (!career) return null;
  const rawTactics = career.tacticsByClubId[career.userClubId];
  if (!rawTactics) return null;

  const tactics = normalizeTactics(rawTactics);
  const familiarity = getFormationFamiliarity(tactics);
  const userClub = career.database.clubs.find((c) => c.id === career.userClubId);
  const clubPrimary = userClub?.colors.primary ?? "#17201b";

  const formDef = FORMATIONS[tactics.formation];
  const slots = formDef.slots;
  const coords = formDef.coords;

  const squad = career.database.players.filter((p) => p.clubId === career.userClubId);
  const inMatchday = new Set([...tactics.lineup, ...tactics.bench]);
  const reserves = squad
    .filter((p) => !inMatchday.has(p.id))
    .sort((a, b) => calculatePlayerOverall(b) - calculatePlayerOverall(a));

  const handlePlayerTap = (playerId: string) => {
    if (!swapSourceId) {
      setSwapSourceId(playerId);
      if (tactics.lineup.includes(playerId)) setRoleTargetId(playerId);
      if (side === "style") setSide("bench");
      return;
    }
    if (swapSourceId === playerId) {
      setSwapSourceId(null);
      return;
    }
    swapSquadPlayers(swapSourceId, playerId);
    setSwapSourceId(null);
  };

  const handleDropOnPlayer = (targetPlayerId: string) => {
    if (draggingId && draggingId !== targetPlayerId) {
      swapSquadPlayers(draggingId, targetPlayerId);
    }
    setDraggingId(null);
    setDragOverId(null);
  };

  const activeRolePlayerId =
    roleTargetId && tactics.lineup.includes(roleTargetId)
      ? roleTargetId
      : tactics.lineup[1] ?? tactics.lineup[0] ?? "";
  const selected = swapSourceId ? playersById.get(swapSourceId) : undefined;
  const missing = tactics.lineup
    .map((id) => ({ p: playersById.get(id), a: getPlayerAvailability(career.playerStateById[id], career.currentDate) }))
    .filter((x) => x.p && !x.a.available);
  const stretched = tactics.lineup.filter((id, i) => {
    const p = playersById.get(id);
    return p && getPositionFit(p, slots[i]) < 0.84;
  }).length;

  const benchRow = (player: Player) => {
    const pid = player.id;
    const out = getPlayerAvailability(career.playerStateById[pid], career.currentDate);
    const fit = readFitness(career.playerStateById[pid]?.fitness ?? 100);
    const isSelected = pid === swapSourceId;
    return (
      <li
        key={pid}
        draggable
        onDragStart={() => setDraggingId(pid)}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverId(pid);
        }}
        onDrop={(e) => {
          e.preventDefault();
          handleDropOnPlayer(pid);
        }}
        className={`flex items-center rounded-lg ${isSelected || dragOverId === pid ? "bg-[var(--accent)] text-[var(--accent-contrast)]" : "hover:bg-[var(--surface-2)]"}`}
      >
        <button
          type="button"
          aria-pressed={isSelected}
          onClick={() => handlePlayerTap(pid)}
          className="flex min-h-[50px] min-w-0 flex-1 items-center gap-3 px-3 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{playerName(player)}</span>
            <span className={`block text-xs ${isSelected ? "" : out.available ? "text-[var(--muted)]" : "text-[var(--danger)]"}`}>
              {out.available
                ? `${POSITION_NAMES[player.positions.primary]}${fit.tone === "good" ? "" : `, ${fit.label.toLowerCase()}`}`
                : out.detail}
            </span>
          </span>
          <span className="text-base font-bold tabular-nums">{calculatePlayerOverall(player)}</span>
        </button>
      </li>
    );
  };

  const starterOpts = tactics.lineup.map((id, i) => ({
    id,
    label: `${playerName(playersById.get(id))} (${slots[i]})`,
  }));
  const fieldCls = "mt-1 min-h-[42px] w-full bg-[var(--surface-2)] px-3 text-sm text-[var(--foreground)]";

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="mb-2 flex gap-2">
          <select
            aria-label="Formation"
            value={tactics.formation}
            onChange={(e) => setFormation(e.target.value as FormationId)}
            className="min-h-[44px] min-w-0 flex-1 bg-[var(--surface)] px-3 text-sm font-semibold"
          >
            {FORMATION_IDS.map((fId) => (
              <option key={fId} value={fId}>
                {FORMATIONS[fId].label}
              </option>
            ))}
          </select>
          <Button
            kind="primary"
            onClick={() => {
              setSwapSourceId(null);
              pickBestXI();
            }}
          >
            Pick for me
          </Button>
        </div>

        <div className="mb-3 flex items-center gap-3 rounded-lg bg-[var(--surface)] px-3 py-2 text-xs">
          <span className="shrink-0 font-semibold text-[var(--muted)]">Tactical Familiarity</span>
          <div className="flex-1">
            <HairlineMeter value={familiarity} tone="auto" />
          </div>
          <span className="shrink-0 font-bold tabular-nums">{familiarity}%</span>
        </div>

        <div
              className="relative aspect-[4/5] w-full touch-manipulation overflow-hidden rounded-xl bg-[#2c6b45]"
              aria-label="Your team on the pitch"
              role="group"
            >
              <svg viewBox="0 0 80 100" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <rect key={i} x={0} y={i * 20} width={80} height={10} fill="#ffffff" fillOpacity="0.035" />
                ))}
                <g fill="none" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="0.35">
                  <rect x="3" y="3" width="74" height="94" />
                  <path d="M3 50H77M20 3V18H60V3M20 97V82H60V97M31 3V8.5H49V3M31 97V91.5H49V97" />
                  <circle cx="40" cy="50" r="9" />
                  <path d="M33 18a9 9 0 0014 0M33 82a9 9 0 0114 0" />
                </g>
              </svg>

              {/* 11 Interactive Player Nodes (attacking bottom -> top on vertical board) */}
              {slots.map((slotPos, idx) => {
                const pid = tactics.lineup[idx];
                const player = pid ? playersById.get(pid) : undefined;
                const coord = coords[idx] ?? { x: 50, y: 50 };
                // Map engine coords (x: 0 own goal -> 100 opp goal) to vertical board, clamped so GK/ST badges never clip
                const leftPct = Math.max(10, Math.min(90, coord.y));
                // Outfield rows are squeezed upwards a little so the keeper's badge has room of its own.
                const topPct = idx === 0 ? 90 : Math.max(9, 7 + (93 - coord.x) * 0.88);
                const fit = player ? getPositionFit(player, slotPos) : 0;
                const roleOvr = player ? calculatePlayerOverall(player, slotPos) : 0;
                const ps = pid ? career.playerStateById[pid] : undefined;
                const fitness = Math.round(ps?.fitness ?? 100);
                const out = getPlayerAvailability(ps, career.currentDate);
                const trouble = !out.available ? out.short : fitness < 80 ? "Tired" : fit < 0.84 ? `Not a ${slotPos}` : null;
                const isSelected = pid === swapSourceId;
                const isDragOver = pid === dragOverId;
                const isCaptain = pid === tactics.captainId;

                return (
                  <button
                    key={`${slotPos}-${idx}`}
                    type="button"
                    draggable={Boolean(pid)}
                    onDragStart={() => pid && setDraggingId(pid)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (pid) setDragOverId(pid);
                    }}
                    onDragLeave={() => setDragOverId(null)}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (pid) handleDropOnPlayer(pid);
                    }}
                    onDragEnd={() => {
                      setDraggingId(null);
                      setDragOverId(null);
                    }}
                    onClick={() => pid && handlePlayerTap(pid)}
                    aria-pressed={isSelected}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      transform: "translate(-50%, -50%)",
                    }}
                    aria-label={player ? `${playerName(player)}, ${slotPos}, ability ${roleOvr}${out.available ? "" : `. ${out.detail}`}` : slotPos}
                    className={`absolute flex w-[23%] min-w-[44px] flex-col items-center focus-visible:!outline-white ${isSelected || isDragOver ? "z-20" : "z-10"}`}
                  >
                    <span
                      className={`relative flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold tabular-nums shadow-md sm:h-11 sm:w-11 ${isSelected || isDragOver ? "ring-[3px] ring-white" : ""}`}
                      style={{ backgroundColor: idx === 0 ? "#f0c419" : clubPrimary, color: inkOn(idx === 0 ? "#f0c419" : clubPrimary) }}
                    >
                      {roleOvr}
                      {isCaptain && (
                        <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[9px] font-black text-black">
                          C
                        </span>
                      )}
                    </span>
                    <span className="mt-1 max-w-full truncate text-xs font-semibold text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.7)]">
                      {player ? player.lastName : slotPos}
                    </span>
                    {(trouble || selected) && (
                      <span className={`rounded px-1.5 text-[12px] font-semibold ${trouble ? "bg-white text-[#a3231b]" : "text-white"}`}>
                        {trouble ?? slotPos}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
        <p className="mt-2 min-h-[20px] text-sm text-[var(--muted)]" aria-live="polite">
          {selected ? (
            <>
              <strong className="text-[var(--foreground)]">{playerName(selected)}</strong> is picked up. Tap who to swap with.
            </>
          ) : missing.length > 0 ? (
            <span className="text-[var(--danger)]">
              {missing.map(({ p, a }) => `${p!.lastName} cannot play. ${a.detail}`).join(" ")}
            </span>
          ) : stretched > 0 ? (
            `${stretched} ${stretched === 1 ? "player is" : "players are"} out of position and will play worse.`
          ) : (
            "Everyone is in a position that suits them."
          )}
        </p>
        {selected && (
          <div className="mt-2 flex gap-2">
            <Button onClick={() => setSwapSourceId(null)}>Cancel</Button>
            <Button onClick={() => setSelectedPlayerId(selected.id)}>About {selected.lastName}</Button>
          </div>
        )}
      </div>

      <Panel className="min-w-0 px-4 pb-4 pt-1 sm:px-5">
        <SegmentedTabs
          ariaLabel="Team settings"
          value={side}
          onChange={setSide}
          items={[
            { id: "bench", label: "Bench" },
            { id: "style", label: "Style of play" },
            { id: "jobs", label: "Roles & Set Pieces" },
          ]}
        />
        <div className="pt-4">
          {side === "bench" && (
            <>
              <ul className="-mx-3">
                {tactics.bench.map((id) => {
                  const p = playersById.get(id);
                  return p ? benchRow(p) : null;
                })}
              </ul>
              <More label="Everyone else" note={`${reserves.length} players`} className="mt-1 border-t border-[var(--border)] pt-1">
                <ul className="-mx-3">{reserves.map(benchRow)}</ul>
              </More>
            </>
          )}
          {side === "style" && <TeamStyle tactics={tactics} onPatch={updateClubTacticsPatch} />}
          {side === "jobs" && (
            <div className="space-y-5">
              <PlayerJob
                players={tactics.lineup.map((id, i) => ({
                  id,
                  slot: slots[i],
                  label: `${playerName(playersById.get(id))}, ${POSITION_NAMES[slots[i]].toLowerCase()}`,
                }))}
                playerId={activeRolePlayerId}
                onPick={setRoleTargetId}
                tactics={tactics}
                onPatch={updateClubTacticsPatch}
              />

              <More label="Captain & Set Pieces" note={CORNER_LABELS[tactics.cornerRoutine ?? "mixed"]} className="border-t border-[var(--border)] pt-2">
                <div className="space-y-3 pt-2">
                  <label className="block text-xs font-semibold">
                    Club Captain
                    <select
                      value={tactics.captainId ?? ""}
                      onChange={(e) => updateClubTacticsPatch({ captainId: e.target.value })}
                      className={fieldCls}
                    >
                      {starterOpts.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-semibold">
                    Penalty Taker
                    <select
                      value={tactics.setPieceTakers?.penalty ?? ""}
                      onChange={(e) => updateClubTacticsPatch({ setPieceTakers: { penalty: e.target.value } })}
                      className={fieldCls}
                    >
                      {starterOpts.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-semibold">
                    Free Kick Taker
                    <select
                      value={tactics.setPieceTakers?.freeKick ?? ""}
                      onChange={(e) => updateClubTacticsPatch({ setPieceTakers: { freeKick: e.target.value } })}
                      className={fieldCls}
                    >
                      {starterOpts.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-semibold">
                    Corner Taker
                    <select
                      value={tactics.setPieceTakers?.corners ?? ""}
                      onChange={(e) => updateClubTacticsPatch({ setPieceTakers: { corners: e.target.value } })}
                      className={fieldCls}
                    >
                      {starterOpts.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-semibold">
                    Corner Routine
                    <select
                      value={tactics.cornerRoutine ?? "mixed"}
                      onChange={(e) => updateClubTacticsPatch({ cornerRoutine: e.target.value as CornerRoutine })}
                      className={fieldCls}
                    >
                      {CORNER_ROUTINES.map((r) => (
                        <option key={r} value={r}>{CORNER_LABELS[r]}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </More>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
