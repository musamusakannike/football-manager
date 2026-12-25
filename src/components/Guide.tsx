"use client";

import { needsAnswer } from "@/engine";
import { useGameStore, type TutorialSteps } from "@/store/gameStore";
import type { MainTab, SubTab } from "@/ui/nav";
import { Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { CheckIcon, ChevronIcon } from "./ui/Icons";

type GuideKey = Exclude<keyof TutorialSteps, "coach">;

export const GUIDE_STEPS: ReadonlyArray<{ key: GuideKey; short: string; title: string; why: string }> = [
  {
    key: "pickTeam",
    short: "Pick your team",
    title: "First, pick your team",
    why: "Eleven players start the match. Your assistant can choose the strongest ones for you.",
  },
  {
    key: "setTactic",
    short: "Choose a style",
    title: "How should they play?",
    why: "You can change this at any time, even during a match.",
  },
  {
    key: "decide",
    short: "Answer the board",
    title: "The board has a question",
    why: "How do you want to be judged this season?",
  },
  {
    key: "playMatch",
    short: "Play a match",
    title: "You are ready for your first match",
    why: "Press the button to move to matchday. It stops on the way if something needs you.",
  },
];

/** Which step the player is on: 0 to 3, "done" once all are finished, or null when the guide is off. */
export function useGuideStep(): number | "done" | null {
  const dismissed = useGameStore((s) => s.tutorialDismissed);
  const steps = useGameStore((s) => s.tutorialSteps);
  if (dismissed) return null;
  const index = GUIDE_STEPS.findIndex((g) => !steps[g.key]);
  return index === -1 ? "done" : index;
}

/** A big, tactile choice card with its consequence underneath. */
export function ChoiceCard({ label, effect, onClick }: { label: string; effect: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[72px] w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3.5 text-left transition-all hover:border-[#FACC15] hover:bg-[var(--surface-hover)]"
    >
      <span className="min-w-0 flex-1">
        <span className="display block text-base tracking-wide">{label}</span>
        <span className="mt-0.5 block text-sm leading-snug text-[var(--muted)]">{effect}</span>
      </span>
      <ChevronIcon size={18} className="shrink-0 text-[var(--muted)]" />
    </button>
  );
}

/** Steps one to three: the only thing on the Hub until they are done. */
export function GuideCard({ step }: { step: 0 | 1 | 2 }) {
  const managerName = useGameStore((s) => s.career?.managerName ?? "");
  const skipTutorial = useGameStore((s) => s.skipTutorial);
  const completeTutorialStep = useGameStore((s) => s.completeTutorialStep);
  const pickBestXI = useGameStore((s) => s.pickBestXI);
  const setMentality = useGameStore((s) => s.setMentality);
  const answerStory = useGameStore((s) => s.answerStory);
  const openTarget = useGameStore((s) => s.openTarget);
  const question = useGameStore((s) => s.career?.news.find((n) => n.kind === "welcome" && needsAnswer(n)));
  const { key, title, why } = GUIDE_STEPS[step];

  return (
    <Panel className="mx-auto max-w-2xl border-2 border-[#345388] p-5 sm:p-8">
      <ol aria-label="First week" className="flex gap-2">
        {GUIDE_STEPS.map((g, i) => (
          <li key={g.key} aria-current={i === step ? "step" : undefined} className="min-w-0 flex-1">
            <span className={`block h-2 rounded-full ${i <= step ? "bg-[#FACC15]" : "bg-[var(--surface-hover)]"}`} />
            <span className={`mt-2 hidden items-center gap-1 text-xs font-bold sm:flex ${i === step ? "text-[var(--foreground)]" : "text-[var(--muted)]"}`}>
              {i < step && <CheckIcon size={14} className="text-[var(--good)]" />}
              {g.short}
            </span>
          </li>
        ))}
      </ol>

      <div key={key} className="animate-broadcast-in">
        {step === 0 && managerName && (
          <p className="mt-7 text-xs font-extrabold uppercase tracking-widest text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#2563EB]">
            Welcome to the dugout, {managerName}
          </p>
        )}
        <h1 className={`display text-3xl sm:text-4xl ${step === 0 && managerName ? "mt-1" : "mt-7"}`}>{title}</h1>
        <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-[var(--muted)]">
          {key === "decide" && !question ? "You have already answered. Nothing more to do here." : why}
        </p>

        <div className="mt-6 space-y-2.5">
          {key === "pickTeam" && (
            <>
              <Button kind="primary" onClick={pickBestXI} className="min-h-[54px] w-full text-base">
                Pick the best team for me
              </Button>
              <Button kind="secondary" onClick={() => openTarget("tactics")} className="min-h-[54px] w-full text-base">
                Open Visual Tactics &amp; pick myself
              </Button>
            </>
          )}
          {key === "setTactic" && (
            <>
              <ChoiceCard label="Careful" effect="Harder to beat, but fewer chances to score." onClick={() => setMentality("defensive")} />
              <ChoiceCard label="Balanced" effect="A bit of both. Fine-tune all 5 visual attack phases anytime." onClick={() => setMentality("balanced")} />
              <ChoiceCard label="Go for it" effect="More chances to score, more space behind you." onClick={() => setMentality("attacking")} />
            </>
          )}
          {key === "decide" &&
            (question ? (
              question.choices!.map((c) => (
                <ChoiceCard key={c.id} label={c.label} effect={c.effect} onClick={() => answerStory(question.id, c.id)} />
              ))
            ) : (
              <Button kind="primary" onClick={() => completeTutorialStep("decide")} className="min-h-[54px] w-full text-base">
                Next
              </Button>
            ))}
        </div>
      </div>

      <Button kind="quiet" onClick={skipTutorial} className="mt-5 !px-0 font-normal text-[var(--muted)]">
        Skip the guide
      </Button>
    </Panel>
  );
}

/** Follows the player onto other screens, so the way back is never lost. */
export function GuideBar() {
  const step = useGuideStep();
  const sub = useGameStore((s) => s.subTabs[s.activeTab]);
  const go = useGameStore((s) => s.go);
  const completeTutorialStep = useGameStore((s) => s.completeTutorialStep);
  if (step === null || step === "done") return null;
  const picking = GUIDE_STEPS[step].key === "pickTeam" && sub === "tactics";

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border border-[#345388] bg-[#0B162C] px-4 py-3 text-white shadow-md">
      <p className="text-sm">
        <strong className="text-[#FACC15]">
          Step {step + 1} of {GUIDE_STEPS.length}.
        </strong>{" "}
        {picking ? "Tap or drag players to swap, or step through the 5 visual tactics arrows." : `${GUIDE_STEPS[step].short} on the Hub.`}
      </p>
      <Button
        kind="primary"
        onClick={() => {
          if (picking) completeTutorialStep("pickTeam");
          go("home", "today");
        }}
      >
        {picking ? "My team is ready" : "Back to the guide"}
      </Button>
    </div>
  );
}

const WHERE_NEXT: ReadonlyArray<{ label: string; effect: string; to: [MainTab, SubTab] }> = [
  { label: "Visual Tactics & Shape", effect: "Live pitch arrows, 5 attack phases, Formation Creator & Effectiveness", to: ["squad", "tactics"] },
  { label: "Read the Press", effect: "4 fictional newspapers, transfer strip & shareable PNG front pages", to: ["home", "press"] },
  { label: "Sign someone new", effect: "Scout, negotiate deals & watch targets in the Market", to: ["transfers", "market"] },
];

/** Shown once, after the first match. */
export function GuideFinished() {
  const go = useGameStore((s) => s.go);
  const skipTutorial = useGameStore((s) => s.skipTutorial);
  return (
    <Panel className="border-2 border-[#345388] p-5">
      <h2 className="display text-2xl">THAT IS THE WHOLE GAME: PREPARE, PLAY, DOMINATE</h2>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-[var(--muted)]">
        The yellow button always takes you forward — with Breaking News alerts and Line-up Reveals on big days. Explore these next:
      </p>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
        {WHERE_NEXT.map((w) => (
          <ChoiceCard key={w.label} label={w.label} effect={w.effect} onClick={() => go(...w.to)} />
        ))}
      </div>
      <Button kind="ghost" onClick={skipTutorial} className="mt-4">
        Got it
      </Button>
    </Panel>
  );
}
