"use client";

import { useState } from "react";
import { getFacilityUpgradeCost, type FacilityKey } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatMoney } from "@/ui/readings";
import { ConfirmDialog } from "./ConfirmDialog";
import { HairlineMeter, Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";

const FACILITIES: ReadonlyArray<{ key: FacilityKey; title: string; effect: string }> = [
  { key: "training", title: "Training ground", effect: "A higher level helps players under 28 improve faster." },
  { key: "academy", title: "Youth academy", effect: "A higher level brings better young players each summer." },
  { key: "stadium", title: "Stadium", effect: "Each level adds 3,500 seats, so more ticket money at home." },
];

export function FacilitiesScreen() {
  const ops = useGameStore((s) => s.career?.clubOps);
  const upgradeFacilityAction = useGameStore((s) => s.upgradeFacilityAction);
  const [target, setTarget] = useState<FacilityKey | null>(null);
  if (!ops) return null;
  const chosen = FACILITIES.find((f) => f.key === target);

  return (
    <div className="space-y-4">
      <p className="text-sm">
        You have <strong>{formatMoney(ops.cashBalanceEur)}</strong> in the bank.
      </p>
      <Panel className="divide-y divide-[var(--border)]">
        {FACILITIES.map((f) => {
          const level = ops.facilities[f.key];
          const cost = getFacilityUpgradeCost(f.key, level);
          const maxed = level >= 5;
          const short = !maxed && ops.cashBalanceEur < cost;
          return (
            <div key={f.key} className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4 sm:p-5">
              <div className="min-w-0 flex-1 basis-60">
                <h2 className="text-base font-bold">{f.title}</h2>
                <p className="mt-0.5 text-sm text-[var(--muted)]">{maxed ? "As good as it gets." : f.effect}</p>
                <div className="mt-3 flex max-w-xs items-center gap-3 text-xs">
                  <HairlineMeter value={level} max={5} />
                  <span className="shrink-0 tabular-nums">Level {level} of 5</span>
                </div>
              </div>
              {!maxed && (
                <div className="text-right">
                  <Button disabled={short} onClick={() => setTarget(f.key)}>
                    Upgrade for {formatMoney(cost)}
                  </Button>
                  {short && <p className="mt-1 text-xs text-[var(--muted)]">Not enough in the bank</p>}
                </div>
              )}
            </div>
          );
        })}
      </Panel>
      <ConfirmDialog
        open={Boolean(chosen)}
        title="Start building?"
        message={
          chosen
            ? `Taking the ${chosen.title.toLowerCase()} to level ${ops.facilities[chosen.key] + 1} costs ${formatMoney(getFacilityUpgradeCost(chosen.key, ops.facilities[chosen.key]))}. The money leaves the bank today.`
            : ""
        }
        confirmLabel="Start building"
        onConfirm={() => {
          if (target) upgradeFacilityAction(target);
          setTarget(null);
        }}
        onCancel={() => setTarget(null)}
      />
    </div>
  );
}
