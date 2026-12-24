"use client";

import { useEffect, useState } from "react";
import { calculatePlayerOverall, getAgeOnDate, type CoreAttributeKey } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { ClubCrest, PlayerAvatar } from "./assets/ProceduralAssets";
import { HairlineMeter } from "./ui/BroadcastPrimitives";
import { ConfirmDialog } from "./ConfirmDialog";
import { TermHint } from "./TermHint";

const ATTRIBUTE_GROUPS: ReadonlyArray<{ title: string; keys: readonly CoreAttributeKey[] }> = [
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${player.firstName} ${player.lastName} profile`}
      onClick={() => setSelectedPlayerId(null)}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto border border-[var(--border-strong)] bg-[var(--surface)] p-4 sm:p-5"
        style={{ borderTopWidth: "3px", borderTopColor: club?.colors.primary ?? "var(--accent)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <PlayerAvatar
              playerId={player.id}
              primary={club?.colors.primary ?? "#00E5A0"}
              secondary={club?.colors.secondary ?? "#FFFFFF"}
              size={60}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[var(--accent-contrast)]">
                  {player.positions.primary}
                </span>
                {player.positions.secondary.map((pos) => (
                  <span
                    key={pos}
                    className="border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-bold"
                  >
                    {pos}
                  </span>
                ))}
                {(pState?.injuryDays ?? 0) > 0 && (
                  <span className="bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-400">
                    INJURED ({pState?.injuryDays}d)
                  </span>
                )}
              </div>
              <h2 className="mt-1 truncate text-lg font-black tracking-tight sm:text-xl">
                {player.displayName ?? `${player.firstName} ${player.lastName}`}
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
                {club && (
                  <ClubCrest
                    clubId={club.id}
                    shortName={club.shortName}
                    primary={club.colors.primary}
                    secondary={club.colors.secondary}
                    reputation={club.reputation}
                    size={16}
                  />
                )}
                <span>{club?.name ?? "Free Agent"}</span>
                <span>· {nation?.name ?? player.nationId} · Age {age} · {player.preferredFoot} foot</span>
                {player.heightCm && <span>· {player.heightCm} cm</span>}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSelectedPlayerId(null)}
            className="min-h-[44px] shrink-0 border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold hover:border-[var(--accent)]"
          >
            Close
          </button>
        </div>

        {/* Telemetry Strip */}
        <div className="mt-4 grid grid-cols-3 gap-px border border-[var(--border)] bg-[var(--border)] text-center sm:grid-cols-6">
          {[
            { label: <TermHint termKey="OVR" />, val: ovr, accent: true },
            { label: <TermHint termKey="POT" />, val: player.potential ?? "—" },
            { label: <TermHint termKey="Fitness" />, val: `${Math.round(pState?.fitness ?? 100)}%` },
            { label: <TermHint termKey="Morale" />, val: pState?.morale ?? 70 },
            { label: "Value", val: formatMoney(player.marketValueEur) },
            { label: <TermHint termKey="Wage" />, val: player.contract ? `${formatMoney(player.contract.weeklyWageEur)}/w` : "—" },
          ].map((m, idx) => (
            <div key={idx} className="bg-[var(--surface-2)] px-2 py-2.5">
              <p className="font-mono text-[10px] uppercase text-[var(--muted)]">{m.label}</p>
              <p className={`mt-0.5 font-mono text-sm font-black tabular-nums ${m.accent ? "text-[var(--accent)]" : ""}`}>
                {m.val}
              </p>
            </div>
          ))}
        </div>

        {/* Season Stats */}
        {pState && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 font-mono text-[11px]">
            <span className="uppercase text-[var(--muted)]">S{career.season} Stats</span>
            <div className="flex flex-wrap gap-3">
              <span>APPS <strong>{pState.seasonStats.appearances}</strong></span>
              <span>G <strong>{pState.seasonStats.goals}</strong></span>
              <span>A <strong>{pState.seasonStats.assists}</strong></span>
              <span>AVG <strong>{avgRating}</strong></span>
              {player.contract && <span>EXP <strong>{player.contract.expiresYear}</strong></span>}
            </div>
          </div>
        )}

        {/* 16 Core Attributes */}
        {player.attributes && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {ATTRIBUTE_GROUPS.map((group) => (
              <div key={group.title} className="border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <h3 className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--muted)]">
                  {group.title}
                </h3>
                <div className="mt-2 space-y-2">
                  {group.keys.map((key) => {
                    const val = player.attributes?.[key] ?? 0;
                    return (
                      <div key={key} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="capitalize text-[var(--muted)]">{key}</span>
                          <span className="font-mono font-bold tabular-nums">{val}</span>
                        </div>
                        <HairlineMeter value={val} tone={val >= 78 ? "accent" : val >= 58 ? "warning" : "danger"} />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Contract / Scouting Actions */}
        <div className="mt-4 border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs">
          {isOwnPlayer ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--muted)]">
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
                    className="min-h-[44px] bg-[var(--accent)] px-3.5 text-xs font-extrabold text-[var(--accent-contrast)]"
                  >
                    {showRenew ? "Hide Renewal" : "Renew Contract"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRelease(true)}
                    className="min-h-[44px] border border-rose-500/50 px-3 text-xs font-bold text-rose-400 hover:bg-rose-500/10"
                  >
                    Release
                  </button>
                </div>
              </div>

              {showRenew && (
                <div className="flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3">
                  <div>
                    <label className="block font-mono text-[10px] text-[var(--muted)]">Weekly Wage (€)</label>
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={renewWage}
                      onChange={(e) => setRenewWage(Math.max(1000, Number(e.target.value)))}
                      className="mt-1 min-h-[44px] w-32 border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] text-[var(--muted)]">Years</label>
                    <select
                      value={renewYears}
                      onChange={(e) => setRenewYears(Number(e.target.value))}
                      className="mt-1 min-h-[44px] border border-[var(--border)] bg-[var(--surface)] px-2.5"
                    >
                      {[1, 2, 3, 4, 5].map((y) => (
                        <option key={y} value={y}>{y} yr{y > 1 ? "s" : ""}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = renewContractAction(player.id, renewWage, renewYears);
                      if (res.ok) setShowRenew(false);
                    }}
                    className="min-h-[44px] bg-[var(--accent)] px-4 font-extrabold text-[var(--accent-contrast)]"
                  >
                    Offer Deal
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--muted)]">
                  Scouting Dossier
                </p>
                {scoutReport ? (
                  <p className="mt-1 text-[var(--foreground)]">
                    OVR {scoutReport.estimatedOvrMin}–{scoutReport.estimatedOvrMax} · POT{" "}
                    {scoutReport.estimatedPotMin}–{scoutReport.estimatedPotMax} ·{" "}
                    <strong className="uppercase text-[var(--accent)]">{scoutReport.recommendation}</strong> —{" "}
                    {scoutReport.summary}
                  </p>
                ) : (
                  <p className="mt-1 text-[var(--muted)]">No scout report filed yet.</p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => scoutPlayerAction(player.id)}
                  className="min-h-[44px] border border-[var(--border)] bg-[var(--surface)] px-3 font-bold hover:border-[var(--accent)]"
                >
                  {scoutReport ? "Re-Scout" : "Scout"}
                </button>
                <button
                  type="button"
                  onClick={() => toggleShortlistAction(player.id)}
                  className="min-h-[44px] bg-[var(--accent)] px-3.5 font-extrabold text-[var(--accent-contrast)]"
                >
                  {isShortlisted ? "Remove Watch" : "Shortlist"}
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
