"use client";

import { useMemo, useState } from "react";
import {
  DEFENSIVE_LINES,
  FORMATION_IDS,
  FORMATIONS,
  MENTALITIES,
  PASSING_STYLES,
  PLAYER_INSTRUCTIONS,
  PRESSING_LEVELS,
  TACTICAL_TRADE_OFFS,
  TEMPO_LEVELS,
  WIDTH_LEVELS,
  calculatePlayerOverall,
  getPlayerAvailability,
  getPositionFit,
  normalizeTactics,
  type FormationId,
  type Mentality,
  type PlayerInstruction,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TONE_TEXT, readFitness } from "@/ui/readings";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { TermHint } from "./TermHint";

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

export function TacticsScreen() {
  const career = useGameStore((s) => s.career);
  const setFormation = useGameStore((s) => s.setFormation);
  const setMentality = useGameStore((s) => s.setMentality);
  const updateClubTacticsPatch = useGameStore((s) => s.updateClubTacticsPatch);
  const pickBestXI = useGameStore((s) => s.pickBestXI);
  const swapSquadPlayers = useGameStore((s) => s.swapSquadPlayers);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);

  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [roleTargetId, setRoleTargetId] = useState<string>("");

  const playersById = useMemo(
    () => new Map((career?.database.players ?? []).map((p) => [p.id, p])),
    [career],
  );

  if (!career) return null;
  const rawTactics = career.tacticsByClubId[career.userClubId];
  if (!rawTactics) return null;

  const tactics = normalizeTactics(rawTactics);
  const userClub = career.database.clubs.find((c) => c.id === career.userClubId);
  const clubPrimary = userClub?.colors.primary ?? "#00E5A0";
  const clubSecondary = userClub?.colors.secondary ?? "#FFFFFF";

  const formDef = FORMATIONS[tactics.formation];
  const slots = formDef.slots;
  const coords = formDef.coords;

  const squad = career.database.players.filter((p) => p.clubId === career.userClubId);
  const inMatchday = new Set([...tactics.lineup, ...tactics.bench]);
  const reserves = squad
    .filter((p) => !inMatchday.has(p.id))
    .sort((a, b) => calculatePlayerOverall(b) - calculatePlayerOverall(a));

  const avgXiOvr =
    tactics.lineup.length > 0
      ? Math.round(
          tactics.lineup.reduce((sum, pid, idx) => {
            const p = playersById.get(pid);
            return sum + (p ? calculatePlayerOverall(p, slots[idx]) : 50);
          }, 0) / tactics.lineup.length,
        )
      : 0;

  const handlePlayerTap = (playerId: string) => {
    if (!swapSourceId) {
      setSwapSourceId(playerId);
      if (tactics.lineup.includes(playerId)) setRoleTargetId(playerId);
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
  const activeRolePlayer = activeRolePlayerId ? playersById.get(activeRolePlayerId) : undefined;
  const currentInstruction: PlayerInstruction =
    tactics.playerInstructions[activeRolePlayerId] ?? "balanced";

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <Panel accentColor={clubPrimary}>
        <SectionBar
          title={`Your team, ${tactics.formation}`}
          subtitle={
            swapSourceId
              ? `${playersById.get(swapSourceId)?.lastName ?? "Player"} selected. Now tap who to swap with.`
              : `Tap two players to swap them, or drag. The number is how good each is in that position (average ${avgXiOvr}).`
          }
          right={
            <>
              {swapSourceId && (
                <button
                  type="button"
                  onClick={() => setSwapSourceId(null)}
                  className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSwapSourceId(null);
                  pickBestXI();
                }}
                className="min-h-[44px] bg-[var(--accent)] px-4 text-xs font-extrabold text-[var(--accent-contrast)] hover:brightness-110"
              >
                Pick the best team
              </button>
            </>
          }
        />

        {/* Interactive Pitch + Tactical Instructions Grid */}
        <div className="grid gap-4 p-4 lg:grid-cols-12">
          {/* Interactive 2D Drag-and-Drop Pitch Board */}
          <div className="min-w-0 lg:col-span-7">
            <div
              className="relative aspect-[4/5] w-full overflow-hidden border border-[var(--border)] bg-[#145231] sm:aspect-[16/11]"
              aria-label="Interactive tactics pitch board"
            >
              {/* Pitch SVG lines */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                {Array.from({ length: 10 }).map((_, i) => (
                  <rect
                    key={i}
                    x={i * 10}
                    y={0}
                    width={10}
                    height={100}
                    fill={i % 2 === 0 ? "#165936" : "#1B663E"}
                  />
                ))}
                <rect x="2" y="2" width="96" height="96" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.6" />
                <line x1="2" y1="50" x2="98" y2="50" stroke="rgba(255,255,255,0.4)" strokeWidth="0.6" />
                <circle cx="50" cy="50" r="10" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="0.6" />
                <rect x="24" y="2" width="52" height="16" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.6" />
                <rect x="24" y="82" width="52" height="16" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.6" />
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
                const injured = !out.available;
                const isSelected = pid === swapSourceId;
                const isDragOver = pid === dragOverId;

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
                    title={
                      out.available
                        ? fit >= 0.99
                          ? "Natural position"
                          : fit >= 0.84
                            ? "Can play here, slightly weaker"
                            : "Out of position, much weaker"
                        : out.detail
                    }
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      transform: "translate(-50%, -50%)",
                    }}
                    className={`group absolute flex min-h-[44px] min-w-[44px] flex-col items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      isSelected || isDragOver ? "z-20 scale-110" : "z-10"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-black shadow-md transition ${
                        isSelected || isDragOver
                          ? "ring-2 ring-[#00E5A0] ring-offset-1 ring-offset-[#0B0E14]"
                          : ""
                      }`}
                      style={{
                        backgroundColor: idx === 0 ? "#FACC15" : clubPrimary,
                        borderColor: injured ? "#F43F5E" : idx === 0 ? "#0B0E14" : clubSecondary,
                        color: idx === 0 ? "#0B0E14" : "#FFFFFF",
                      }}
                    >
                      {roleOvr}
                    </span>
                    <span className="mt-0.5 max-w-[74px] truncate bg-[#0B0E14]/90 px-1.5 py-0.5 text-[11px] font-bold text-white">
                      {player ? player.lastName : slotPos}
                    </span>
                    <span className="flex items-center gap-1 bg-[#0B0E14]/80 px-1 text-[11px]">
                      <span
                        className={
                          fit >= 0.99
                            ? "text-[#00E5A0]"
                            : fit >= 0.84
                              ? "text-[#FBBF24]"
                              : "text-[#FF8FA3]"
                        }
                      >
                        {slotPos}
                      </span>
                      <span className={injured || fitness < 68 ? "text-[#FF8FA3]" : "text-slate-300"}>
                        {injured ? out.short : `${fitness}%`}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {(() => {
              const missing = tactics.lineup
                .map((id) => ({ p: playersById.get(id), a: getPlayerAvailability(career.playerStateById[id], career.currentDate) }))
                .filter((x) => x.p && !x.a.available);
              return missing.length > 0 ? (
                <ul className="mt-2 space-y-1 border-l-4 border-[var(--danger)] bg-[var(--surface-2)] px-3 py-2 text-[13px]">
                  {missing.map(({ p, a }) => (
                    <li key={p!.id}>
                      <strong>{p!.lastName}</strong> cannot play. <span className="text-[var(--muted)]">{a.detail}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-[var(--muted)]">
                  Position colours: green is natural, yellow is a stretch, red is out of position.
                </p>
              );
            })()}
          </div>

          {/* Right Column: Team Instructions */}
          <div className="space-y-3.5 text-xs lg:col-span-5">
            <div>
              <label
                htmlFor="tactics-formation"
                className="block text-xs font-semibold text-[var(--muted)]"
              >
                Formation
              </label>
              <select
                id="tactics-formation"
                value={tactics.formation}
                onChange={(e) => setFormation(e.target.value as FormationId)}
                className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold"
              >
                {FORMATION_IDS.map((fId) => (
                  <option key={fId} value={fId}>
                    {FORMATIONS[fId].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--muted)]">
                  <TermHint termKey="Mentality" />
                </span>
                <span className="text-[11px] text-[var(--accent)]">
                  {TACTICAL_TRADE_OFFS.mentality[tactics.mentality].label}
                </span>
              </div>
              <div className="mt-1 grid grid-cols-5 border border-[var(--border)]">
                {MENTALITIES.map((m, idx) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMentality(m as Mentality)}
                    className={`min-h-[44px] px-1 text-[11px] font-bold ${
                      tactics.mentality === m
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {["Defend deep", "Careful", "Balanced", "Attack", "All out"][idx]}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-[var(--muted)]">
                {TACTICAL_TRADE_OFFS.mentality[tactics.mentality].upside}.{" "}
                <span className="text-[var(--warning)]">Price:</span>{" "}
                {lower(TACTICAL_TRADE_OFFS.mentality[tactics.mentality].downside)}.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--muted)]">
                  <TermHint termKey="Pressing" label="Pressing" />
                </span>
                <span className="text-[11px] text-[var(--accent)]">
                  {TACTICAL_TRADE_OFFS.pressing[tactics.pressing].label}
                </span>
              </div>
              <div className="mt-1 grid grid-cols-4 border border-[var(--border)]">
                {PRESSING_LEVELS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => updateClubTacticsPatch({ pressing: p })}
                    className={`min-h-[44px] px-1 text-[11px] font-bold capitalize ${
                      tactics.pressing === p
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {{ low: "Sit off", balanced: "Balanced", high: "High", gegenpress: "Non-stop" }[p]}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-[var(--muted)]">
                {TACTICAL_TRADE_OFFS.pressing[tactics.pressing].upside}.{" "}
                <span className="text-[var(--warning)]">Price:</span>{" "}
                {lower(TACTICAL_TRADE_OFFS.pressing[tactics.pressing].downside)}.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <span className="block text-xs font-semibold text-[var(--muted)]">
                  <TermHint termKey="Tempo" />
                </span>
                <div className="mt-1 grid grid-cols-3 border border-[var(--border)]">
                  {TEMPO_LEVELS.map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => updateClubTacticsPatch({ tempo: tp })}
                      className={`min-h-[44px] px-1 text-[11px] font-bold capitalize ${
                        tactics.tempo === tp
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "bg-[var(--surface-2)] text-[var(--muted)]"
                      }`}
                    >
                      {tp}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[var(--muted)]">
                  {TACTICAL_TRADE_OFFS.tempo[tactics.tempo].upside}. <span className="text-[var(--warning)]">Price:</span>{" "}
                  {lower(TACTICAL_TRADE_OFFS.tempo[tactics.tempo].downside)}.
                </p>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[var(--muted)]">
                  <TermHint termKey="Width" />
                </span>
                <div className="mt-1 grid grid-cols-3 border border-[var(--border)]">
                  {WIDTH_LEVELS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => updateClubTacticsPatch({ width: w })}
                      className={`min-h-[44px] px-1 text-[11px] font-bold capitalize ${
                        tactics.width === w
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "bg-[var(--surface-2)] text-[var(--muted)]"
                      }`}
                    >
                      {w === "balanced" ? "Normal" : w}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[var(--muted)]">
                  {TACTICAL_TRADE_OFFS.width[tactics.width].upside}. <span className="text-[var(--warning)]">Price:</span>{" "}
                  {lower(TACTICAL_TRADE_OFFS.width[tactics.width].downside)}.
                </p>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[var(--muted)]">
                  <TermHint termKey="DefensiveLine" label="Back line" />
                </span>
                <div className="mt-1 grid grid-cols-3 border border-[var(--border)]">
                  {DEFENSIVE_LINES.map((dl) => (
                    <button
                      key={dl}
                      type="button"
                      onClick={() => updateClubTacticsPatch({ defensiveLine: dl })}
                      className={`min-h-[44px] px-1 text-[11px] font-bold capitalize ${
                        tactics.defensiveLine === dl
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "bg-[var(--surface-2)] text-[var(--muted)]"
                      }`}
                    >
                      {dl === "standard" ? "Normal" : dl}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[var(--muted)]">
                  {TACTICAL_TRADE_OFFS.defensiveLine[tactics.defensiveLine].upside}. <span className="text-[var(--warning)]">Price:</span>{" "}
                  {lower(TACTICAL_TRADE_OFFS.defensiveLine[tactics.defensiveLine].downside)}.
                </p>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[var(--muted)]">
                  <TermHint termKey="PassingStyle" label="Passing" />
                </span>
                <div className="mt-1 grid grid-cols-3 border border-[var(--border)]">
                  {PASSING_STYLES.map((ps) => (
                    <button
                      key={ps}
                      type="button"
                      onClick={() => updateClubTacticsPatch({ passingStyle: ps })}
                      className={`min-h-[44px] px-1 text-[11px] font-bold capitalize ${
                        tactics.passingStyle === ps
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "bg-[var(--surface-2)] text-[var(--muted)]"
                      }`}
                    >
                      {ps}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[var(--muted)]">
                  {TACTICAL_TRADE_OFFS.passingStyle[tactics.passingStyle].upside}. <span className="text-[var(--warning)]">Price:</span>{" "}
                  {lower(TACTICAL_TRADE_OFFS.passingStyle[tactics.passingStyle].downside)}.
                </p>
              </div>
            </div>

            {/* Individual Player Instruction */}
            <div className="border-t border-[var(--border)] pt-3">
              <p className="text-xs font-semibold text-[var(--muted)]">
                One player, one job
              </p>
              <select
                aria-label="Select starter for instruction"
                value={activeRolePlayerId}
                onChange={(e) => setRoleTargetId(e.target.value)}
                className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-semibold"
              >
                {tactics.lineup.map((pid, idx) => {
                  const p = playersById.get(pid);
                  return (
                    <option key={pid} value={pid}>
                      {slots[idx]}, {p ? `${p.firstName} ${p.lastName}` : pid}
                    </option>
                  );
                })}
              </select>
              {activeRolePlayer && (
                <div className="mt-1.5 grid grid-cols-3 gap-1">
                  {PLAYER_INSTRUCTIONS.map((instr) => {
                    const active = currentInstruction === instr;
                    return (
                      <button
                        key={instr}
                        type="button"
                        onClick={() =>
                          updateClubTacticsPatch({
                            playerInstruction: { playerId: activeRolePlayerId, instruction: instr },
                          })
                        }
                        className={`min-h-[44px] border px-1.5 text-[11px] font-bold ${
                          active
                            ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]"
                            : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]"
                        }`}
                      >
                        {TACTICAL_TRADE_OFFS.playerInstructions[instr].label}
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="mt-1.5 text-[11px] leading-snug text-[var(--muted)]">
                {TACTICAL_TRADE_OFFS.playerInstructions[currentInstruction].upside}. <span className="text-[var(--warning)]">Price:</span>{" "}
                {lower(TACTICAL_TRADE_OFFS.playerInstructions[currentInstruction].downside)}.
              </p>
            </div>
          </div>
        </div>
      </Panel>

      {/* Bench & Reserves Drag/Tap Swap Lists */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-6">
          <SectionBar
            title={`Bench (${tactics.bench.length} of 7)`}
            subtitle="You can bring on five of them during a match."
          />
          <ul className="divide-y divide-[var(--border)]">
            {tactics.bench.map((pid) => {
              const player = playersById.get(pid);
              if (!player) return null;
              const isSelected = pid === swapSourceId;
              const ovr = calculatePlayerOverall(player);
              const fit = Math.round(career.playerStateById[pid]?.fitness ?? 100);
              const out = getPlayerAvailability(career.playerStateById[pid], career.currentDate);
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
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-xs ${
                    isSelected || dragOverId === pid
                      ? "bg-[var(--accent)]/15"
                      : "hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handlePlayerTap(pid)}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="w-9 shrink-0 border border-[var(--border)] bg-[var(--surface-2)] py-0.5 text-center text-[11px] font-bold text-[var(--accent)]">
                      {player.positions.primary}
                    </span>
                    <span className="truncate font-semibold">
                      {player.firstName} {player.lastName}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums ">
                    <span title={out.detail} className={`text-[11px] ${out.available ? TONE_TEXT[readFitness(fit).tone] : "text-[var(--danger)]"}`}>
                      {out.available ? readFitness(fit).label : out.short}
                    </span>
                    <span className="w-7 text-right font-extrabold">{ovr}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedPlayerId(player.id)}
                      className="min-h-[44px] border border-[var(--border)] px-2 text-[11px] font-bold hover:border-[var(--accent)]"
                    >
                      Info
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel className="lg:col-span-6">
          <SectionBar title={`Not in the squad (${reserves.length})`} subtitle="Tap one, then tap who they replace." />
          <ul className="max-h-80 divide-y divide-[var(--border)] overflow-y-auto">
            {reserves.map((player) => {
              const isSelected = player.id === swapSourceId;
              const ovr = calculatePlayerOverall(player);
              const out = getPlayerAvailability(career.playerStateById[player.id], career.currentDate);
              return (
                <li
                  key={player.id}
                  draggable
                  onDragStart={() => setDraggingId(player.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverId(player.id);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropOnPlayer(player.id);
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-1.5 text-xs ${
                    isSelected || dragOverId === player.id
                      ? "bg-[var(--accent)]/15"
                      : "hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handlePlayerTap(player.id)}
                    className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="w-9 shrink-0 text-[11px] font-bold text-[var(--muted)]">
                      {player.positions.primary}
                    </span>
                    <span className="truncate font-medium">
                      {player.firstName} {player.lastName}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums ">
                    {!out.available && (
                      <span title={out.detail} className="text-[11px] font-bold text-[var(--danger)]">{out.short}</span>
                    )}
                    <span className="w-7 text-right font-bold">{ovr}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedPlayerId(player.id)}
                      className="min-h-[44px] border border-[var(--border)] px-2 text-[11px] font-bold hover:border-[var(--accent)]"
                    >
                      Info
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
