"use client";

import { useState } from "react";
import { getClubWeeklyWageTotal, getFacilityUpgradeCost, type FacilityKey } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { HairlineMeter, Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { ConfirmDialog } from "./ConfirmDialog";

function formatMoney(eur: number): string {
  const sign = eur < 0 ? "-" : "";
  const abs = Math.abs(eur);
  if (abs >= 1_000_000) return `${sign}€${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}€${Math.round(abs / 1_000)}K`;
  return `${sign}€${abs}`;
}

const FACILITY_INFO: ReadonlyArray<{ key: FacilityKey; title: string; effect: string }> = [
  { key: "training", title: "Training Ground", effect: "Boosts weekly player attribute growth." },
  { key: "academy", title: "Youth Academy", effect: "Raises future academy prospect quality." },
  { key: "stadium", title: "Stadium", effect: "Adds +3,500 seats and increases matchday gate revenue." },
];

export function FinancesScreen() {
  const career = useGameStore((s) => s.career);
  const upgradeFacilityAction = useGameStore((s) => s.upgradeFacilityAction);
  const signSponsorAction = useGameStore((s) => s.signSponsorAction);
  const [upgradeTarget, setUpgradeTarget] = useState<FacilityKey | null>(null);

  if (!career) return null;
  const ops = career.clubOps;
  const playerWages = getClubWeeklyWageTotal(career, career.userClubId);
  const staffWages = ops.staff.reduce((sum, s) => sum + s.weeklyWageEur, 0);
  const sponsorWeekly = ops.sponsors.reduce((sum, s) => sum + s.weeklyValueEur, 0);
  const netWeekly = sponsorWeekly - playerWages - staffWages;

  return (
    <div className="space-y-4">
      {/* Financial Telemetry Strip */}
      <div className="grid gap-px border border-[var(--border)] bg-[var(--border)] sm:grid-cols-3">
        <div className="bg-[var(--surface)] p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
            Club Cash Balance
          </p>
          <p
            className={`mt-1 font-mono text-2xl font-black tabular-nums ${
              ops.cashBalanceEur >= 0 ? "text-[var(--accent)]" : "text-rose-400"
            }`}
          >
            {formatMoney(ops.cashBalanceEur)}
          </p>
        </div>
        <div className="bg-[var(--surface)] p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
            Weekly Sponsor Income
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold text-[var(--accent)] tabular-nums">
            +{formatMoney(sponsorWeekly)}/wk
          </p>
        </div>
        <div className="bg-[var(--surface)] p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
            Weekly Wage Bill
          </p>
          <p className="mt-1 font-mono text-xl font-extrabold text-rose-400 tabular-nums">
            -{formatMoney(playerWages + staffWages)}/wk
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-[var(--muted)]">
            Net (excl. gate): {netWeekly >= 0 ? "+" : ""}
            {formatMoney(netWeekly)}/wk
          </p>
        </div>
      </div>

      {/* Club Infrastructure */}
      <Panel>
        <SectionBar eyebrow="Infrastructure" title="Club Facilities" />
        <div className="grid gap-3 p-4 md:grid-cols-3">
          {FACILITY_INFO.map((fac) => {
            const level = ops.facilities[fac.key];
            const cost = getFacilityUpgradeCost(fac.key, level);
            const maxed = level >= 5;
            return (
              <div
                key={fac.key}
                className="flex flex-col justify-between border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{fac.title}</p>
                    <span className="font-mono text-xs font-extrabold text-[var(--accent)]">
                      LV {level}/5
                    </span>
                  </div>
                  <div className="mt-2">
                    <HairlineMeter value={level} max={5} />
                  </div>
                  <p className="mt-2 text-[var(--muted)]">{fac.effect}</p>
                </div>

                <button
                  type="button"
                  disabled={maxed || ops.cashBalanceEur < cost}
                  onClick={() => setUpgradeTarget(fac.key)}
                  className="mt-4 min-h-[44px] w-full bg-[var(--accent)] px-3 text-xs font-extrabold uppercase text-[var(--accent-contrast)] hover:brightness-110 disabled:opacity-40"
                >
                  {maxed ? "Max Level" : `Upgrade (${formatMoney(cost)})`}
                </button>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Commercial Sponsors */}
      <div className="grid gap-4 md:grid-cols-2">
        <Panel>
          <SectionBar eyebrow="Commercial" title={`Active Sponsors (${ops.sponsors.length}/3)`} />
          <ul className="divide-y divide-[var(--border)] p-4 text-xs">
            {ops.sponsors.map((sp) => (
              <li key={sp.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div>
                  <p className="font-bold">{sp.name}</p>
                  <p className="font-mono text-[10px] uppercase text-[var(--muted)]">
                    {sp.tier} partner · Exp {sp.expiresSeason}
                  </p>
                </div>
                <span className="font-mono font-extrabold text-[var(--accent)]">
                  {formatMoney(sp.annualValueEur)}/yr
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel>
          <SectionBar eyebrow="Offers" title="Available Sponsor Deals" />
          <div className="p-4 text-xs">
            {ops.availableSponsorOffers.length === 0 ? (
              <p className="text-[var(--muted)]">No new sponsor offers available right now.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
                {ops.availableSponsorOffers.map((sp) => (
                  <li key={sp.id} className="flex items-center justify-between gap-2 p-3">
                    <div>
                      <p className="font-bold">{sp.name}</p>
                      <p className="font-mono text-[10px] text-[var(--muted)]">
                        {formatMoney(sp.annualValueEur)}/yr · Until {sp.expiresSeason}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={ops.sponsors.length >= 3}
                      onClick={() => signSponsorAction(sp.id)}
                      className="min-h-[44px] bg-[var(--accent)] px-3.5 text-xs font-extrabold uppercase text-[var(--accent-contrast)] disabled:opacity-40"
                    >
                      Sign
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
      </div>

      {/* Ledger */}
      <Panel>
        <SectionBar eyebrow="Accounting" title="Recent Transactions" />
        <div className="p-4 text-xs">
          {ops.ledger.length === 0 ? (
            <p className="text-[var(--muted)]">
              Weekly wages, sponsor payments, and home matchday gate receipts will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {ops.ledger.slice(0, 15).map((tx) => (
                <li key={tx.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{tx.description}</p>
                    <p className="font-mono text-[10px] uppercase text-[var(--muted)]">
                      {tx.date} · {tx.category}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono font-extrabold tabular-nums ${
                      tx.type === "income" ? "text-[var(--accent)]" : "text-rose-400"
                    }`}
                  >
                    {tx.type === "income" ? "+" : "-"}
                    {formatMoney(tx.amountEur)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      <ConfirmDialog
        open={Boolean(upgradeTarget)}
        title="Upgrade Club Facility?"
        message={
          upgradeTarget
            ? `Spend ${formatMoney(getFacilityUpgradeCost(upgradeTarget, ops.facilities[upgradeTarget]))} to upgrade ${upgradeTarget} to Level ${ops.facilities[upgradeTarget] + 1}?`
            : ""
        }
        confirmLabel="Confirm Upgrade"
        onConfirm={() => {
          if (upgradeTarget) upgradeFacilityAction(upgradeTarget);
          setUpgradeTarget(null);
        }}
        onCancel={() => setUpgradeTarget(null)}
      />
    </div>
  );
}
