"use client";

import { useState } from "react";
import { type Player, playerName, type TransferDealType } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatMoney } from "@/ui/readings";
import { Choice, More } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { Sheet } from "./ui/Sheet";

const FIELD = "mt-1.5 min-h-[48px] w-full bg-[var(--surface-2)] px-3 text-base tabular-nums";

/** Offer for a player. Starts from fair numbers, so sending it straight away is reasonable. */
export function BidSheet({ player, onClose }: { player: Player; onClose: () => void }) {
  const submitBidAction = useGameStore((s) => s.submitBidAction);
  const budget = useGameStore((s) => s.career?.transfers.budgetsByClubId[s.career.userClubId]?.transferBudgetEur ?? 0);
  const free = player.clubId === null;
  const value = player.marketValueEur ?? 1_000_000;

  const [type, setType] = useState<TransferDealType>("transfer");
  const [fee, setFee] = useState(free ? 0 : Math.round(value));
  const [wage, setWage] = useState(Math.round((player.contract?.weeklyWageEur ?? 10_000) * 1.1));
  const [years, setYears] = useState(3);
  const [share, setShare] = useState(70);
  const [problem, setProblem] = useState<string | null>(null);

  const send = () => {
    const res = submitBidAction({
      playerId: player.id,
      type,
      feeEur: fee,
      proposedWageEur: wage,
      proposedYears: years,
      loanWageSharePct: type === "loan" ? share : undefined,
    });
    if (res.ok) onClose();
    else setProblem(res.message);
  };

  return (
    <Sheet title={`${free ? "Sign" : "Make an offer for"} ${playerName(player)}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="space-y-4"
      >
        {!free && (
          <>
            <Choice
              label="Kind of deal"
              value={type}
              onChange={(t) => {
                setType(t);
                setFee(Math.round(t === "loan" ? value * 0.08 : value));
              }}
              options={[
                { id: "transfer", label: "Buy" },
                { id: "loan", label: "Loan for the season" },
              ]}
            />
            <label className="block text-sm font-semibold">
              {type === "loan" ? "Loan fee in euros" : "Fee in euros"}
              <input type="number" inputMode="numeric" min={0} value={fee} onChange={(e) => setFee(Math.max(0, Number(e.target.value)))} className={FIELD} />
              <span className="mt-1 block text-xs font-normal text-[var(--muted)]">
                {formatMoney(fee)}. Worth about {formatMoney(value)}, and you have {formatMoney(budget)}.
              </span>
            </label>
          </>
        )}
        {type === "loan" ? (
          <label className="block text-sm font-semibold">
            You pay {share}% of the wages
            <input type="range" min={20} max={100} step={10} value={share} onChange={(e) => setShare(Number(e.target.value))} className="mt-3 w-full accent-[var(--foreground)]" />
          </label>
        ) : (
          <More label="Contract" note={`${formatMoney(wage)} a week, ${years} year${years > 1 ? "s" : ""}`}>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="block text-sm font-semibold">
                Wage a week
                <input type="number" inputMode="numeric" min={1000} value={wage} onChange={(e) => setWage(Math.max(0, Number(e.target.value)))} className={FIELD} />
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
          </More>
        )}
        {problem && <p role="alert" className="text-sm text-[var(--danger)]">{problem}</p>}
        <Button kind="primary" type="submit" className="min-h-[52px] w-full">
          {free ? "Offer the contract" : "Send the offer"}
        </Button>
      </form>
    </Sheet>
  );
}
