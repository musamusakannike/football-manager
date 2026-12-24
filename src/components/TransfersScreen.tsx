"use client";

import { useMemo, useState } from "react";
import {
  calculatePlayerOverall,
  getAgeOnDate,
  getClubWeeklyWageTotal,
  getPositionGroup,
  isTransferWindowOpen,
  type Player,
  type TransferDealType,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { ConfirmDialog } from "./ConfirmDialog";
import { TermHint } from "./TermHint";

type TransfersSubTab = "market" | "shortlist" | "offers" | "history";
type PosFilter = "ALL" | "GK" | "DEF" | "MID" | "FWD";

function formatMoney(eur: number): string {
  if (eur >= 1_000_000) return `€${(eur / 1_000_000).toFixed(1)}M`;
  if (eur >= 1_000) return `€${Math.round(eur / 1_000)}K`;
  return `€${eur}`;
}

export function TransfersScreen() {
  const career = useGameStore((s) => s.career);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const scoutPlayerAction = useGameStore((s) => s.scoutPlayerAction);
  const toggleShortlistAction = useGameStore((s) => s.toggleShortlistAction);
  const submitBidAction = useGameStore((s) => s.submitBidAction);
  const respondOfferAction = useGameStore((s) => s.respondOfferAction);

  const [subTab, setSubTab] = useState<TransfersSubTab>("market");
  const [query, setQuery] = useState("");
  const [posFilter, setPosFilter] = useState<PosFilter>("ALL");
  const [freeAgentsOnly, setFreeAgentsOnly] = useState(false);
  const [maxFeeM, setMaxFeeM] = useState<number>(100);

  // Bid drawer state
  const [bidTarget, setBidTarget] = useState<Player | null>(null);
  const [dealType, setDealType] = useState<TransferDealType>("transfer");
  const [feeInput, setFeeInput] = useState<number>(0);
  const [wageInput, setWageInput] = useState<number>(15000);
  const [yearsInput, setYearsInput] = useState<number>(3);
  const [loanWageShare, setLoanWageShare] = useState<number>(70);
  const [bidFeedback, setBidFeedback] = useState<string | null>(null);

  // Confirm accepting incoming offer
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

  const renderPlayerRow = (player: Player) => {
    const club = player.clubId ? clubsById.get(player.clubId) : null;
    const age = getAgeOnDate(player.dateOfBirth, career.currentDate);
    const report = career.transfers.scoutReportsByPlayerId[player.id];
    const isShortlisted = career.transfers.shortlistPlayerIds.includes(player.id);

    return (
      <tr
        key={player.id}
        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
      >
        <td className="px-3 py-2.5">
          <button
            type="button"
            onClick={() => setSelectedPlayerId(player.id)}
            className="text-left font-semibold text-slate-900 hover:text-emerald-600 dark:text-slate-100 dark:hover:text-emerald-400"
          >
            {player.firstName} {player.lastName}
          </button>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {club ? club.name : "Free Agent"} · Age {age}
          </p>
        </td>
        <td className="px-2 py-2.5 text-center font-mono font-bold">
          {player.positions.primary}
        </td>
        <td className="px-2 py-2.5 text-center">
          {report ? (
            <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {report.estimatedOvrMin}–{report.estimatedOvrMax}
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">Unscouted</span>
          )}
        </td>
        <td className="px-2 py-2.5 text-right font-mono">
          {player.clubId === null ? "Free" : formatMoney(player.marketValueEur ?? 0)}
        </td>
        <td className="px-3 py-2.5 text-right">
          <div className="flex justify-end gap-1.5">
            {!report && (
              <button
                type="button"
                onClick={() => scoutPlayerAction(player.id)}
                className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Scout
              </button>
            )}
            <button
              type="button"
              onClick={() => toggleShortlistAction(player.id)}
              className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                isShortlisted
                  ? "border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-300"
                  : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {isShortlisted ? "Listed" : "Watch"}
            </button>
            <button
              type="button"
              onClick={() => openBidModal(player)}
              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
            >
              {player.clubId === null ? "Sign" : "Bid"}
            </button>
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div className="space-y-4">
      {/* Budget & Window Banner */}
      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70 sm:grid-cols-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Transfer Window
          </p>
          <p className="mt-1 flex items-center gap-2 text-sm font-bold">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                windowOpen ? "bg-emerald-500" : "bg-rose-500"
              }`}
            />
            {windowOpen ? "Open (Summer / Winter)" : "Closed (Free Agents Only)"}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Transfer Budget
          </p>
          <p className="mt-1 font-mono text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
            {formatMoney(budget.transferBudgetEur)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <TermHint termKey="Wage" label="Weekly Wage Headroom" />
          </p>
          <p className="mt-1 font-mono text-sm font-bold">
            {formatMoney(weeklyWageFree)}/wk free{" "}
            <span className="font-normal text-slate-400">
              ({formatMoney(weeklyWageUsed)} / {formatMoney(budget.weeklyWageBudgetEur)})
            </span>
          </p>
        </div>
      </section>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: "market", label: "Player Market" },
            { id: "shortlist", label: `Shortlist (${shortlistPlayers.length})` },
            { id: "offers", label: `Offers (${incomingOffers.length} incoming)` },
            { id: "history", label: `Completed (${career.transfers.completedTransfers.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              subTab === t.id
                ? "bg-emerald-600 text-white"
                : "bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Market Tab */}
      {subTab === "market" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search player or club..."
              className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <div className="flex gap-1">
              {(["ALL", "GK", "DEF", "MID", "FWD"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPosFilter(p)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    posFilter === p
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-1.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={freeAgentsOnly}
                onChange={(e) => setFreeAgentsOnly(e.target.checked)}
                className="rounded accent-emerald-600"
              />
              Free Agents
            </label>
            {!freeAgentsOnly && (
              <label className="flex items-center gap-1.5 text-xs text-slate-500">
                Max €{maxFeeM}M
                <input
                  type="range"
                  min={1}
                  max={200}
                  value={maxFeeM}
                  onChange={(e) => setMaxFeeM(Number(e.target.value))}
                  className="w-24 accent-emerald-600"
                />
              </label>
            )}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800">
                  <th className="px-3 py-3">Player</th>
                  <th className="px-2 py-3 text-center">Pos</th>
                  <th className="px-2 py-3 text-center">
                    <TermHint termKey="OVR" label="Scout Est." />
                  </th>
                  <th className="px-2 py-3 text-right">Value</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {marketPlayers.map(renderPlayerRow)}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Shortlist Tab */}
      {subTab === "shortlist" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          {shortlistPlayers.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">
              Your shortlist is empty. Click <strong>Watch</strong> on any player in the market to track them here.
            </p>
          ) : (
            <table className="w-full min-w-[560px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800">
                  <th className="px-3 py-3">Player</th>
                  <th className="px-2 py-3 text-center">Pos</th>
                  <th className="px-2 py-3 text-center">Scout Est.</th>
                  <th className="px-2 py-3 text-right">Value</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {shortlistPlayers.map(renderPlayerRow)}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Offers Tab */}
      {subTab === "offers" && (
        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Incoming Bids for Your Players ({incomingOffers.length})
            </h3>
            {incomingOffers.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">
                No pending offers from other clubs right now. AI clubs submit bids during open windows.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {incomingOffers.map((off) => {
                  const p = playersById.get(off.playerId);
                  const buyer = clubsById.get(off.toClubId);
                  return (
                    <li
                      key={off.id}
                      className="rounded-xl border border-emerald-500/30 bg-emerald-50/40 p-3 dark:bg-emerald-950/20"
                    >
                      <p className="text-sm font-bold">
                        {p ? `${p.firstName} ${p.lastName}` : off.playerId}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Bid from <strong>{buyer?.name ?? off.toClubId}</strong>:{" "}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {formatMoney(off.feeEur)}
                        </strong>
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmAcceptOfferId(off.id)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          Accept & Sell
                        </button>
                        <button
                          type="button"
                          onClick={() => respondOfferAction(off.id, false)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          Reject
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Your Recent Bids ({outgoingOffers.length})
            </h3>
            {outgoingOffers.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500">You have not submitted any bids yet.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {outgoingOffers.slice(0, 12).map((off) => {
                  const p = playersById.get(off.playerId);
                  return (
                    <li
                      key={off.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          {p ? `${p.firstName} ${p.lastName}` : off.playerId} ({off.type})
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            off.status === "completed"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                              : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                          }`}
                        >
                          {off.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Fee: {formatMoney(off.feeEur)} · Wage: {formatMoney(off.proposedWageEur)}/wk
                        {off.reason ? ` — ${off.reason}` : ""}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Completed Transfers Feed */}
      {subTab === "history" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          {career.transfers.completedTransfers.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-500">
              No completed transfers yet. Advance days during an open window to see AI and club activity.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              {career.transfers.completedTransfers.map((tr) => (
                <li key={tr.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-semibold">
                      {tr.playerName}{" "}
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] uppercase dark:bg-slate-800">
                        {tr.type}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {tr.fromClubName} → <strong>{tr.toClubName}</strong> · {tr.date}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {tr.feeEur === 0 ? "Free" : formatMoney(tr.feeEur)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Bid Modal */}
      {bidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={() => setBidTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold">
              Make Offer for {bidTarget.firstName} {bidTarget.lastName}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {bidTarget.positions.primary} · Est. Value{" "}
              {bidTarget.clubId === null ? "Free Agent" : formatMoney(bidTarget.marketValueEur ?? 0)} ·
              OVR {career.transfers.scoutReportsByPlayerId[bidTarget.id] ? calculatePlayerOverall(bidTarget) : "?"}
            </p>

            <div className="mt-4 space-y-3 text-xs">
              {bidTarget.clubId !== null && (
                <div className="flex gap-2">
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
                      className={`flex-1 rounded-lg py-2 font-bold capitalize ${
                        dealType === t
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {t === "transfer" ? "Permanent Transfer" : "Season Loan"}
                    </button>
                  ))}
                </div>
              )}

              {bidTarget.clubId !== null && (
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300">
                    {dealType === "loan" ? "Loan Fee (€)" : "Transfer Fee (€)"}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={feeInput}
                    onChange={(e) => setFeeInput(Math.max(0, Number(e.target.value)))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
              )}

              {dealType === "transfer" ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-300">
                      Weekly Wage (€)
                    </label>
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={wageInput}
                      onChange={(e) => setWageInput(Math.max(1000, Number(e.target.value)))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 dark:text-slate-300">
                      Contract Years
                    </label>
                    <select
                      value={yearsInput}
                      onChange={(e) => setYearsInput(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    >
                      {[1, 2, 3, 4, 5].map((y) => (
                        <option key={y} value={y}>
                          {y} year{y > 1 ? "s" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300">
                    Wage Contribution: {loanWageShare}%
                  </label>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={10}
                    value={loanWageShare}
                    onChange={(e) => setLoanWageShare(Number(e.target.value))}
                    className="mt-1 w-full accent-emerald-600"
                  />
                </div>
              )}

              {bidFeedback && (
                <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                  {bidFeedback}
                </p>
              )}

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBidTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSubmitBid}
                  className="rounded-lg bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-700"
                >
                  Submit Offer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAcceptOfferId)}
        title="Accept Transfer Bid?"
        message="This will permanently sell the player to the bidding club and add the transfer fee to your budget."
        confirmLabel="Confirm Sale"
        onConfirm={() => {
          if (confirmAcceptOfferId) respondOfferAction(confirmAcceptOfferId, true);
          setConfirmAcceptOfferId(null);
        }}
        onCancel={() => setConfirmAcceptOfferId(null)}
      />
    </div>
  );
}
