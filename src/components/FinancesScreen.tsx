"use client";

import { getClubWeeklyWageTotal } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatDate, formatMoney } from "@/ui/readings";
import { More, Panel } from "./ui/BroadcastPrimitives";

export function FinancesScreen() {
  const career = useGameStore((s) => s.career);
  if (!career) return null;
  const ops = career.clubOps;
  const players = getClubWeeklyWageTotal(career, career.userClubId);
  const staff = ops.staff.reduce((sum, s) => sum + s.weeklyWageEur, 0);
  const sponsors = ops.sponsors.reduce((sum, s) => sum + s.weeklyValueEur, 0);
  const net = sponsors - players - staff;
  const sign = (n: number) => `${n >= 0 ? "+" : ""}${formatMoney(n)}`;

  return (
    <div className="space-y-4">
      <Panel className="p-5 sm:p-7">
        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--muted)]">CLUB BANK BALANCE</p>
        <p className={`display mt-1 text-5xl tabular-nums sm:text-6xl ${ops.cashBalanceEur < 0 ? "text-[var(--danger)]" : "text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#0B1D3A]"}`}>
          {formatMoney(ops.cashBalanceEur)}
        </p>
        <dl className="mt-6 max-w-md text-sm">
          {[
            ["Sponsors", sponsors],
            ["Player wages", -players],
            ["Staff wages", -staff],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between border-b border-[var(--border)] py-2.5">
              <dt className="font-semibold">{label}</dt>
              <dd className="font-bold tabular-nums">{sign(Number(value))}</dd>
            </div>
          ))}
          <div className="flex justify-between py-2.5 font-extrabold">
            <dt>Weekly net (before gate receipts)</dt>
            <dd className={`tabular-nums ${net < 0 ? "text-[var(--danger)]" : "text-[var(--good)]"}`}>{sign(net)}</dd>
          </div>
        </dl>
      </Panel>
      <Panel className="px-4 py-1 sm:px-5">
        <More label="Recent payments" note={ops.ledger.length === 0 ? "none yet" : undefined}>
          <ul className="divide-y divide-[var(--border)] pb-2">
            {ops.ledger.slice(0, 15).map((tx) => (
              <li key={tx.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block">{tx.description}</span>
                  <span className="block text-xs text-[var(--muted)]">{formatDate(tx.date)}</span>
                </span>
                <span className={`shrink-0 font-semibold tabular-nums ${tx.type === "income" ? "text-[var(--good)]" : ""}`}>
                  {tx.type === "income" ? "+" : "-"}
                  {formatMoney(tx.amountEur)}
                </span>
              </li>
            ))}
          </ul>
        </More>
      </Panel>
    </div>
  );
}
