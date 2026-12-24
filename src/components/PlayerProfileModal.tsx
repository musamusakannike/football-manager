"use client";

import { useEffect, useState } from "react";
import { calculatePlayerOverall, getAgeOnDate, getPlayerAvailability, YELLOWS_PER_BAN, type CoreAttributeKey } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TONE_TEXT, formatDate, formatMoney, readFitness, readMorale, readOverall, readRatings, readSharpness } from "@/ui/readings";
import { ClubCrest, PlayerAvatar } from "./assets/ProceduralAssets";
import { HairlineMeter } from "./ui/BroadcastPrimitives";
import { ConfirmDialog } from "./ConfirmDialog";
import { TermHint } from "./TermHint";

const ATTRIBUTE_GROUPS: ReadonlyArray<{ title: string; keys: readonly CoreAttributeKey[] }> = [
  { title: "Physical", keys: ["pace", "acceleration", "stamina", "strength"] },
  { title: "Technical", keys: ["passing", "dribbling", "shooting", "finishing", "heading"] },
  { title: "Defending and goalkeeping", keys: ["tackling", "marking", "goalkeeping"] },
  { title: "Mental", keys: ["vision", "positioning", "composure", "decisions"] },
];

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
  const availability = getPlayerAvailability(pState, career.currentDate);
  const form = readRatings(pState?.recentRatings ?? []);
  const promise = career.pulse.promises.find((p) => p.playerId === player.id);
  const leaving = career.pulse.leavingPlayerIds.includes(player.id);
  const fitness = Math.round(pState?.fitness ?? 100);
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
                <span className="bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-extrabold text-[var(--accent-contrast)]">
                  {player.positions.primary}
                </span>
                {player.positions.secondary.map((pos) => (
                  <span
                    key={pos}
                    className="border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[11px] font-bold"
                  >
                    {pos}
                  </span>
                ))}
                {!availability.available && (
                  <span className="bg-[var(--danger)]/20 px-1.5 py-0.5 text-[11px] font-bold text-[var(--danger)]">
                    {availability.short}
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
                <span>{nation?.name ?? player.nationId}, age {age}, {player.preferredFoot} foot</span>
                {player.heightCm && <span>{player.heightCm} cm</span>}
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

        {/* What the manager needs to know, in words first */}
        <div className="mt-4 grid grid-cols-2 gap-px border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
          {[
            { label: <TermHint termKey="OVR" label="Ability" />, word: readOverall(ovr), num: (player.potential ?? 0) > ovr ? `${ovr}, could reach ${player.potential}` : `${ovr}, at full potential` },
            { label: <TermHint termKey="Fitness" />, word: readFitness(fitness), num: `${fitness}%` },
            { label: <TermHint termKey="Morale" />, word: readMorale(pState?.morale ?? 70), num: `${Math.round(pState?.morale ?? 70)} of 100` },
            { label: <TermHint termKey="Sharpness" />, word: readSharpness(pState?.sharpness ?? 70), num: `${Math.round(pState?.sharpness ?? 70)} of 100` },
          ].map((m, idx) => (
            <div key={idx} className="bg-[var(--surface-2)] px-3 py-2.5">
              <p className="text-[11px] text-[var(--muted)]">{m.label}</p>
              <p className={`mt-0.5 text-sm font-extrabold ${TONE_TEXT[m.word.tone]}`}>{m.word.label}</p>
              <p className="text-[11px] tabular-nums text-[var(--muted)]">{m.num}</p>
            </div>
          ))}
        </div>

        <ul className="mt-3 space-y-1 text-[13px] leading-relaxed">
          <li className={availability.available ? "text-[var(--muted)]" : "font-semibold text-[var(--danger)]"}>
            {availability.detail}
            {availability.returnDate && ` Expected ${formatDate(availability.returnDate)}.`}
          </li>
          {form.average !== null && (
            <li className="text-[var(--muted)]">
              {form.label}: average rating {form.average.toFixed(1)} over the last {pState?.recentRatings.length} appearance
              {pState?.recentRatings.length === 1 ? "" : "s"}.
            </li>
          )}
          {(pState?.yellowsTowardBan ?? 0) > 0 && (
            <li className="text-[var(--muted)]">
              {pState!.yellowsTowardBan} of {YELLOWS_PER_BAN} yellow cards towards a one-match ban.
            </li>
          )}
          {(pState?.recurrenceRiskDays ?? 0) > 0 && availability.available && (
            <li className="text-[var(--warning)]">
              Just back from injury. More likely to break down again for {pState!.recurrenceRiskDays} more days.
            </li>
          )}
          {isOwnPlayer && promise && (
            <li className="text-[var(--warning)]">
              You promised a start within the next {promise.matchesLeft} match{promise.matchesLeft === 1 ? "" : "es"}.
            </li>
          )}
          {isOwnPlayer && leaving && (
            <li className="text-[var(--warning)]">Talks broke down. Leaves for free in the summer unless you agree a new deal.</li>
          )}
        </ul>

        {/* Season Stats */}
        {pState && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[11px]">
            <span className="text-[var(--muted)]">This season</span>
            <div className="flex flex-wrap gap-3">
              <span>Played <strong>{pState.seasonStats.appearances}</strong></span>
              <span>Goals <strong>{pState.seasonStats.goals}</strong></span>
              <span>Assists <strong>{pState.seasonStats.assists}</strong></span>
              <span>Rating <strong>{avgRating}</strong></span>
              
            </div>
          </div>
        )}

        {/* 16 Core Attributes */}
        {player.attributes && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {ATTRIBUTE_GROUPS.map((group) => (
              <div key={group.title} className="border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <h3 className="text-xs font-semibold text-[var(--muted)]">
                  {group.title}
                </h3>
                <div className="mt-2 space-y-2">
                  {group.keys.map((key) => {
                    const val = player.attributes?.[key] ?? 0;
                    return (
                      <div key={key} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="capitalize text-[var(--muted)]">{key}</span>
                          <span className="tabular-nums font-bold">{val}</span>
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
                <span className="text-xs font-semibold text-[var(--muted)]">
                  {player.contract
                    ? `Earns ${formatMoney(player.contract.weeklyWageEur)} a week until ${player.contract.expiresYear}. Worth ${formatMoney(player.marketValueEur)}.`
                    : `No contract. Worth ${formatMoney(player.marketValueEur)}.`}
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
                    {showRenew ? "Cancel" : "New contract"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRelease(true)}
                    className="min-h-[44px] border border-[var(--danger)]/50 px-3 text-xs font-bold text-[var(--danger)] hover:bg-[var(--danger)]/10"
                  >
                    Release
                  </button>
                </div>
              </div>

              {showRenew && (
                <div className="flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3">
                  <div>
                    <label className="block text-[11px] text-[var(--muted)]">Weekly Wage (€)</label>
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={renewWage}
                      onChange={(e) => setRenewWage(Math.max(1000, Number(e.target.value)))}
                      className="mt-1 min-h-[44px] w-32 border border-[var(--border)] bg-[var(--surface)] px-2.5 tabular-nums "
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[var(--muted)]">Years</label>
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
                    Offer this deal
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--muted)]">
                  Scout report
                </p>
                {scoutReport ? (
                  <p className="mt-1 text-[var(--foreground)]">
                    Ability {scoutReport.estimatedOvrMin}–{scoutReport.estimatedOvrMax}, could reach{" "}
                    {scoutReport.estimatedPotMin}–{scoutReport.estimatedPotMax}.{" "}
                    <strong className="capitalize text-[var(--accent)]">{scoutReport.recommendation}.</strong>{" "}
                    {scoutReport.summary}
                  </p>
                ) : (
                  <p className="mt-1 text-[var(--muted)]">Not scouted yet. A report shows ability and potential more precisely.</p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => scoutPlayerAction(player.id)}
                  className="min-h-[44px] border border-[var(--border)] bg-[var(--surface)] px-3 font-bold hover:border-[var(--accent)]"
                >
                  {scoutReport ? "Scout again" : "Scout"}
                </button>
                <button
                  type="button"
                  onClick={() => toggleShortlistAction(player.id)}
                  className="min-h-[44px] bg-[var(--accent)] px-3.5 font-extrabold text-[var(--accent-contrast)]"
                >
                  {isShortlisted ? "Stop watching" : "Watch"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmRelease}
        title="Let this player go?"
        message={`${player.firstName} ${player.lastName} leaves today for nothing. This cannot be undone.`}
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
