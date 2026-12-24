"use client";

import { useMemo, useState } from "react";
import {
  calculatePlayerOverall,
  getAgeOnDate,
  getClubWeeklyWageTotal,
  getPositionGroup,
  getTransferDeadline,
  isTransferWindowOpen,
  type Player,
  type TransferDealType,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatDate, formatMoney } from "@/ui/readings";
import { Panel, SectionBar, SegmentedTabs } from "./ui/BroadcastPrimitives";
import { ConfirmDialog } from "./ConfirmDialog";
import { TermHint } from "./TermHint";

type TransfersSubTab = "market" | "shortlist" | "offers" | "history";
type PosFilter = "ALL" | "GK" | "DEF" | "MID" | "FWD";

export function TransfersScreen() {
  const career = useGameStore((s) => s.career);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const scoutPlayerAction = useGameStore((s) => s.scoutPlayerAction);
  const toggleShortlistAction = useGameStore((s) => s.toggleShortlistAction);
  const submitBidAction = useGameStore((s) => s.submitBidAction);
  const respondOfferAction = useGameStore((s) => s.respondOfferAction);

  const [subTab, setSubTab] = useState<TransfersSubTab>(() => useGameStore.getState().marketView);
  const [query, setQuery] = useState("");
  const [posFilter, setPosFilter] = useState<PosFilter>("ALL");
  const [freeAgentsOnly, setFreeAgentsOnly] = useState(false);
  const [maxFeeM, setMaxFeeM] = useState<number>(100);

  const [bidTarget, setBidTarget] = useState<Player | null>(null);
  const [dealType, setDealType] = useState<TransferDealType>("transfer");
  const [feeInput, setFeeInput] = useState<number>(0);
  const [wageInput, setWageInput] = useState<number>(15000);
  const [yearsInput, setYearsInput] = useState<number>(3);
  const [loanWageShare, setLoanWageShare] = useState<number>(70);
  const [bidFeedback, setBidFeedback] = useState<string | null>(null);
  const [confirmAcceptOfferId, setConfirmAcceptOfferId] = useState<string | null>(null);

  const clubsById = useMemo(
    () => new Map((career?.database.clubs ?? []).map((c) => [c.id, c])),
    [career],
  );
  const playersById = useMemo(
    () => new Map((career?.database.players ?? []).map((p) => [p.id, p])),
    [career],
  );

  const marketPlayers = useMemo(() => {
    if (!career) return [];
    const q = query.trim().toLowerCase();
    const maxEur = maxFeeM * 1_000_000;

    return career.database.players
      .filter((p) => {
        if (p.clubId === career.userClubId) return false;
        if (freeAgentsOnly && p.clubId !== null) return false;
        if (posFilter !== "ALL" && getPositionGroup(p.positions.primary) !== posFilter) return false;
        if (!freeAgentsOnly && (p.marketValueEur ?? 0) > maxEur) return false;
        if (q) {
          const clubName = p.clubId ? (clubsById.get(p.clubId)?.name ?? "") : "free agent";
          const hay = `${p.firstName} ${p.lastName} ${p.positions.primary} ${clubName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.marketValueEur ?? 0) - (a.marketValueEur ?? 0))
      .slice(0, 60);
  }, [career, query, posFilter, freeAgentsOnly, maxFeeM, clubsById]);

  if (!career) return null;

  const deadline = getTransferDeadline(career.currentDate);
  const windowOpen = isTransferWindowOpen(career.currentDate);
  const budget = career.transfers.budgetsByClubId[career.userClubId] ?? {
    transferBudgetEur: 0,
    weeklyWageBudgetEur: 0,
  };
  const weeklyWageUsed = getClubWeeklyWageTotal(career, career.userClubId);
  const weeklyWageFree = Math.max(0, budget.weeklyWageBudgetEur - weeklyWageUsed);

  const shortlistPlayers = career.transfers.shortlistPlayerIds
    .map((id) => playersById.get(id))
    .filter((p): p is Player => Boolean(p));

  const incomingOffers = career.transfers.offers.filter(
    (o) => o.status === "pending" && o.fromClubId === career.userClubId,
  );
  const outgoingOffers = career.transfers.offers.filter((o) => o.toClubId === career.userClubId);

  const openBidModal = (player: Player) => {
    setBidTarget(player);
    setDealType("transfer");
    setFeeInput(player.clubId === null ? 0 : Math.round(player.marketValueEur ?? 1_000_000));
    setWageInput(Math.round((player.contract?.weeklyWageEur ?? 10_000) * 1.1));
    setYearsInput(3);
    setLoanWageShare(70);
    setBidFeedback(null);
  };

  const handleSubmitBid = () => {
    if (!bidTarget) return;
    const res = submitBidAction({
      playerId: bidTarget.id,
      type: dealType,
      feeEur: feeInput,
      proposedWageEur: wageInput,
      proposedYears: yearsInput,
      loanWageSharePct: dealType === "loan" ? loanWageShare : undefined,
    });
    if (res.ok) {
      setBidTarget(null);
      setBidFeedback(null);
    } else {
      setBidFeedback(res.message);
    }
  };

  const renderPlayerList = (players: Player[]) =>
    players.length === 0 ? (
      <Panel className="p-6 text-center text-xs text-[var(--muted)]">
        <p className="font-semibold text-[var(--foreground)]">No players match your current filters.</p>
        <p className="mt-1">Try widening your maximum fee, clearing the search query, or unticking Without a club.</p>
        <button
          type="button"
          onClick={() => {
            setQuery("");
            setPosFilter("ALL");
            setFreeAgentsOnly(false);
            setMaxFeeM(150);
          }}
          className="mt-3 min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-4 text-xs font-bold text-[var(--foreground)] hover:border-[var(--accent)]"
        >
          Reset Filters
        </button>
      </Panel>
    ) : (
      <Panel>
        <ul className="divide-y divide-[var(--border)]">
          {players.map((player) => {
            const club = player.clubId ? clubsById.get(player.clubId) : null;
            const age = getAgeOnDate(player.dateOfBirth, career.currentDate);
            const report = career.transfers.scoutReportsByPlayerId[player.id];
            const isShortlisted = career.transfers.shortlistPlayerIds.includes(player.id);
          return (
            <li
              key={player.id}
              className="flex flex-col justify-between gap-2.5 px-3.5 py-3 text-xs sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--accent)]">
                    {player.positions.primary}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPlayerId(player.id)}
                    className="min-h-[44px] truncate text-left text-sm font-bold hover:text-[var(--accent)]"
                  >
                    {player.firstName} {player.lastName}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  {club ? club.name : "Free Agent"} · Age {age} ·{" "}
                  {report ? (
                    <span className="font-bold text-[var(--accent)]">
                      OVR {report.estimatedOvrMin}–{report.estimatedOvrMax}
                    </span>
                  ) : (
                    "Not scouted"
                  )}{" "}
                  · {player.clubId === null ? "free" : formatMoney(player.marketValueEur ?? 0)}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap gap-1.5">
                {!report && (
                  <button
                    type="button"
                    onClick={() => scoutPlayerAction(player.id)}
                    className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs font-bold hover:border-[var(--accent)]"
                  >
                    Scout
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleShortlistAction(player.id)}
                  className={`min-h-[44px] border px-3 text-xs font-bold ${
                    isShortlisted
                      ? "border-[var(--warning)] bg-[var(--warning)]/15 text-[var(--warning)]"
                      : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {isShortlisted ? "Watching" : "Watch"}
                </button>
                <button
                  type="button"
                  onClick={() => openBidModal(player)}
                  className="min-h-[44px] bg-[var(--accent)] px-4 text-xs font-extrabold text-[var(--accent-contrast)] hover:brightness-110"
                >
                  {player.clubId === null ? "Sign" : "Bid"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );

  return (
    <div className="space-y-4">
      {/* Telemetry Strip */}
      <div className="grid gap-px border border-[var(--border)] bg-[var(--border)] sm:grid-cols-3">
        <div className="bg-[var(--surface)] p-3.5">
          <p className="text-xs font-semibold text-[var(--muted)]">
            <TermHint termKey="TransferWindow" label="Transfer window" />
          </p>
          <p className="mt-1 flex items-center gap-2 text-sm font-extrabold">
            <span className={`inline-block h-2.5 w-2.5 ${windowOpen ? "bg-[var(--accent)]" : "bg-[var(--danger)]"}`} />
            {deadline
              ? career.pulse.deadlineHour !== null
                ? `Deadline day, ${career.pulse.deadlineHour}:00`
                : `Open until ${formatDate(deadline)}`
              : "Closed until the next window"}
          </p>
        </div>
        <div className="bg-[var(--surface)] p-3.5">
          <p className="text-xs font-semibold text-[var(--muted)]">
            You can spend
          </p>
          <p className="mt-1 tabular-nums text-lg font-black text-[var(--accent)]">
            {formatMoney(budget.transferBudgetEur)}
          </p>
        </div>
        <div className="bg-[var(--surface)] p-3.5">
          <p className="text-xs font-semibold text-[var(--muted)]">
            <TermHint termKey="Wage" label="Room for wages" />
          </p>
          <p className="mt-1 tabular-nums text-sm font-bold">
            {formatMoney(weeklyWageFree)} a week{" "}
            <span className="font-normal text-[var(--muted)]">
              ({formatMoney(weeklyWageUsed)}/{formatMoney(budget.weeklyWageBudgetEur)})
            </span>
          </p>
        </div>
      </div>

      <SegmentedTabs
        ariaLabel="Transfer sections"
        value={subTab}
        onChange={setSubTab}
        items={[
          { id: "market", label: "Market" },
          { id: "shortlist", label: "Shortlist", count: shortlistPlayers.length },
          { id: "offers", label: "Offers", count: incomingOffers.length },
          { id: "history", label: "Completed", count: career.transfers.completedTransfers.length },
        ]}
      />

      {subTab === "market" && (
        <div className="space-y-3">
          <Panel className="p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search player or club"
                className="min-h-[44px] flex-1 border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs sm:w-48 sm:flex-none"
              />
              <div className="flex border border-[var(--border)]">
                {(["ALL", "GK", "DEF", "MID", "FWD"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPosFilter(p)}
                    className={`min-h-[44px] px-2.5 text-xs font-bold ${
                      posFilter === p
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                        : "bg-[var(--surface-2)] text-[var(--muted)]"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <label className="flex min-h-[44px] cursor-pointer items-center gap-1.5 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={freeAgentsOnly}
                  onChange={(e) => setFreeAgentsOnly(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                Without a club
              </label>
              {!freeAgentsOnly && (
                <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
                  Up to €{maxFeeM}M
                  <input
                    type="range"
                    min={1}
                    max={200}
                    value={maxFeeM}
                    onChange={(e) => setMaxFeeM(Number(e.target.value))}
                    className="w-24 accent-[var(--accent)]"
                  />
                </label>
              )}
            </div>
          </Panel>

          {renderPlayerList(marketPlayers)}
        </div>
      )}

      {subTab === "shortlist" &&
        (shortlistPlayers.length === 0 ? (
          <Panel className="p-6 text-center text-xs text-[var(--muted)]">
            Your shortlist is empty. Tap <strong>Watch</strong> on any player in the market.
          </Panel>
        ) : (
          renderPlayerList(shortlistPlayers)
        ))}

      {subTab === "offers" && (
        <div className="grid gap-4 md:grid-cols-2">
          <Panel>
            <SectionBar title={`Bids for your players (${incomingOffers.length})`} />
            <div className="p-4 text-xs">
              {incomingOffers.length === 0 ? (
                <p className="text-[var(--muted)]">No bids at the moment. Players in good form attract them.</p>
              ) : (
                <ul className="space-y-2.5">
                  {incomingOffers.map((off) => {
                    const p = playersById.get(off.playerId);
                    const buyer = clubsById.get(off.toClubId);
                    return (
                      <li key={off.id} className="border border-[var(--accent)]/40 bg-[var(--surface-2)] p-3">
                        <p className="text-sm font-bold">{p ? `${p.firstName} ${p.lastName}` : off.playerId}</p>
                        <p className="mt-0.5 text-[var(--muted)]">
                          From <strong className="text-[var(--foreground)]">{buyer?.name ?? off.toClubId}</strong>:{" "}
                          <strong className="tabular-nums text-[var(--accent)]">{formatMoney(off.feeEur)}</strong>
                        </p>
                        {p && (
                          <p className="mt-0.5 text-[var(--muted)]">
                            Worth about {formatMoney(p.marketValueEur ?? 0)}.{" "}
                            {off.feeEur >= (p.marketValueEur ?? 0) * 1.1
                              ? "This is a very good price."
                              : off.feeEur >= (p.marketValueEur ?? 0) * 0.95
                                ? "A fair price."
                                : "Below the market price."}
                            {career.tacticsByClubId[career.userClubId]?.lineup.includes(p.id) ? " One of your starters." : ""}
                          </p>
                        )}
                        <div className="mt-2.5 flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmAcceptOfferId(off.id)}
                            className="min-h-[44px] bg-[var(--accent)] px-3.5 text-xs font-extrabold text-[var(--accent-contrast)]"
                          >
                            Accept and sell
                          </button>
                          <button
                            type="button"
                            onClick={() => respondOfferAction(off.id, false)}
                            className="min-h-[44px] border border-[var(--border)] px-3 text-xs font-bold"
                          >
                            Reject
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Panel>

          <Panel>
            <SectionBar title={`Your bids (${outgoingOffers.length})`} />
            <div className="p-4 text-xs">
              {outgoingOffers.length === 0 ? (
                <p className="text-[var(--muted)]">You have not made a bid yet.</p>
              ) : (
                <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
                  {outgoingOffers.slice(0, 12).map((off) => {
                    const p = playersById.get(off.playerId);
                    return (
                      <li key={off.id} className="p-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold">
                            {p ? `${p.firstName} ${p.lastName}` : off.playerId} ({off.type})
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[11px] font-bold capitalize ${
                              off.status === "completed"
                                ? "bg-[var(--accent)]/20 text-[var(--accent)]"
                                : "bg-[var(--danger)]/20 text-[var(--danger)]"
                            }`}
                          >
                            {off.status}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                          Fee {formatMoney(off.feeEur)} · Wage {formatMoney(off.proposedWageEur)} a week
                          {off.reason ? ` — ${off.reason}` : ""}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Panel>
        </div>
      )}

      {subTab === "history" && (
        <Panel>
          <SectionBar title="Completed deals" />
          <div className="p-4 text-xs">
            {career.transfers.completedTransfers.length === 0 ? (
              <p className="text-center text-[var(--muted)]">Nobody has moved yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {career.transfers.completedTransfers.map((tr) => (
                  <li key={tr.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-bold">
                        {tr.playerName}{" "}
                        <span className="ml-1 border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[11px] uppercase">
                          {tr.type}
                        </span>
                      </p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {tr.fromClubName} → <strong className="text-[var(--foreground)]">{tr.toClubName}</strong> ·{" "}
                        {formatDate(tr.date)}
                      </p>
                    </div>
                    <span className="tabular-nums font-extrabold text-[var(--accent)]">
                      {tr.feeEur === 0 ? "FREE" : formatMoney(tr.feeEur)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      )}

      {/* Bid Modal */}
      {bidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setBidTarget(null)}
        >
          <div
            className="w-full max-w-md border border-[var(--border-strong)] bg-[var(--surface)] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xs font-semibold text-[var(--accent)]">
              Make an offer
            </p>
            <h3 className="mt-1 text-base font-black">
              {bidTarget.firstName} {bidTarget.lastName}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              {bidTarget.positions.primary} ·{" "}
              {bidTarget.clubId === null ? "Free Agent" : formatMoney(bidTarget.marketValueEur ?? 0)} · OVR{" "}
              {career.transfers.scoutReportsByPlayerId[bidTarget.id] ? calculatePlayerOverall(bidTarget) : "?"}
            </p>

            <div className="mt-4 space-y-3 text-xs">
              {bidTarget.clubId !== null && (
                <div className="grid grid-cols-2 border border-[var(--border)]">
                  {(["transfer", "loan"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setDealType(t);
                        setFeeInput(
                          t === "loan"
                            ? Math.round((bidTarget.marketValueEur ?? 1_000_000) * 0.08)
                            : Math.round(bidTarget.marketValueEur ?? 1_000_000),
                        );
                      }}
                      className={`min-h-[44px] font-bold ${
                        dealType === t
                          ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                          : "bg-[var(--surface-2)] text-[var(--muted)]"
                      }`}
                    >
                      {t === "transfer" ? "Permanent" : "Loan for the season"}
                    </button>
                  ))}
                </div>
              )}

              {bidTarget.clubId !== null && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--muted)]">
                    {dealType === "loan" ? "Loan Fee (€)" : "Fee to the club (€)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={feeInput}
                    onChange={(e) => setFeeInput(Math.max(0, Number(e.target.value)))}
                    className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 tabular-nums text-sm"
                  />
                </div>
              )}

              {dealType === "transfer" ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--muted)]">
                      Wage each week (€)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={wageInput}
                      onChange={(e) => setWageInput(Math.max(1000, Number(e.target.value)))}
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 tabular-nums text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--muted)]">
                      Contract length
                    </label>
                    <select
                      value={yearsInput}
                      onChange={(e) => setYearsInput(Number(e.target.value))}
                      className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-3 text-sm"
                    >
                      {[1, 2, 3, 4, 5].map((y) => (
                        <option key={y} value={y}>{y} year{y > 1 ? "s" : ""}</option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-[var(--muted)]">
                    You pay {loanWageShare}% of the wages
                  </label>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={10}
                    value={loanWageShare}
                    onChange={(e) => setLoanWageShare(Number(e.target.value))}
                    className="mt-2 w-full accent-[var(--accent)]"
                  />
                </div>
              )}

              {bidFeedback && (
                <p className="border-l-2 border-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 text-[var(--danger)]">
                  {bidFeedback}
                </p>
              )}

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBidTarget(null)}
                  className="min-h-[44px] border border-[var(--border)] px-4 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSubmitBid}
                  className="min-h-[44px] bg-[var(--accent)] px-4 font-extrabold text-[var(--accent-contrast)]"
                >
                  Send offer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAcceptOfferId)}
        title="Sell this player?"
        message="The player leaves today and the fee goes into your transfer budget. Selling one of your best five players upsets the squad."
        confirmLabel="Sell"
        onConfirm={() => {
          if (confirmAcceptOfferId) respondOfferAction(confirmAcceptOfferId, true);
          setConfirmAcceptOfferId(null);
        }}
        onCancel={() => setConfirmAcceptOfferId(null)}
      />
    </div>
  );
}
