"use client";

import { useState } from "react";
import {
  type DealClauses,
  type Player,
  playerName,
  type SquadRole,
  type TransferDealType,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatMoney } from "@/ui/readings";
import { Choice, HairlineMeter, More } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { Sheet } from "./ui/Sheet";

const FIELD = "mt-1.5 min-h-[44px] w-full bg-[var(--surface-2)] px-3 text-sm tabular-nums text-[var(--foreground)]";

const SQUAD_ROLE_OPTIONS: Array<{ id: SquadRole; label: string }> = [
  { id: "star", label: "Star Player" },
  { id: "first_team", label: "First Team" },
  { id: "rotation", label: "Rotation" },
  { id: "prospect", label: "Prospect" },
];

/** Multi-round transfer negotiation room with structured clauses, squad role, and Bosman pre-contracts. */
export function BidSheet({ player, onClose }: { player: Player; onClose: () => void }) {
  const career = useGameStore((s) => s.career);
  const startNegotiationAction = useGameStore((s) => s.startNegotiationAction);
  const counterNegotiationAction = useGameStore((s) => s.counterNegotiationAction);
  const walkAwayNegotiationAction = useGameStore((s) => s.walkAwayNegotiationAction);
  const signBosmanAction = useGameStore((s) => s.signBosmanAction);

  const budget = career?.transfers.budgetsByClubId[career.userClubId]?.transferBudgetEur ?? 0;
  const free = player.clubId === null;
  const value = player.marketValueEur ?? 1_000_000;
  const month = Number((career?.currentDate ?? "2025-08-01").slice(5, 7));
  const bosmanEligible =
    !free &&
    Boolean(career) &&
    month === 1 &&
    Boolean(player.contract) &&
    (player.contract?.expiresYear ?? 9999) <= (career?.season ?? 2025) + 1;

  const activeThread = (career?.transfers.negotiations ?? []).find(
    (t) => t.playerId === player.id && (t.stage === "club_talks" || t.stage === "personal_terms"),
  );

  const [mode, setMode] = useState<"transfer" | "loan" | "bosman">("transfer");
  const [fee, setFee] = useState(
    activeThread
      ? activeThread.counterFeeEur ?? activeThread.proposedFeeEur
      : free
        ? 0
        : Math.round(value),
  );
  const [wage, setWage] = useState(
    activeThread
      ? activeThread.counterWageEur ?? activeThread.proposedWageEur
      : Math.round((player.contract?.weeklyWageEur ?? 10_000) * 1.1),
  );
  const [years, setYears] = useState(activeThread?.proposedYears ?? 3);
  const [share, setShare] = useState(activeThread?.loanWageSharePct ?? 70);
  const [squadRole, setSquadRole] = useState<SquadRole>(activeThread?.squadRole ?? "first_team");
  const [sellOnPct, setSellOnPct] = useState(activeThread?.clauses.sellOnPct ?? 0);
  const [appBonus, setAppBonus] = useState(activeThread?.clauses.appearanceBonusEur ?? 0);
  const [goalBonus, setGoalBonus] = useState(activeThread?.clauses.goalBonusEur ?? 0);
  const [loanOptionFee, setLoanOptionFee] = useState(activeThread?.clauses.loanOptionToBuyEur ?? 0);
  const [loanObligation, setLoanObligation] = useState(Boolean(activeThread?.clauses.loanObligation));
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const buildClauses = (dealType: TransferDealType): DealClauses => {
    const clauses: DealClauses = {};
    if (sellOnPct > 0) clauses.sellOnPct = sellOnPct;
    if (appBonus > 0) clauses.appearanceBonusEur = appBonus;
    if (goalBonus > 0) clauses.goalBonusEur = goalBonus;
    if (dealType === "loan" && loanOptionFee > 0) {
      clauses.loanOptionToBuyEur = loanOptionFee;
      clauses.loanObligation = loanObligation;
    }
    return clauses;
  };

  const handleStart = () => {
    if (mode === "bosman") {
      const res = signBosmanAction({
        playerId: player.id,
        proposedWageEur: wage,
        years,
        squadRole,
      });
      if (res.ok) onClose();
      else setFeedback({ ok: false, text: res.message });
      return;
    }
    const dealType: TransferDealType = mode === "loan" ? "loan" : "transfer";
    const res = startNegotiationAction({
      playerId: player.id,
      type: dealType,
      feeEur: free ? 0 : fee,
      proposedWageEur: wage,
      proposedYears: years,
      loanWageSharePct: dealType === "loan" ? share : undefined,
      squadRole,
      clauses: buildClauses(dealType),
    });
    if (res.ok && (!res.thread || res.thread.stage === "agreed")) {
      onClose();
    } else {
      if (res.thread?.counterFeeEur) setFee(res.thread.counterFeeEur);
      if (res.thread?.counterWageEur) setWage(res.thread.counterWageEur);
      setFeedback({ ok: res.ok, text: res.message });
    }
  };

  const handleCounter = () => {
    if (!activeThread) return;
    const res = counterNegotiationAction(activeThread.id, {
      feeEur: activeThread.stage === "club_talks" ? fee : undefined,
      wageEur: activeThread.stage === "personal_terms" ? wage : undefined,
      years: activeThread.stage === "personal_terms" ? years : undefined,
      loanWageSharePct: activeThread.type === "loan" ? share : undefined,
      squadRole,
      clauses: buildClauses(activeThread.type),
    });
    const updated = useGameStore
      .getState()
      .career?.transfers.negotiations?.find((t) => t.id === activeThread.id);
    if (res.ok && updated?.stage === "agreed") {
      onClose();
      return;
    }
    if (updated?.counterFeeEur) setFee(updated.counterFeeEur);
    if (updated?.counterWageEur) setWage(updated.counterWageEur);
    setFeedback({ ok: res.ok, text: res.message });
  };

  if (activeThread) {
    const inClubTalks = activeThread.stage === "club_talks";
    return (
      <Sheet title={`Negotiating: ${playerName(player)}`} onClose={onClose}>
        <div className="space-y-4">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="uppercase tracking-wide text-[var(--foreground)]">
                {inClubTalks ? "Stage 1 · Club Fee Talks" : "Stage 2 · Personal Terms"}
              </span>
              <span className="tabular-nums text-[var(--muted)]">
                Round {activeThread.round}/{activeThread.maxRounds}
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--muted)]">Patience</span>
                <span className="font-bold tabular-nums">{activeThread.patience}%</span>
              </div>
              <HairlineMeter value={activeThread.patience} tone="auto" />
            </div>
            {activeThread.rivalBidderClubIds.length > 0 && (
              <p className="text-xs font-semibold text-[var(--warning)]">
                Bidding war: {activeThread.rivalBidderClubIds.length} rival club
                {activeThread.rivalBidderClubIds.length > 1 ? "s are" : " is"} pursuing this player!
              </p>
            )}
          </div>

          <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border)] p-3 text-xs">
            {activeThread.messages.map((msg, idx) => (
              <p key={idx} className="leading-relaxed text-[var(--foreground)]">
                {msg}
              </p>
            ))}
          </div>

          {activeThread.responseDaysLeft > 0 ? (
            <p className="text-sm text-[var(--muted)]">
              Waiting for their reply ({activeThread.responseDaysLeft} day
              {activeThread.responseDaysLeft > 1 ? "s" : ""}). Advance the calendar to continue.
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleCounter();
              }}
              className="space-y-3"
            >
              {inClubTalks ? (
                <>
                  <label className="block text-sm font-semibold">
                    {activeThread.type === "loan" ? "Counter loan fee (€)" : "Counter transfer fee (€)"}
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={fee}
                      onChange={(e) => setFee(Math.max(0, Number(e.target.value)))}
                      className={FIELD}
                    />
                    <span className="mt-1 block text-xs font-normal text-[var(--muted)]">
                      {formatMoney(fee)} · Budget {formatMoney(budget)}
                      {activeThread.counterFeeEur
                        ? ` · They want ~${formatMoney(activeThread.counterFeeEur)}`
                        : ""}
                    </span>
                  </label>
                  {activeThread.type === "loan" && (
                    <label className="block text-sm font-semibold">
                      Wage share you pay: {share}%
                      <input
                        type="range"
                        min={20}
                        max={100}
                        step={10}
                        value={share}
                        onChange={(e) => setShare(Number(e.target.value))}
                        className="mt-2 w-full accent-[var(--foreground)]"
                      />
                    </label>
                  )}
                  <More label="Add-ons & clauses" note={sellOnPct || appBonus || goalBonus ? "Included" : "Optional"}>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <label className="block text-xs font-semibold">
                        Sell-on % (0–30)
                        <input
                          type="number"
                          min={0}
                          max={30}
                          value={sellOnPct}
                          onChange={(e) => setSellOnPct(Math.max(0, Math.min(30, Number(e.target.value))))}
                          className={FIELD}
                        />
                      </label>
                      <label className="block text-xs font-semibold">
                        Appearance bonus (€)
                        <input
                          type="number"
                          min={0}
                          step={250000}
                          value={appBonus}
                          onChange={(e) => setAppBonus(Math.max(0, Number(e.target.value)))}
                          className={FIELD}
                        />
                      </label>
                    </div>
                  </More>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-sm font-semibold">
                      Weekly wage (€)
                      <input
                        type="number"
                        inputMode="numeric"
                        min={500}
                        value={wage}
                        onChange={(e) => setWage(Math.max(0, Number(e.target.value)))}
                        className={FIELD}
                      />
                    </label>
                    <label className="block text-sm font-semibold">
                      Length
                      <select
                        value={years}
                        onChange={(e) => setYears(Number(e.target.value))}
                        className={FIELD}
                      >
                        {[1, 2, 3, 4, 5].map((y) => (
                          <option key={y} value={y}>
                            {y} year{y > 1 ? "s" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="block text-sm font-semibold">
                    Promised squad role
                    <select
                      value={squadRole}
                      onChange={(e) => setSquadRole(e.target.value as SquadRole)}
                      className={FIELD}
                    >
                      {SQUAD_ROLE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              {feedback && (
                <p role="alert" className={`text-sm ${feedback.ok ? "text-[var(--foreground)]" : "text-[var(--danger)]"}`}>
                  {feedback.text}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button
                  type="button"
                  kind="danger"
                  onClick={() => {
                    walkAwayNegotiationAction(activeThread.id);
                    onClose();
                  }}
                >
                  Walk away
                </Button>
                <Button kind="primary" type="submit">
                  Send counter
                </Button>
              </div>
            </form>
          )}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={`${free ? "Sign" : "Negotiate for"} ${playerName(player)}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleStart();
        }}
        className="space-y-4"
      >
        {!free && (
          <>
            <Choice
              label="Kind of deal"
              value={mode}
              onChange={(m) => {
                setMode(m);
                if (m === "loan") setFee(Math.round(value * 0.08));
                else if (m === "transfer") setFee(Math.round(value));
                else setFee(0);
              }}
              options={[
                { id: "transfer", label: "Buy" },
                { id: "loan", label: "Loan" },
                ...(bosmanEligible ? [{ id: "bosman" as const, label: "Pre-Contract (Free)" }] : []),
              ]}
            />
            {mode !== "bosman" && (
              <label className="block text-sm font-semibold">
                {mode === "loan" ? "Loan fee in euros" : "Opening fee in euros"}
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={fee}
                  onChange={(e) => setFee(Math.max(0, Number(e.target.value)))}
                  className={FIELD}
                />
                <span className="mt-1 block text-xs font-normal text-[var(--muted)]">
                  {formatMoney(fee)}. Worth about {formatMoney(value)}, budget {formatMoney(budget)}.
                </span>
              </label>
            )}
          </>
        )}

        {mode === "loan" ? (
          <div className="space-y-3">
            <label className="block text-sm font-semibold">
              You pay {share}% of the wages
              <input
                type="range"
                min={20}
                max={100}
                step={10}
                value={share}
                onChange={(e) => setShare(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--foreground)]"
              />
            </label>
            <More label="Option to buy" note={loanOptionFee > 0 ? formatMoney(loanOptionFee) : "None"}>
              <div className="space-y-2 pt-1">
                <label className="block text-xs font-semibold">
                  Buy option fee (€)
                  <input
                    type="number"
                    min={0}
                    step={500000}
                    value={loanOptionFee}
                    onChange={(e) => setLoanOptionFee(Math.max(0, Number(e.target.value)))}
                    className={FIELD}
                  />
                </label>
                {loanOptionFee > 0 && (
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={loanObligation}
                      onChange={(e) => setLoanObligation(e.target.checked)}
                      className="h-4 w-4 accent-[var(--foreground)]"
                    />
                    Make purchase mandatory (obligation at end of loan)
                  </label>
                )}
              </div>
            </More>
          </div>
        ) : (
          <>
            <More
              label="Personal terms & role"
              note={`${formatMoney(wage)}/wk · ${years}yr · ${SQUAD_ROLE_OPTIONS.find((r) => r.id === squadRole)?.label}`}
            >
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm font-semibold">
                    Wage a week (€)
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1000}
                      value={wage}
                      onChange={(e) => setWage(Math.max(0, Number(e.target.value)))}
                      className={FIELD}
                    />
                  </label>
                  <label className="block text-sm font-semibold">
                    Length
                    <select value={years} onChange={(e) => setYears(Number(e.target.value))} className={FIELD}>
                      {[1, 2, 3, 4, 5].map((y) => (
                        <option key={y} value={y}>
                          {y} year{y > 1 ? "s" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="block text-sm font-semibold">
                  Squad role
                  <select
                    value={squadRole}
                    onChange={(e) => setSquadRole(e.target.value as SquadRole)}
                    className={FIELD}
                  >
                    {SQUAD_ROLE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </More>

            {!free && mode === "transfer" && (
              <More
                label="Clauses & add-ons"
                note={sellOnPct || appBonus || goalBonus ? "Clauses attached" : "Optional"}
              >
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <label className="block text-xs font-semibold">
                    Sell-on %
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={sellOnPct}
                      onChange={(e) => setSellOnPct(Math.max(0, Math.min(30, Number(e.target.value))))}
                      className={FIELD}
                    />
                  </label>
                  <label className="block text-xs font-semibold">
                    App bonus (€)
                    <input
                      type="number"
                      min={0}
                      step={250000}
                      value={appBonus}
                      onChange={(e) => setAppBonus(Math.max(0, Number(e.target.value)))}
                      className={FIELD}
                    />
                  </label>
                  <label className="block text-xs font-semibold">
                    Goal bonus (€)
                    <input
                      type="number"
                      min={0}
                      step={250000}
                      value={goalBonus}
                      onChange={(e) => setGoalBonus(Math.max(0, Number(e.target.value)))}
                      className={FIELD}
                    />
                  </label>
                </div>
              </More>
            )}
          </>
        )}

        {feedback && (
          <p role="alert" className={`text-sm ${feedback.ok ? "text-[var(--foreground)]" : "text-[var(--danger)]"}`}>
            {feedback.text}
          </p>
        )}

        <Button kind="primary" type="submit" className="min-h-[52px] w-full">
          {mode === "bosman"
            ? "Sign Bosman Pre-Contract"
            : free
              ? "Offer contract"
              : "Open negotiations"}
        </Button>
      </form>
    </Sheet>
  );
}
