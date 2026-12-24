"use client";

import { useEffect, useState } from "react";
import {
  calculatePlayerOverall,
  getAgeOnDate,
  type CoreAttributeKey,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { ConfirmDialog } from "./ConfirmDialog";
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
  const renewContractAction = useGameStore((s) => s.renewContractAction);
  const releasePlayerAction = useGameStore((s) => s.releasePlayerAction);
  const scoutPlayerAction = useGameStore((s) => s.scoutPlayerAction);
  const toggleShortlistAction = useGameStore((s) => s.toggleShortlistAction);

  const [showRenew, setShowRenew] = useState(false);
  const [renewWage, setRenewWage] = useState(15000);
  const [renewYears, setRenewYears] = useState(3);
  const [confirmRelease, setConfirmRelease] = useState(false);

  useEffect(() => {
    if (!selectedPlayerId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedPlayerId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedPlayerId, setSelectedPlayerId]);

  if (!career || !selectedPlayerId) return null;

  const player = career.database.players.find((p) => p.id === selectedPlayerId);
  if (!player) return null;

  const isOwnPlayer = player.clubId === career.userClubId;
  const isShortlisted = career.transfers.shortlistPlayerIds.includes(player.id);
  const scoutReport = career.transfers.scoutReportsByPlayerId[player.id];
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

        {/* Contract / Transfer Actions */}
        <div className="mt-5 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
          {isOwnPlayer ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Contract Management
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRenewWage(Math.round((player.contract?.weeklyWageEur ?? 10_000) * 1.1));
                      setRenewYears(3);
                      setShowRenew((v) => !v);
                    }}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    {showRenew ? "Hide Renewal" : "Renew Contract"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRelease(true)}
                    className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    Release Player
                  </button>
                </div>
              </div>

              {showRenew && (
                <div className="flex flex-wrap items-end gap-2 pt-1 text-xs">
                  <div>
                    <label className="block text-[11px] text-slate-500">New Weekly Wage (€)</label>
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={renewWage}
                      onChange={(e) => setRenewWage(Math.max(1000, Number(e.target.value)))}
                      className="mt-1 w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500">Years</label>
                    <select
                      value={renewYears}
                      onChange={(e) => setRenewYears(Number(e.target.value))}
                      className="mt-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                    >
                      {[1, 2, 3, 4, 5].map((y) => (
                        <option key={y} value={y}>
                          {y} yr{y > 1 ? "s" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = renewContractAction(player.id, renewWage, renewYears);
                      if (res.ok) setShowRenew(false);
                    }}
                    className="rounded-lg bg-slate-900 px-3.5 py-1.5 font-bold text-white hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                  >
                    Offer Contract
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-bold uppercase tracking-wide text-slate-500">Scouting</p>
                {scoutReport ? (
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                    Est. OVR {scoutReport.estimatedOvrMin}–{scoutReport.estimatedOvrMax} · POT{" "}
                    {scoutReport.estimatedPotMin}–{scoutReport.estimatedPotMax} ·{" "}
                    <strong className="uppercase">{scoutReport.recommendation}</strong> —{" "}
                    {scoutReport.summary}
                  </p>
                ) : (
                  <p className="mt-0.5 text-slate-500">No scout report yet.</p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => scoutPlayerAction(player.id)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {scoutReport ? "Re-Scout" : "Scout"}
                </button>
                <button
                  type="button"
                  onClick={() => toggleShortlistAction(player.id)}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                >
                  {isShortlisted ? "Remove from Shortlist" : "Add to Shortlist"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmRelease}
        title="Release Player to Free Agency?"
        message={`Release ${player.firstName} ${player.lastName} from your squad? This cannot be undone.`}
        confirmLabel="Release Player"
        destructive
        onConfirm={() => {
          setConfirmRelease(false);
          releasePlayerAction(player.id);
        }}
        onCancel={() => setConfirmRelease(false)}
      />
    </div>
  );
}
