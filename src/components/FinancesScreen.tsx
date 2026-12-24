"use client";

import { useState } from "react";
import {
  getClubWeeklyWageTotal,
  getFacilityUpgradeCost,
  type FacilityKey,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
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
    <div className="space-y-5">
      {/* Cash & Weekly Projection */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-xs text-slate-500">Club Cash Balance</p>
          <p
            className={`mt-1 font-mono text-2xl font-extrabold ${
              ops.cashBalanceEur >= 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-rose-600 dark:text-rose-400"
            }`}
          >
            {formatMoney(ops.cashBalanceEur)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-xs text-slate-500">Weekly Sponsor Income</p>
          <p className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400">
            +{formatMoney(sponsorWeekly)}/wk
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-xs text-slate-500">Weekly Wages (Players + Staff)</p>
          <p className="mt-1 font-mono text-xl font-bold text-rose-600 dark:text-rose-400">
            -{formatMoney(playerWages + staffWages)}/wk
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Weekly net (excl. matchdays): {netWeekly >= 0 ? "+" : ""}
            {formatMoney(netWeekly)}/wk
          </p>
        </div>
      </div>

      {/* Facilities */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-base font-bold">Club Facilities</h3>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {FACILITY_INFO.map((fac) => {
            const level = ops.facilities[fac.key];
            const cost = getFacilityUpgradeCost(fac.key, level);
            const maxed = level >= 5;
            return (
              <div
                key={fac.key}
                className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold">{fac.title}</p>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      Lv. {level}/5
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{fac.effect}</p>
                </div>

                <button
                  type="button"
                  disabled={maxed || ops.cashBalanceEur < cost}
                  onClick={() => setUpgradeTarget(fac.key)}
                  className="mt-4 w-full rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  {maxed ? "Max Level" : `Upgrade (${formatMoney(cost)})`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sponsors */}
      <section className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            Active Sponsors ({ops.sponsors.length}/3)
          </h3>
          <ul className="mt-3 space-y-2 text-xs">
            {ops.sponsors.map((sp) => (
              <li
                key={sp.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-950/60"
              >
                <div>
                  <p className="font-bold">{sp.name}</p>
                  <p className="text-[11px] text-slate-500 capitalize">
                    {sp.tier} partner · Expires {sp.expiresSeason}
                  </p>
                </div>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {formatMoney(sp.annualValueEur)}/yr
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
          <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            Available Sponsor Offers
          </h3>
          {ops.availableSponsorOffers.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No new sponsor offers available right now.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {ops.availableSponsorOffers.map((sp) => (
                <li
                  key={sp.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 dark:border-slate-800"
                >
                  <div>
                    <p className="font-bold">{sp.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {formatMoney(sp.annualValueEur)}/yr · Until {sp.expiresSeason}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={ops.sponsors.length >= 3}
                    onClick={() => signSponsorAction(sp.id)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                  >
                    Sign
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Financial Ledger */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Recent Transactions
        </h3>
        {ops.ledger.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No transactions logged yet. Weekly wages, sponsors, and matchday gate receipts appear here.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
            {ops.ledger.slice(0, 15).map((tx) => (
              <li key={tx.id} className="flex items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium">{tx.description}</p>
                  <p className="text-[11px] text-slate-400">
                    {tx.date} · {tx.category}
                  </p>
                </div>
                <span
                  className={`font-mono font-bold ${
                    tx.type === "income"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  }`}
                >
                  {tx.type === "income" ? "+" : "-"}
                  {formatMoney(tx.amountEur)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(upgradeTarget)}
        title="Upgrade Club Facility?"
        message={
          upgradeTarget
            ? `Spend ${formatMoney(getFacilityUpgradeCost(upgradeTarget, ops.facilities[upgradeTarget]))} from club cash to upgrade ${upgradeTarget} to Level ${ops.facilities[upgradeTarget] + 1}?`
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
