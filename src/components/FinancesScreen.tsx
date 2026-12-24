"use client";

import { useState } from "react";
import { getClubWeeklyWageTotal, getFacilityUpgradeCost, type FacilityKey } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatDate, formatMoney } from "@/ui/readings";
import { HairlineMeter, Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { ConfirmDialog } from "./ConfirmDialog";

const FACILITY_INFO: ReadonlyArray<{ key: FacilityKey; title: string; effect: string }> = [
  { key: "training", title: "Training Ground", effect: "Players under 28 improve faster every week." },
  { key: "academy", title: "Youth Academy", effect: "Next summer brings better young players." },
  { key: "stadium", title: "Stadium", effect: "3,500 more seats, so more ticket money at home." },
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
          <p className="text-xs font-semibold text-[var(--muted)]">
            Cash in the bank
          </p>
          <p
            className={`mt-1 tabular-nums text-2xl font-black ${
              ops.cashBalanceEur >= 0 ? "text-[var(--accent)]" : "text-[var(--danger)]"
            }`}
          >
            {formatMoney(ops.cashBalanceEur)}
          </p>
        </div>
        <div className="bg-[var(--surface)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">
            Sponsors pay each week
          </p>
          <p className="mt-1 tabular-nums text-xl font-extrabold text-[var(--accent)]">
            +{formatMoney(sponsorWeekly)}/wk
          </p>
        </div>
        <div className="bg-[var(--surface)] p-4">
          <p className="text-xs font-semibold text-[var(--muted)]">
            Wages cost each week
          </p>
          <p className="mt-1 tabular-nums text-xl font-extrabold text-[var(--danger)]">
            -{formatMoney(playerWages + staffWages)}/wk
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--muted)]">
            Before ticket sales: {netWeekly >= 0 ? "+" : ""}
            {formatMoney(netWeekly)}/wk
          </p>
        </div>
      </div>

      {/* Club Infrastructure */}
      <Panel>
        <SectionBar title="Build the club" />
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
                    <span className="text-xs font-extrabold text-[var(--accent)]">
                      Level {level} of 5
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
                  className="mt-4 min-h-[44px] w-full bg-[var(--accent)] px-3 text-xs font-extrabold text-[var(--accent-contrast)] hover:brightness-110 disabled:opacity-40"
                >
                  {maxed ? "Fully built" : `Upgrade for ${formatMoney(cost)}`}
                </button>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Commercial Sponsors */}
      <div className="grid gap-4 md:grid-cols-2">
        <Panel>
          <SectionBar title={`Your sponsors (${ops.sponsors.length} of 3)`} />
          <ul className="divide-y divide-[var(--border)] p-4 text-xs">
            {ops.sponsors.map((sp) => (
              <li key={sp.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div>
                  <p className="font-bold">{sp.name}</p>
                  <p className="text-[11px] text-[var(--muted)]">
                    {sp.tier} partner until {sp.expiresSeason}
                  </p>
                </div>
                <span className="tabular-nums font-extrabold text-[var(--accent)]">
                  {formatMoney(sp.annualValueEur)}/yr
                </span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel>
          <SectionBar title="Sponsor offers" />
          <div className="p-4 text-xs">
            {ops.availableSponsorOffers.length === 0 ? (
              <p className="text-[var(--muted)]">No new offers right now.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
                {ops.availableSponsorOffers.map((sp) => (
                  <li key={sp.id} className="flex items-center justify-between gap-2 p-3">
                    <div>
                      <p className="font-bold">{sp.name}</p>
                      <p className="text-[11px] text-[var(--muted)]">
                        {formatMoney(sp.annualValueEur)}/yr · Until {sp.expiresSeason}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={ops.sponsors.length >= 3}
                      onClick={() => signSponsorAction(sp.id)}
                      className="min-h-[44px] bg-[var(--accent)] px-3.5 text-xs font-extrabold text-[var(--accent-contrast)] disabled:opacity-40"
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
        <SectionBar title="Money in and out" />
        <div className="p-4 text-xs">
          {ops.ledger.length === 0 ? (
            <p className="text-[var(--muted)]">
              Wages, sponsor money, and ticket sales appear here every week.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {ops.ledger.slice(0, 15).map((tx) => (
                <li key={tx.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{tx.description}</p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {formatDate(tx.date)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 tabular-nums font-extrabold ${
                      tx.type === "income" ? "text-[var(--accent)]" : "text-[var(--danger)]"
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
        title="Start building?"
        message={
          upgradeTarget
            ? `Spend ${formatMoney(getFacilityUpgradeCost(upgradeTarget, ops.facilities[upgradeTarget]))} to take the ${upgradeTarget} to level ${ops.facilities[upgradeTarget] + 1}? The money leaves the bank today.`
            : ""
        }
        confirmLabel="Start building"
        onConfirm={() => {
          if (upgradeTarget) upgradeFacilityAction(upgradeTarget);
          setUpgradeTarget(null);
        }}
        onCancel={() => setUpgradeTarget(null)}
      />
    </div>
  );
}
