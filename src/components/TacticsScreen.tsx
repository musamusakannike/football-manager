"use client";

import { useMemo, useState } from "react";
import {
  FORMATION_IDS,
  FORMATIONS,
  MENTALITIES,
  calculatePlayerOverall,
  getPositionFit,
  type FormationId,
  type Mentality,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TermHint } from "./TermHint";

const MENTALITY_LABELS: Record<Mentality, string> = {
  very_defensive: "Very Defensive",
  defensive: "Defensive",
  balanced: "Balanced",
  attacking: "Attacking",
  very_attacking: "Very Attacking",
};

export function TacticsScreen() {
  const career = useGameStore((s) => s.career);
  const setFormation = useGameStore((s) => s.setFormation);
  const setMentality = useGameStore((s) => s.setMentality);
  const pickBestXI = useGameStore((s) => s.pickBestXI);
  const swapSquadPlayers = useGameStore((s) => s.swapSquadPlayers);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);

  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);

  const playersById = useMemo(
    () => new Map((career?.database.players ?? []).map((p) => [p.id, p])),
    [career],
  );

  if (!career) return null;

  const tactics = career.tacticsByClubId[career.userClubId];
  if (!tactics) return null;

  const slots = FORMATIONS[tactics.formation].slots;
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
      return;
    }
    if (swapSourceId === playerId) {
      setSwapSourceId(null);
      return;
    }
    swapSquadPlayers(swapSourceId, playerId);
    setSwapSourceId(null);
  };

  return (
    <div className="space-y-5">
      {/* Formation, Mentality, and Pick Best XI Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">Matchday Tactics</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Starting XI average{" "}
              <TermHint termKey="OVR" />:{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">{avgXiOvr}</strong>
              {swapSourceId ? " · Tap another player to swap positions" : " · Tap any two players to swap"}
            </p>
          </div>
          <div className="flex gap-2">
            {swapSourceId && (
              <button
                type="button"
                onClick={() => setSwapSourceId(null)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Cancel Swap
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSwapSourceId(null);
                pickBestXI();
              }}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-[0.98]"
            >
              Pick Best XI
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="formation-select"
              className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400"
            >
              Formation
            </label>
            <select
              id="formation-select"
              value={tactics.formation}
              onChange={(e) => setFormation(e.target.value as FormationId)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {FORMATION_IDS.map((fId) => (
                <option key={fId} value={fId}>
                  {FORMATIONS[fId].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="mentality-select"
              className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400"
            >
              <TermHint termKey="Mentality" />
            </label>
            <select
              id="mentality-select"
              value={tactics.mentality}
              onChange={(e) => setMentality(e.target.value as Mentality)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {MENTALITIES.map((m) => (
                <option key={m} value={m}>
                  {MENTALITY_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Starting XI */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Starting XI ({tactics.formation})
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              <TermHint termKey="Fit" label="Positional Fit" />
            </span>
          </div>

          <ul className="mt-3 space-y-1.5">
            {slots.map((slotPos, idx) => {
              const pid = tactics.lineup[idx];
              const player = pid ? playersById.get(pid) : undefined;
              const isSelected = pid === swapSourceId;
              const fit = player ? getPositionFit(player, slotPos) : 0;
              const roleOvr = player ? calculatePlayerOverall(player, slotPos) : 0;
              const fitness = Math.round(career.playerStateById[pid]?.fitness ?? 100);

              return (
                <li
                  key={`${slotPos}-${idx}`}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                    isSelected
                      ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/30 dark:bg-emerald-950/50"
                      : "border-slate-100 bg-slate-50/70 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => pid && handlePlayerTap(pid)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span className="w-9 shrink-0 rounded-md bg-emerald-600/15 py-1 text-center font-mono text-[11px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      {slotPos}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {player ? `${player.firstName} ${player.lastName}` : "Empty Slot"}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        {player ? `Natural: ${player.positions.primary} · ${fitness}% fit` : ""}
                      </span>
                    </span>
                  </button>

                  {player && (
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          fit >= 0.99
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : fit >= 0.84
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                        }`}
                      >
                        {Math.round(fit * 100)}%
                      </span>
                      <span className="w-7 text-right font-mono text-sm font-extrabold">
                        {roleOvr}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedPlayerId(player.id)}
                        className="rounded-md border border-slate-200 px-2 py-1 text-[10px] font-semibold hover:bg-slate-200 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        Info
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* Bench & Reserves */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Substitutes Bench ({tactics.bench.length}/7)
            </h3>
            <ul className="mt-3 space-y-1.5">
              {tactics.bench.map((pid) => {
                const player = playersById.get(pid);
                if (!player) return null;
                const isSelected = pid === swapSourceId;
                const ovr = calculatePlayerOverall(player);
                const fitness = Math.round(career.playerStateById[pid]?.fitness ?? 100);
                return (
                  <li
                    key={pid}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/30 dark:bg-emerald-950/50"
                        : "border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handlePlayerTap(pid)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="w-8 shrink-0 font-mono text-[11px] font-bold text-sky-600 dark:text-sky-400">
                        {player.positions.primary}
                      </span>
                      <span className="truncate text-xs font-semibold">
                        {player.firstName} {player.lastName}
                      </span>
                    </button>
                    <span className="text-[11px] text-slate-500">{fitness}%</span>
                    <span className="w-6 text-right font-mono text-xs font-bold">{ovr}</span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Reserves ({reserves.length})
            </h3>
            <ul className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {reserves.map((player) => {
                const isSelected = player.id === swapSourceId;
                const ovr = calculatePlayerOverall(player);
                return (
                  <li
                    key={player.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 ${
                      isSelected
                        ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-500/30 dark:bg-emerald-950/50"
                        : "border-slate-100 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handlePlayerTap(player.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="w-8 shrink-0 font-mono text-[11px] font-bold text-slate-500">
                        {player.positions.primary}
                      </span>
                      <span className="truncate text-xs font-medium">
                        {player.firstName} {player.lastName}
                      </span>
                    </button>
                    <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300">
                      {ovr}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
