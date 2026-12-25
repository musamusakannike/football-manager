"use client";

import { useState } from "react";
import {
  calculatePlayerOverall,
  derivePlayerPersonality,
  derivePlayerTraits,
  getAgeOnDate,
  getPlayerAvailability,
  PERSONALITY_LABELS,
  playerName,
  TRAIT_DEFINITIONS,
  YELLOWS_PER_BAN,
  type CoreAttributeKey,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { POSITION_NAMES, TONE_TEXT, formatDate, formatMoney, readFitness, readMorale, readOverall, readRatings, readSharpness } from "@/ui/readings";
import { PlayerBust } from "./assets/ModularArt";
import { BidSheet } from "./BidSheet";
import { PlayerRadarChart } from "./ui/AnalyticsCharts";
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

  const [tab, setTab] = useState<"now" | "skills" | "history" | "deal">("now");
  const [comparePlayerId, setComparePlayerId] = useState<string>("");
  const [bidding, setBidding] = useState(false);

  if (!career || !selectedPlayerId) return null;

  const player = career.database.players.find((p) => p.id === selectedPlayerId);
  if (!player) return null;

  const isOwnPlayer = player.clubId === career.userClubId;
  const inMatch = Boolean(career.liveMatch);
  const isShortlisted = career.transfers.shortlistPlayerIds.includes(player.id);
  const scoutReport = career.transfers.scoutReportsByPlayerId[player.id];
  const isMasked = Boolean(career.transfers.fogOfWar) && !isOwnPlayer && !scoutReport?.attributesRevealed;
  const club = career.database.clubs.find((c) => c.id === player.clubId);
  const pState = career.playerStateById[player.id];
  const ovr = calculatePlayerOverall(player);
  const age = getAgeOnDate(player.dateOfBirth, career.currentDate);
  const availability = getPlayerAvailability(pState, career.currentDate);
  const form = readRatings(pState?.recentRatings ?? []);
  const promise = career.pulse.promises.find((p) => p.playerId === player.id);
  const leaving = career.pulse.leavingPlayerIds.includes(player.id);
  const fitness = Math.round(pState?.fitness ?? 100);
  const traits = derivePlayerTraits(player);
  const personality = derivePlayerPersonality(player);

  const compareCandidates = career.database.players
    .filter(
      (p) =>
        p.id !== player.id &&
        (p.clubId === career.userClubId || career.transfers.shortlistPlayerIds.includes(p.id)) &&
        (!career.transfers.fogOfWar ||
          p.clubId === career.userClubId ||
          career.transfers.scoutReportsByPlayerId[p.id]?.attributesRevealed),
    )
    .sort((a, b) => calculatePlayerOverall(b) - calculatePlayerOverall(a))
    .slice(0, 40);
  const comparePlayer = comparePlayerId
    ? career.database.players.find((p) => p.id === comparePlayerId) ?? null
    : null;

  const close = () => setSelectedPlayerId(null);
  const readings = [
    {
      label: <TermHint termKey="OVR" label="Ability" />,
      word: isMasked ? { label: "Unscouted", tone: "ok" as const } : readOverall(ovr),
      num: isMasked
        ? scoutReport
          ? `Est. ${scoutReport.estimatedOvrMin}–${scoutReport.estimatedOvrMax}`
          : "Send a scout to reveal"
        : (player.potential ?? 0) > ovr
          ? `${ovr}, could reach ${player.potential}`
          : `${ovr}, at full potential`,
    },
    { label: <TermHint termKey="Fitness" />, word: readFitness(fitness), num: `${fitness}%` },
    { label: <TermHint termKey="Morale" label="Mood" />, word: readMorale(pState?.morale ?? 70), num: `${Math.round(pState?.morale ?? 70)} of 100` },
    { label: <TermHint termKey="Sharpness" />, word: readSharpness(pState?.sharpness ?? 70), num: `${Math.round(pState?.sharpness ?? 70)} of 100` },
  ];

  const careerHistory = pState?.careerHistory ?? [];

  return (
    <Sheet
      title={playerName(player)}
      onClose={close}
      width="sm:max-w-lg"
      header={
        <div className="flex min-w-0 items-center gap-4">
          <div className="relative shrink-0">
            <PlayerBust
              playerId={player.id}
              primary={player.positions.primary === "GK" ? "#FACC15" : club?.colors.primary}
              secondary={player.positions.primary === "GK" ? "#091326" : club?.colors.secondary}
              size={72}
              className="rounded-2xl border-[#345388]"
            />
            {!isMasked && (
              <span className="display absolute -bottom-1.5 -right-1.5 flex h-7 min-w-7 items-center justify-center rounded-lg border-2 border-[#091326] bg-[#FACC15] px-1.5 text-sm tabular-nums text-[#091326] shadow">
                {ovr}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <h2 className="display text-2xl sm:text-3xl">{playerName(player)}</h2>
            <p className="mt-1 text-sm font-semibold text-[var(--muted)]">
              {POSITION_NAMES[player.positions.primary]}, {age} · {club?.name ?? "No club"}
            </p>
            <p className="mt-0.5 text-xs font-medium text-[var(--muted)]">
              Personality: <span className="font-bold text-[var(--foreground)]">{PERSONALITY_LABELS[personality]}</span>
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
          { id: "history", label: "History" },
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

            {traits.length > 0 && !isMasked && (
              <div className="mt-4 border-t border-[var(--border)] pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Playstyle traits</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {traits.map((t) => (
                    <span
                      key={t}
                      title={TRAIT_DEFINITIONS[t].description}
                      className="rounded bg-[var(--surface-2)] px-2 py-1 text-xs font-semibold text-[var(--foreground)]"
                    >
                      {TRAIT_DEFINITIONS[t].label}
                    </span>
                  ))}
                </div>
              </div>
            )}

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
          isMasked ? (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-5 text-center">
              <p className="text-sm font-semibold">Attributes hidden by Fog-of-War</p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Send a scout to evaluate {playerName(player)} and uncover their exact technical, physical, and mental ratings.
              </p>
              <Button kind="primary" onClick={() => scoutPlayerAction(player.id)} className="mt-4">
                Send Scout
              </Button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">Attribute Radar</span>
                  <select
                    aria-label="Compare with another player"
                    value={comparePlayerId}
                    onChange={(e) => setComparePlayerId(e.target.value)}
                    className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--foreground)]"
                  >
                    <option value="">Compare with...</option>
                    {compareCandidates.map((cand) => (
                      <option key={cand.id} value={cand.id}>
                        {playerName(cand)} ({cand.positions.primary}, {calculatePlayerOverall(cand)})
                      </option>
                    ))}
                  </select>
                </div>
                <PlayerRadarChart player={player} comparePlayer={comparePlayer} size={200} />
                {comparePlayer && (
                  <p className="mt-1 text-center text-xs text-[var(--muted)]">
                    <span className="font-semibold text-emerald-500">{playerName(player)}</span> vs{" "}
                    <span className="font-semibold text-amber-500">{playerName(comparePlayer)}</span>
                  </p>
                )}
              </div>

              <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
                {ATTRIBUTE_GROUPS.map((group) => (
                  <section key={group.title}>
                    <h3 className="text-sm font-bold">{group.title}</h3>
                    <ul className="mt-2 space-y-2.5">
                      {group.keys.map((key) => {
                        const val = player.attributes?.[key] ?? 0;
                        const cmpVal = comparePlayer?.attributes?.[key];
                        const diff = typeof cmpVal === "number" ? val - cmpVal : null;
                        return (
                          <li key={key} className="grid grid-cols-[6.5rem_1fr_3.2rem] items-center gap-2 text-xs">
                            <span className="capitalize text-[var(--muted)]">{key}</span>
                            <HairlineMeter value={val} />
                            <span className="text-right font-semibold tabular-nums">
                              {val}
                              {diff !== null && diff !== 0 && (
                                <span className={`ml-1 text-[10px] ${diff > 0 ? "text-emerald-500" : "text-amber-500"}`}>
                                  {diff > 0 ? `+${diff}` : diff}
                                </span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </div>
          )
        )}

        {tab === "history" && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--muted)]">Season-by-season career statistics.</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                    <th className="py-1.5 pr-2 font-semibold">Season</th>
                    <th className="py-1.5 pr-2 font-semibold">Club</th>
                    <th className="py-1.5 px-1.5 text-right font-semibold">Apps</th>
                    <th className="py-1.5 px-1.5 text-right font-semibold">G</th>
                    <th className="py-1.5 px-1.5 text-right font-semibold">A</th>
                    <th className="py-1.5 pl-1.5 text-right font-semibold">Avg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {pState && pState.seasonStats.appearances > 0 && (
                    <tr className="font-semibold">
                      <td className="py-2 pr-2">{career.season}/{String((career.season + 1) % 100).padStart(2, "0")}</td>
                      <td className="py-2 pr-2">{club?.name ?? "Free Agent"}</td>
                      <td className="py-2 px-1.5 text-right">{pState.seasonStats.appearances}</td>
                      <td className="py-2 px-1.5 text-right">{pState.seasonStats.goals}</td>
                      <td className="py-2 px-1.5 text-right">{pState.seasonStats.assists}</td>
                      <td className="py-2 pl-1.5 text-right">
                        {(pState.seasonStats.ratingSum / pState.seasonStats.appearances).toFixed(2)}
                      </td>
                    </tr>
                  )}
                  {[...careerHistory].reverse().map((row, i) => (
                    <tr key={`${row.season}-${i}`}>
                      <td className="py-2 pr-2">{row.season}/{String((row.season + 1) % 100).padStart(2, "0")}</td>
                      <td className="py-2 pr-2">{row.clubName}</td>
                      <td className="py-2 px-1.5 text-right">{row.appearances}</td>
                      <td className="py-2 px-1.5 text-right">{row.goals}</td>
                      <td className="py-2 px-1.5 text-right">{row.assists}</td>
                      <td className="py-2 pl-1.5 text-right">{row.avgRating.toFixed(2)}</td>
                    </tr>
                  ))}
                  {careerHistory.length === 0 && (!pState || pState.seasonStats.appearances === 0) && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-[var(--muted)]">
                        No senior appearances logged yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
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
              <div className="space-y-1.5 text-sm leading-relaxed">
                <p>
                  Ability {scoutReport.estimatedOvrMin}–{scoutReport.estimatedOvrMax}, could reach {scoutReport.estimatedPotMin}–
                  {scoutReport.estimatedPotMax}.{" "}
                  <strong>
                    Your scout says {{ sign: "sign them", monitor: "keep watching", pass: "look elsewhere" }[scoutReport.recommendation]}.
                  </strong>{" "}
                  {scoutReport.summary}
                </p>
                {scoutReport.estimatedAskingFeeEur != null && (
                  <p className="text-xs text-[var(--muted)]">
                    Estimated asking fee: <span className="font-semibold text-[var(--foreground)]">{formatMoney(scoutReport.estimatedAskingFeeEur)}</span>
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-[var(--muted)]">Not scouted yet. A report reveals attributes, asking price, and potential.</p>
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
            {player.clubId === null ? "Sign" : "Negotiate"}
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
