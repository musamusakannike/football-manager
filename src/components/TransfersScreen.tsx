"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  getAgeOnDate,
  getClubWeeklyWageTotal,
  getPositionGroup,
  getTransferDeadline,
  playerName,
  type Player,
  type ScoutFocus,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { POSITION_NAMES, formatDate, formatMoney } from "@/ui/readings";
import { BidSheet } from "./BidSheet";
import { ConfirmDialog } from "./ConfirmDialog";
import { More, Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { StarIcon } from "./ui/Icons";

type PosFilter = "ALL" | "GK" | "DEF" | "MID" | "FWD";
const PAGE = 12;

export function TransfersScreen() {
  const career = useGameStore((s) => s.career);
  const view = useGameStore((s) => s.subTabs.transfers);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const scoutPlayerAction = useGameStore((s) => s.scoutPlayerAction);
  const toggleShortlistAction = useGameStore((s) => s.toggleShortlistAction);
  const respondOfferAction = useGameStore((s) => s.respondOfferAction);
  const walkAwayNegotiationAction = useGameStore((s) => s.walkAwayNegotiationAction);
  const exerciseLoanOptionAction = useGameStore((s) => s.exerciseLoanOptionAction);
  const startScoutAssignmentAction = useGameStore((s) => s.startScoutAssignmentAction);
  const toggleFogOfWarAction = useGameStore((s) => s.toggleFogOfWarAction);
  const go = useGameStore((s) => s.go);

  const [query, setQuery] = useState("");
  const [posFilter, setPosFilter] = useState<PosFilter>("ALL");
  const [freeOnly, setFreeOnly] = useState(false);
  const [scoutFocus, setScoutFocus] = useState<ScoutFocus>("wonderkids");
  const [scoutPos, setScoutPos] = useState<PosFilter>("ALL");
  // Opens on what the club can pay, so the first names shown are realistic.
  const [maxFeeM, setMaxFeeM] = useState(() =>
    Math.min(200, Math.max(1, Math.floor((career?.transfers.budgetsByClubId[career.userClubId]?.transferBudgetEur ?? 0) / 1_000_000))),
  );
  const [count, setCount] = useState(PAGE);
  const [bidTarget, setBidTarget] = useState<Player | null>(null);
  const [sellOfferId, setSellOfferId] = useState<string | null>(null);

  const clubsById = useMemo(() => new Map((career?.database.clubs ?? []).map((c) => [c.id, c])), [career]);
  const playersById = useMemo(() => new Map((career?.database.players ?? []).map((p) => [p.id, p])), [career]);

  const found = useMemo(() => {
    if (!career || view !== "market") return [];
    const q = query.trim().toLowerCase();
    return career.database.players
      .filter((p) => {
        if (p.clubId === career.userClubId) return false;
        if (freeOnly ? p.clubId !== null : (p.marketValueEur ?? 0) > maxFeeM * 1_000_000) return false;
        if (posFilter !== "ALL" && getPositionGroup(p.positions.primary) !== posFilter) return false;
        const clubName = p.clubId ? (clubsById.get(p.clubId)?.name ?? "") : "";
        return !q || `${p.firstName} ${p.lastName} ${clubName}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (b.marketValueEur ?? 0) - (a.marketValueEur ?? 0));
  }, [career, view, query, posFilter, freeOnly, maxFeeM, clubsById]);

  if (!career) return null;

  const deadline = getTransferDeadline(career.currentDate);
  const budget = career.transfers.budgetsByClubId[career.userClubId];
  const wageRoom = Math.max(0, (budget?.weeklyWageBudgetEur ?? 0) - getClubWeeklyWageTotal(career, career.userClubId));
  const reset = () => setCount(PAGE);
  const field = "min-h-[44px] bg-[var(--surface)] px-3 text-sm";

  const activeNegotiations = (career.transfers.negotiations ?? []).filter(
    (n) => n.stage === "club_talks" || n.stage === "personal_terms",
  );
  const preContracts = (career.transfers.preContracts ?? []).filter(
    (pc) => pc.toClubId === career.userClubId,
  );
  const incomingLoans = career.transfers.activeLoans.filter(
    (l) => l.loanClubId === career.userClubId,
  );
  const scoutAssignments = career.transfers.scoutAssignments ?? [];

  const money = (
    <p className="text-sm leading-relaxed">
      You can spend <strong>{formatMoney(budget?.transferBudgetEur ?? 0)}</strong>, with room for{" "}
      <strong>{formatMoney(wageRoom)}</strong> a week in wages.{" "}
      <span className="text-[var(--muted)]">
        {!deadline
          ? "The transfer window is closed, but you can still sign players without a club."
          : career.pulse.deadlineHour !== null
            ? `It is deadline day, ${career.pulse.deadlineHour}:00.`
            : `The window is open until ${formatDate(deadline)}.`}
      </span>
    </p>
  );

  const playerList = (players: Player[], empty: ReactNode) => (
    <>
      <Panel className="overflow-hidden">
        {players.length === 0 ? (
          <div className="p-5 text-sm text-[var(--muted)]">{empty}</div>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {players.slice(0, count).map((p) => {
              const club = p.clubId ? clubsById.get(p.clubId) : null;
              const report = career.transfers.scoutReportsByPlayerId[p.id];
              const watched = career.transfers.shortlistPlayerIds.includes(p.id);
              const openThread = activeNegotiations.find((t) => t.playerId === p.id);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 px-2 py-1.5 sm:flex-nowrap sm:px-3">
                  <button
                    type="button"
                    aria-pressed={watched}
                    aria-label={`Watch ${playerName(p)}`}
                    onClick={() => toggleShortlistAction(p.id)}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center hover:bg-[var(--surface-2)] ${watched ? "" : "text-[var(--muted)]"}`}
                  >
                    <StarIcon size={20} filled={watched} />
                  </button>
                  <button type="button" onClick={() => setSelectedPlayerId(p.id)} className="min-h-[52px] min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-semibold">{playerName(p)}</span>
                    <span className="block text-xs leading-snug text-[var(--muted)]">
                      {POSITION_NAMES[p.positions.primary]}, {getAgeOnDate(p.dateOfBirth, career.currentDate)}. {club?.name ?? "No club"}
                    </span>
                  </button>
                  <span className="w-24 shrink-0 text-right text-sm">
                    <span className="block font-semibold tabular-nums">{p.clubId === null ? "Free" : formatMoney(p.marketValueEur)}</span>
                    {report ? (
                      <span className="block text-xs tabular-nums text-[var(--muted)]">
                        OVR {report.estimatedOvrMin}–{report.estimatedOvrMax}
                      </span>
                    ) : career.transfers.fogOfWar ? (
                      <span className="block text-xs text-[var(--muted)]">Unscouted</span>
                    ) : null}
                  </span>
                  <span className="ml-14 flex gap-2 pb-1.5 sm:ml-0 sm:w-44 sm:justify-end sm:pb-0">
                    {!report && <Button onClick={() => scoutPlayerAction(p.id)}>Scout</Button>}
                    <Button onClick={() => setBidTarget(p)}>
                      {openThread ? "Resume" : p.clubId === null ? "Sign" : "Offer"}
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      {players.length > count && <Button onClick={() => setCount((n) => n + PAGE)}>Show more players</Button>}
    </>
  );

  const incoming = career.transfers.offers.filter((o) => o.status === "pending" && o.fromClubId === career.userClubId);
  const outgoing = career.transfers.offers.filter((o) => o.toClubId === career.userClubId);
  const done = career.transfers.completedTransfers;
  const nameOf = (id: string) => (playersById.has(id) ? playerName(playersById.get(id)) : "A former player");

  return (
    <div className="space-y-4">
      {(view === "market" || view === "shortlist") && money}

      {view === "market" && (
        <>
          <Panel className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold">Scouting Hub</h3>
                <p className="text-xs text-[var(--muted)]">
                  Dispatch scouts to uncover hidden gems, expiring contracts, or bargains.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={Boolean(career.transfers.fogOfWar)}
                  onChange={(e) => toggleFogOfWarAction(e.target.checked)}
                  className="h-4 w-4 accent-[var(--foreground)]"
                />
                Fog-of-War Scouting
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Scout focus"
                value={scoutFocus}
                onChange={(e) => setScoutFocus(e.target.value as ScoutFocus)}
                className={`${field} border border-[var(--border)]`}
              >
                <option value="wonderkids">Wonderkids (U22)</option>
                <option value="first_team">First-Team Ready</option>
                <option value="bargains">Value Bargains</option>
                <option value="expiring">Expiring Contracts</option>
              </select>
              <select
                aria-label="Scout position"
                value={scoutPos}
                onChange={(e) => setScoutPos(e.target.value as PosFilter)}
                className={`${field} border border-[var(--border)]`}
              >
                <option value="ALL">Any position</option>
                <option value="GK">GK</option>
                <option value="DEF">DEF</option>
                <option value="MID">MID</option>
                <option value="FWD">FWD</option>
              </select>
              <Button
                kind="primary"
                onClick={() =>
                  startScoutAssignmentAction({
                    focus: scoutFocus,
                    positionGroup: scoutPos === "ALL" ? undefined : scoutPos,
                  })
                }
              >
                Dispatch Scout
              </Button>
            </div>
            {scoutAssignments.length > 0 && (
              <div className="space-y-2 border-t border-[var(--border)] pt-2">
                {scoutAssignments.slice(-3).reverse().map((asgn) => (
                  <div key={asgn.id} className="text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold capitalize">
                        {asgn.focus.replace("_", " ")} {asgn.positionGroup ? `(${asgn.positionGroup})` : ""}
                      </span>
                      <span className="text-[var(--muted)]">
                        {asgn.status === "completed"
                          ? `Completed · ${asgn.foundPlayerIds.length} found`
                          : `Returns ${formatDate(asgn.completesDate)}`}
                      </span>
                    </div>
                    {asgn.foundPlayerIds.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {asgn.foundPlayerIds.map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => setSelectedPlayerId(pid)}
                            className="rounded bg-[var(--surface-2)] px-2 py-0.5 text-xs font-medium underline underline-offset-2"
                          >
                            {nameOf(pid)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <div>
            <div className="flex flex-wrap gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  reset();
                }}
                placeholder="Player or club"
                aria-label="Search by player or club"
                className={`${field} min-w-0 flex-1 basis-40`}
              />
              <select
                aria-label="Position"
                value={posFilter}
                onChange={(e) => {
                  setPosFilter(e.target.value as PosFilter);
                  reset();
                }}
                className={field}
              >
                <option value="ALL">Any position</option>
                <option value="GK">Goalkeepers</option>
                <option value="DEF">Defenders</option>
                <option value="MID">Midfielders</option>
                <option value="FWD">Attackers</option>
              </select>
            </div>
            <More label="Price" note={freeOnly ? "only players without a club" : `up to €${maxFeeM}M`}>
              <div className="flex flex-wrap items-center gap-x-8 gap-y-2 pb-1 text-sm">
                <label className="flex min-h-[44px] items-center gap-2">
                  <input type="checkbox" checked={freeOnly} onChange={(e) => { setFreeOnly(e.target.checked); reset(); }} className="h-5 w-5 accent-[var(--foreground)]" />
                  Only players without a club
                </label>
                {!freeOnly && (
                  <label className="flex min-h-[44px] flex-1 items-center gap-3">
                    <span className="w-28 shrink-0 tabular-nums">Up to €{maxFeeM}M</span>
                    <input type="range" min={1} max={200} value={maxFeeM} onChange={(e) => { setMaxFeeM(Number(e.target.value)); reset(); }} className="w-full max-w-xs accent-[var(--foreground)]" />
                  </label>
                )}
              </div>
            </More>
          </div>
          {playerList(
            found,
            <>
              <p>No players match. Try a higher price or a different position.</p>
              <Button
                onClick={() => {
                  setQuery("");
                  setPosFilter("ALL");
                  setFreeOnly(false);
                  setMaxFeeM(200);
                }}
                className="mt-3"
              >
                Clear the search
              </Button>
            </>,
          )}
        </>
      )}

      {view === "shortlist" &&
        playerList(
          career.transfers.shortlistPlayerIds.map((id) => playersById.get(id)).filter((p): p is Player => Boolean(p)),
          <>
            <p>You are not watching anyone. Tap the star next to a player to follow them here.</p>
            <Button onClick={() => go("transfers", "market")} className="mt-3">
              Find players
            </Button>
          </>,
        )}

      {view === "offers" && (
        <>
          {activeNegotiations.length > 0 && (
            <Panel className="overflow-hidden">
              <SectionBar title="Active negotiations" />
              <ul className="divide-y divide-[var(--border)]">
                {activeNegotiations.map((thread) => {
                  const target = playersById.get(thread.playerId);
                  return (
                    <li key={thread.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="text-sm font-bold">
                          {nameOf(thread.playerId)}{" "}
                          <span className="text-xs font-normal text-[var(--muted)]">
                            · {thread.stage === "club_talks" ? "Club talks" : "Personal terms"} · Patience {thread.patience}%
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--muted)]">
                          {thread.messages[thread.messages.length - 1]}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button onClick={() => walkAwayNegotiationAction(thread.id)}>Walk away</Button>
                        {target && (
                          <Button kind="primary" onClick={() => setBidTarget(target)}>
                            Open room
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}

          {preContracts.length > 0 && (
            <Panel className="overflow-hidden">
              <SectionBar title="Bosman pre-contracts agreed" />
              <ul className="divide-y divide-[var(--border)]">
                {preContracts.map((pc) => (
                  <li key={pc.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                    <span>
                      <strong>{nameOf(pc.playerId)}</strong> · {formatMoney(pc.agreedWageEur)}/wk ({pc.years}yr)
                    </span>
                    <span className="text-xs text-[var(--muted)]">Arrives {pc.effectiveSeason}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {incomingLoans.length > 0 && (
            <Panel className="overflow-hidden">
              <SectionBar title="Active loans in your squad" />
              <ul className="divide-y divide-[var(--border)]">
                {incomingLoans.map((loan) => (
                  <li key={loan.playerId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                    <span>
                      <strong>{nameOf(loan.playerId)}</strong>{" "}
                      <span className="text-xs text-[var(--muted)]">
                        from {clubsById.get(loan.parentClubId)?.name ?? "parent club"}
                        {loan.optionToBuyEur ? ` · Buy option ${formatMoney(loan.optionToBuyEur)}` : ""}
                        {loan.obligationToBuy ? " (Obligation)" : ""}
                      </span>
                    </span>
                    {loan.optionToBuyEur && !loan.obligationToBuy && (
                      <Button kind="primary" onClick={() => exerciseLoanOptionAction(loan.playerId)}>
                        Trigger Buy Option
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel className="overflow-hidden">
            <SectionBar title="For your players" />
            {incoming.length === 0 ? (
              <p className="px-4 pb-5 text-sm text-[var(--muted)] sm:px-5">No bids at the moment. Players in good form attract them.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {incoming.map((off) => {
                  const p = playersById.get(off.playerId);
                  const worth = p?.marketValueEur ?? 0;
                  const verdict = off.feeEur >= worth * 1.1 ? "A very good price" : off.feeEur >= worth * 0.95 ? "A fair price" : "Below the market price";
                  const starter = career.tacticsByClubId[career.userClubId]?.lineup.includes(off.playerId);
                  return (
                    <li key={off.id} className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
                      <div className="min-w-0 flex-1 basis-60">
                        <p className="text-sm">
                          <strong>{clubsById.get(off.toClubId)?.name}</strong> offer <strong>{formatMoney(off.feeEur)}</strong> for{" "}
                          <button type="button" onClick={() => setSelectedPlayerId(off.playerId)} className="font-bold underline underline-offset-4">
                            {nameOf(off.playerId)}
                          </button>
                        </p>
                        <p className="mt-1 text-xs text-[var(--muted)]">
                          {verdict}; worth about {formatMoney(worth)}.{starter && " One of your starters."}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button onClick={() => respondOfferAction(off.id, false)}>Turn down</Button>
                        <Button kind="primary" onClick={() => setSellOfferId(off.id)}>
                          Sell
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <Panel className="overflow-hidden">
            <SectionBar title="Your bids" />
            {outgoing.length === 0 ? (
              <p className="px-4 pb-5 text-sm text-[var(--muted)] sm:px-5">You have not made a bid yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {outgoing.slice(0, 12).map((off) => (
                  <li key={off.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                    <span className="min-w-0">
                      <span className="block font-semibold">{nameOf(off.playerId)}</span>
                      <span className="block text-xs text-[var(--muted)]">
                        {off.type === "loan" ? "Loan, " : ""}
                        {formatMoney(off.feeEur)}
                        {off.reason ? `. ${off.reason}` : ""}
                      </span>
                    </span>
                    <span className={`shrink-0 font-semibold capitalize ${off.status === "completed" ? "text-[var(--good)]" : "text-[var(--muted)]"}`}>
                      {off.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}

      {view === "history" && (
        <>
          <Panel className="overflow-hidden">
            {done.length === 0 ? (
              <p className="p-5 text-sm text-[var(--muted)]">Nobody has moved yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {done.slice(0, count).map((tr) => (
                  <li key={tr.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
                    <span className="min-w-0">
                      <span className="block font-semibold">{tr.playerName}</span>
                      <span className="block text-xs text-[var(--muted)]">
                        {tr.fromClubName} to {tr.toClubName}, {formatDate(tr.date)}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {tr.feeEur === 0 ? "Free" : formatMoney(tr.feeEur)}
                      {tr.type === "loan" && <span className="block text-right text-xs font-normal text-[var(--muted)]">Loan</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {done.length > count && <Button onClick={() => setCount((n) => n + PAGE)}>Show older deals</Button>}
        </>
      )}

      {bidTarget && <BidSheet player={bidTarget} onClose={() => setBidTarget(null)} />}

      <ConfirmDialog
        open={Boolean(sellOfferId)}
        title="Sell this player?"
        message="The player leaves today and the fee goes into your transfer budget. Selling one of your best five players upsets the squad."
        confirmLabel="Sell"
        onConfirm={() => {
          if (sellOfferId) respondOfferAction(sellOfferId, true);
          setSellOfferId(null);
        }}
        onCancel={() => setSellOfferId(null)}
      />
    </div>
  );
}
