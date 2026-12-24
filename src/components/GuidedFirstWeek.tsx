"use client";

import { useGameStore } from "@/store/gameStore";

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
      title: "1. Set Your Team",
      desc: "Open Tactics & tap Pick Best XI or tweak your formation.",
      actionLabel: "Go to Tactics",
      onAction: () => {
        setSquadSubTab("tactics");
        setActiveTab("squad");
      },
    },
    {
      key: "playMatch" as const,
      done: tutorialSteps.playMatch,
      title: "2. Play First Match",
      desc: "Advance to matchday, manage mentality & subs, and reach Full-Time.",
      actionLabel: "Stay on Home",
      onAction: () => setActiveTab("home"),
    },
    {
      key: "makeTransfer" as const,
      done: tutorialSteps.makeTransfer,
      title: "3. Scout or Bid",
      desc: "Explore the Transfers market, scout a player, or submit an offer.",
      actionLabel: "Go to Transfers",
      onAction: () => setActiveTab("transfers"),
    },
    {
      key: "checkFinances" as const,
      done: tutorialSteps.checkFinances,
      title: "4. Check Finances",
      desc: "Review your cash balance, sponsors, and facility upgrades.",
      actionLabel: "Go to Finances",
      onAction: () => {
        setClubSubTab("finances");
        setActiveTab("club");
      },
    },
  ];

  const completedCount = items.filter((i) => i.done).length;
  const allDone = completedCount === items.length;

  return (
    <section
      aria-label="Guided first week checklist"
      className="rounded-2xl border border-sky-500/30 bg-sky-50/70 p-4 shadow-xs dark:border-sky-500/30 dark:bg-sky-950/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
            Guided First Week · {completedCount}/4 Complete
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {allDone
              ? "Great job! You have mastered the core manager loop. Replay anytime from Help."
              : "Complete these four quick steps to get comfortable running your club."}
          </p>
        </div>
        <button
          type="button"
          onClick={skipTutorial}
          className="rounded-lg border border-sky-400/50 px-3 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:text-sky-200 dark:hover:bg-sky-900/50"
        >
          {allDone ? "Dismiss" : "Skip Tutorial"}
        </button>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.key}
            className={`flex flex-col justify-between rounded-xl border p-3 text-xs ${
              item.done
                ? "border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30"
                : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80"
            }`}
          >
            <div>
              <p className="font-bold">
                {item.done ? "✓ " : ""}
                {item.title}
              </p>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{item.desc}</p>
            </div>
            {!item.done && (
              <button
                type="button"
                onClick={item.onAction}
                className="mt-2.5 self-start rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-700"
              >
                {item.actionLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
