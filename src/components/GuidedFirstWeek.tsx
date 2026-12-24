"use client";

import { useGameStore, type TutorialSteps } from "@/store/gameStore";
import { needsAnswer } from "@/engine";
import { StoryBody } from "./StoryCard";
import { Button } from "./ui/Buttons";
import { Panel } from "./ui/BroadcastPrimitives";

export const GUIDE_ORDER: ReadonlyArray<{ key: keyof TutorialSteps; title: string; why: string }> = [
  {
    key: "pickTeam",
    title: "Pick your team",
    why: "Eleven players start and seven sit on the bench. Let your assistant choose the strongest fit players, or do it yourself.",
  },
  {
    key: "setTactic",
    title: "Choose how you want to play",
    why: "One setting matters most: how much risk the team takes. You can change it any time, even during a match.",
  },
  {
    key: "decide",
    title: "Answer the board",
    why: "Messages in your inbox sometimes need an answer. Each choice shows its price before you commit.",
  },
  {
    key: "playMatch",
    title: "Play your first match",
    why: "Continue moves the calendar to matchday. During the match, make a substitution or shout an instruction and watch what changes.",
  },
];

/** The first week, one step at a time, using the real controls. */
export function GuidedFirstWeek() {
  const dismissed = useGameStore((s) => s.tutorialDismissed);
  const steps = useGameStore((s) => s.tutorialSteps);
  const skipTutorial = useGameStore((s) => s.skipTutorial);
  const pickBestXI = useGameStore((s) => s.pickBestXI);
  const setMentality = useGameStore((s) => s.setMentality);
  const openTarget = useGameStore((s) => s.openTarget);
  const welcome = useGameStore((s) => s.career?.news.find((n) => n.kind === "welcome"));

  const index = GUIDE_ORDER.findIndex((g) => !steps[g.key]);
  if (dismissed || index === -1) return null;
  const step = GUIDE_ORDER[index];

  return (
    <Panel accentColor="var(--accent)" className="p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold text-[var(--accent)]">
          First week, step {index + 1} of {GUIDE_ORDER.length}
        </p>
        <Button kind="quiet" onClick={skipTutorial} className="-my-2 text-[var(--muted)]">
          Skip the guide
        </Button>
      </div>
      <div className="mt-1 flex gap-1" aria-hidden="true">
        {GUIDE_ORDER.map((g) => (
          <span
            key={g.key}
            className={`h-1 flex-1 ${steps[g.key] ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"}`}
          />
        ))}
      </div>
      <h2 className="mt-3 text-base font-extrabold tracking-tight">{step.title}</h2>
      <p className="mt-1 max-w-prose text-[13px] leading-relaxed text-[var(--muted)]">{step.why}</p>

      <div className="mt-3">
        {step.key === "pickTeam" && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={pickBestXI}>Pick the best team for me</Button>
            <Button onClick={() => openTarget("tactics")}>Choose it myself</Button>
          </div>
        )}
        {step.key === "setTactic" && (
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ["defensive", "Careful", "Harder to beat, fewer chances."],
                ["balanced", "Balanced", "A bit of both. A safe start."],
                ["attacking", "Go for it", "More chances, more space behind."],
              ] as const
            ).map(([id, label, effect]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMentality(id)}
                className="min-h-[44px] border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-2.5 text-left hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <span className="block text-[13px] font-bold">{label}</span>
                <span className="block text-xs text-[var(--muted)]">{effect}</span>
              </button>
            ))}
          </div>
        )}
        {step.key === "decide" && welcome && needsAnswer(welcome) && <StoryBody item={welcome} />}
      </div>
    </Panel>
  );
}
