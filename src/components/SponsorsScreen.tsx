"use client";

import { useGameStore } from "@/store/gameStore";
import { formatMoney } from "@/ui/readings";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";

export function SponsorsScreen() {
  const ops = useGameStore((s) => s.career?.clubOps);
  const signSponsorAction = useGameStore((s) => s.signSponsorAction);
  if (!ops) return null;
  const full = ops.sponsors.length >= 3;
  const row = "flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5";

  return (
    <div className="space-y-4">
      <Panel className="overflow-hidden">
        <SectionBar title="Signed" subtitle={`${ops.sponsors.length} of 3 places filled`} />
        <ul className="divide-y divide-[var(--border)]">
          {ops.sponsors.map((sp) => (
            <li key={sp.id} className={row}>
              <span>
                <span className="block font-semibold">{sp.name}</span>
                <span className="block text-xs text-[var(--muted)]">Until {sp.expiresSeason}</span>
              </span>
              <span className="tabular-nums">{formatMoney(sp.annualValueEur)} a year</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel className="overflow-hidden">
        <SectionBar
          title="Offers"
          subtitle={
            ops.availableSponsorOffers.length === 0
              ? "No new offers right now."
              : full
                ? "All three places are taken. Wait for a deal to end."
                : undefined
          }
          className={ops.availableSponsorOffers.length === 0 ? "pb-5" : ""}
        />
        <ul className="divide-y divide-[var(--border)]">
          {ops.availableSponsorOffers.map((sp) => (
            <li key={sp.id} className={row}>
              <span>
                <span className="block font-semibold">{sp.name}</span>
                <span className="block text-xs text-[var(--muted)]">
                  {formatMoney(sp.annualValueEur)} a year until {sp.expiresSeason}
                </span>
              </span>
              <Button disabled={full} onClick={() => signSponsorAction(sp.id)}>
                Sign
              </Button>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
