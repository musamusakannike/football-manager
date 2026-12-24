"use client";

import { useState } from "react";
import { calculatePlayerOverall, getAgeOnDate, getPlayerAvailability, playerName, YELLOWS_PER_BAN, type CoreAttributeKey } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { POSITION_NAMES, TONE_TEXT, formatDate, formatMoney, readFitness, readMorale, readOverall, readRatings, readSharpness } from "@/ui/readings";
import { PlayerAvatar } from "./assets/ProceduralAssets";
import { BidSheet } from "./BidSheet";
import { HairlineMeter, SegmentedTabs } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { Sheet } from "./ui/Sheet";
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

  const [renewWage, setRenewWage] = useState(() => {
    const current = career?.database.players.find((p) => p.id === selectedPlayerId)?.contract?.weeklyWageEur;
    return Math.round((current ?? 10_000) * 1.1);
  });
  const [renewYears, setRenewYears] = useState(3);
  const [confirmRelease, setConfirmRelease] = useState(false);

  const [tab, setTab] = useState<"now" | "skills" | "deal">("now");
  const [bidding, setBidding] = useState(false);

  if (!career || !selectedPlayerId) return null;

  const player = career.database.players.find((p) => p.id === selectedPlayerId);
  if (!player) return null;

  const isOwnPlayer = player.clubId === career.userClubId;
  const inMatch = Boolean(career.liveMatch);
  const isShortlisted = career.transfers.shortlistPlayerIds.includes(player.id);
  const scoutReport = career.transfers.scoutReportsByPlayerId[player.id];
  const club = career.database.clubs.find((c) => c.id === player.clubId);
  const pState = career.playerStateById[player.id];
  const ovr = calculatePlayerOverall(player);
  const age = getAgeOnDate(player.dateOfBirth, career.currentDate);
  const availability = getPlayerAvailability(pState, career.currentDate);
  const form = readRatings(pState?.recentRatings ?? []);
  const promise = career.pulse.promises.find((p) => p.playerId === player.id);
  const leaving = career.pulse.leavingPlayerIds.includes(player.id);
  const fitness = Math.round(pState?.fitness ?? 100);

  const close = () => setSelectedPlayerId(null);
  const readings = [
    {
      label: <TermHint termKey="OVR" label="Ability" />,
      word: readOverall(ovr),
      num: (player.potential ?? 0) > ovr ? `${ovr}, could reach ${player.potential}` : `${ovr}, at full potential`,
    },
    { label: <TermHint termKey="Fitness" />, word: readFitness(fitness), num: `${fitness}%` },
    { label: <TermHint termKey="Morale" label="Mood" />, word: readMorale(pState?.morale ?? 70), num: `${Math.round(pState?.morale ?? 70)} of 100` },
    { label: <TermHint termKey="Sharpness" />, word: readSharpness(pState?.sharpness ?? 70), num: `${Math.round(pState?.sharpness ?? 70)} of 100` },
  ];

  return (
    <Sheet
      title={playerName(player)}
      onClose={close}
      width="sm:max-w-lg"
      header={
        <div className="flex min-w-0 items-center gap-4">
          <PlayerAvatar playerId={player.id} primary={club?.colors.primary} secondary={club?.colors.secondary} size={64} />
          <div className="min-w-0">
            <h2 className="display text-xl sm:text-2xl">{playerName(player)}</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {POSITION_NAMES[player.positions.primary]}, {age}. {club?.name ?? "No club"}
            </p>
          </div>
        </div>
      }
    >
      <SegmentedTabs
        ariaLabel="About this player"
        value={tab}
        onChange={setTab}
        items={[
          { id: "now", label: "Now" },
          ...(player.attributes ? [{ id: "skills" as const, label: "Skills" }] : []),
          { id: "deal", label: isOwnPlayer ? "Contract" : "Scouting" },
        ]}
      />

      <div className="min-h-72 pt-4">
        {tab === "now" && (
          <>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          {readings.map((m, idx) => (
            <div key={idx}>
              <dt className="text-xs text-[var(--muted)]">{m.label}</dt>
              <dd className={`text-base font-bold ${TONE_TEXT[m.word.tone]}`}>{m.word.label}</dd>
              <dd className="text-xs tabular-nums text-[var(--muted)]">{m.num}</dd>
            </div>
          ))}
        </dl>

        <ul className="mt-5 space-y-1 border-t border-[var(--border)] pt-4 text-sm leading-relaxed">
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

        {pState && pState.seasonStats.appearances > 0 && (
          <p className="mt-1 text-sm text-[var(--muted)]">
            This season: {pState.seasonStats.appearances} played, {pState.seasonStats.goals} goals, {pState.seasonStats.assists} assists,
            average rating {(pState.seasonStats.ratingSum / pState.seasonStats.appearances).toFixed(1)}.
          </p>
        )}
          </>
        )}

        {tab === "skills" && player.attributes && (
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {ATTRIBUTE_GROUPS.map((group) => (
              <section key={group.title}>
                <h3 className="text-sm font-bold">{group.title}</h3>
                <ul className="mt-2 space-y-2.5">
                  {group.keys.map((key) => {
                    const val = player.attributes?.[key] ?? 0;
                    return (
                      <li key={key} className="grid grid-cols-[6.5rem_1fr_1.75rem] items-center gap-2 text-xs">
                        <span className="capitalize text-[var(--muted)]">{key}</span>
                        <HairlineMeter value={val} />
                        <span className="text-right font-semibold tabular-nums">{val}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}

        {tab === "deal" && isOwnPlayer && (
          <>
            <p className="text-sm leading-relaxed">
              {player.contract
                ? `Earns ${formatMoney(player.contract.weeklyWageEur)} a week until ${player.contract.expiresYear}.`
                : "Has no contract."}{" "}
              Worth about {formatMoney(player.marketValueEur)}.
            </p>
            <h3 className="mt-6 text-sm font-bold">Offer a new contract</h3>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--muted)]">
                Wage a week in euros
                <input
                  type="number"
                  inputMode="numeric"
                  min={1000}
                  value={renewWage}
                  onChange={(e) => setRenewWage(Math.max(0, Number(e.target.value)))}
                  className="mt-1 min-h-[48px] w-full bg-[var(--surface-2)] px-3 text-base tabular-nums text-[var(--foreground)]"
                />
              </label>
              <label className="text-xs text-[var(--muted)]">
                Length
                <select
                  value={renewYears}
                  onChange={(e) => setRenewYears(Number(e.target.value))}
                  className="mt-1 min-h-[48px] w-full bg-[var(--surface-2)] px-3 text-base text-[var(--foreground)]"
                >
                  {[1, 2, 3, 4, 5].map((y) => (
                    <option key={y} value={y}>
                      {y} year{y > 1 ? "s" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Button kind="primary" disabled={inMatch} onClick={() => renewContractAction(player.id, renewWage, renewYears)} className="mt-3 w-full">
              Offer this contract
            </Button>
            <Button kind="danger" disabled={inMatch} onClick={() => setConfirmRelease(true)} className="mt-2 w-full">
              Let the player go
            </Button>
          </>
        )}

        {tab === "deal" && !isOwnPlayer && (
          <>
            {scoutReport ? (
              <p className="text-sm leading-relaxed">
                Ability {scoutReport.estimatedOvrMin}–{scoutReport.estimatedOvrMax}, could reach {scoutReport.estimatedPotMin}–
                {scoutReport.estimatedPotMax}.{" "}
                <strong>
                  Your scout says {{ sign: "sign them", monitor: "keep watching", pass: "look elsewhere" }[scoutReport.recommendation]}.
                </strong>{" "}
                {scoutReport.summary}
              </p>
            ) : (
              <p className="text-sm text-[var(--muted)]">Not scouted yet. A report shows how good they are and could become.</p>
            )}
            <p className="mt-2 text-sm">Worth about {formatMoney(player.marketValueEur)}.</p>
            <Button onClick={() => scoutPlayerAction(player.id)} className="mt-4 w-full">
              {scoutReport ? "Scout again" : "Send a scout"}
            </Button>
          </>
        )}
      </div>

      {!isOwnPlayer && !inMatch && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => toggleShortlistAction(player.id)}>{isShortlisted ? "Stop watching" : "Watch"}</Button>
          <Button kind="primary" onClick={() => setBidding(true)}>
            {player.clubId === null ? "Sign" : "Make an offer"}
          </Button>
        </div>
      )}
      {bidding && <BidSheet player={player} onClose={() => setBidding(false)} />}

      <ConfirmDialog
        open={confirmRelease}
        title="Let this player go?"
        message={`${player.firstName} ${player.lastName} leaves today for nothing. This cannot be undone.`}
        confirmLabel="Let them go"
        destructive
        onConfirm={() => {
          setConfirmRelease(false);
          releasePlayerAction(player.id);
        }}
        onCancel={() => setConfirmRelease(false)}
      />
    </Sheet>
  );
}
