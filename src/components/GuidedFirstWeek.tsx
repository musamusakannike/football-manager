"use client";

import { useGameStore } from "@/store/gameStore";
import { CheckIcon } from "./ui/Icons";
import { Panel } from "./ui/BroadcastPrimitives";

export function GuidedFirstWeek() {
  const tutorialDismissed = useGameStore((s) => s.tutorialDismissed);
  const tutorialSteps = useGameStore((s) => s.tutorialSteps);
  const skipTutorial = useGameStore((s) => s.skipTutorial);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const setSquadSubTab = useGameStore((s) => s.setSquadSubTab);
  const setClubSubTab = useGameStore((s) => s.setClubSubTab);

  if (tutorialDismissed) return null;

  const items = [
    {
      key: "setTeam" as const,
      done: tutorialSteps.setTeam,
      title: "1. Set Tactics Board",
      desc: "Drag or tap players on the 2D pitch, tap Pick Best XI, and tune pressing & line.",
      actionLabel: "Open Tactics",
      onAction: () => {
        setSquadSubTab("tactics");
        setActiveTab("squad");
      },
    },
    {
      key: "playMatch" as const,
      done: tutorialSteps.playMatch,
      title: "2. Manage Matchday",
      desc: "Deliver a team talk, watch 2D highlights, tweak touchline tactics & subs, and face press.",
      actionLabel: "Stay on Hub",
      onAction: () => setActiveTab("home"),
    },
    {
      key: "makeTransfer" as const,
      done: tutorialSteps.makeTransfer,
      title: "3. Scout or Bid",
      desc: "Scout transfer targets, shortlist prospects, or submit permanent/loan bids.",
      actionLabel: "Open Market",
      onAction: () => setActiveTab("transfers"),
    },
    {
      key: "checkFinances" as const,
      done: tutorialSteps.checkFinances,
      title: "4. Review Finances",
      desc: "Inspect club cash, weekly wages, sponsor deals, and facility upgrades.",
      actionLabel: "Open Finances",
      onAction: () => {
        setClubSubTab("finances");
        setActiveTab("club");
      },
    },
  ];

  const completedCount = items.filter((i) => i.done).length;
  const allDone = completedCount === items.length;

  return (
    <Panel accentColor="var(--accent)" className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">
            Guided First Week · {completedCount}/4 Complete
          </p>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            {allDone
              ? "Induction complete. Replay this checklist anytime from Help."
              : "Complete these four manager essentials to master the control room."}
          </p>
        </div>
        <button
          type="button"
          onClick={skipTutorial}
          className="min-h-[44px] border border-[var(--border)] bg-[var(--surface-2)] px-3.5 text-xs font-bold hover:border-[var(--accent)]"
        >
          {allDone ? "Dismiss" : "Skip Guide"}
        </button>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.key}
            className={`flex flex-col justify-between border p-3 text-xs ${
              item.done
                ? "border-[var(--accent)]/60 bg-[var(--accent)]/10"
                : "border-[var(--border)] bg-[var(--surface-2)]"
            }`}
          >
            <div>
              <p className="flex items-center gap-1.5 font-bold">
                {item.done && <CheckIcon size={13} className="text-[var(--accent)]" />}
                <span>{item.title}</span>
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">{item.desc}</p>
            </div>
            {!item.done && (
              <button
                type="button"
                onClick={item.onAction}
                className="mt-2.5 min-h-[44px] self-start bg-[var(--accent)] px-3.5 text-[11px] font-extrabold uppercase text-[var(--accent-contrast)] hover:brightness-110"
              >
                {item.actionLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </Panel>
  );
}
