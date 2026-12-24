"use client";

import type { TrainingFocus, TrainingIntensity } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";

const FOCUS_OPTIONS: ReadonlyArray<{ id: TrainingFocus; label: string; desc: string }> = [
  { id: "balanced", label: "Balanced", desc: "A little of everything" },
  { id: "attacking", label: "Attacking", desc: "Finishing, shooting, dribbling, vision" },
  { id: "defending", label: "Defending", desc: "Tackling, marking, heading, positioning" },
  { id: "fitness", label: "Fitness", desc: "Pace, acceleration, stamina, strength" },
  { id: "tactical", label: "Tactical", desc: "Vision, decisions, composure, passing" },
];

const INTENSITY_OPTIONS: ReadonlyArray<{ id: TrainingIntensity; label: string; desc: string }> = [
  { id: "light", label: "Light", desc: "Legs stay fresh. Slower progress." },
  { id: "medium", label: "Medium", desc: "A little tiring, solid progress." },
  { id: "high", label: "High", desc: "Fastest progress. Tired legs and more injuries." },
];

function Options<T extends string>({
  name,
  options,
  value,
  onChange,
}: {
  name: string;
  options: ReadonlyArray<{ id: T; label: string; desc: string }>;
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="px-2 pb-3 sm:px-3">
      {options.map((opt) => (
        <label key={opt.id} className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-[var(--surface-2)]">
          <input
            type="radio"
            name={name}
            checked={value === opt.id}
            onChange={() => onChange(opt.id)}
            className="h-5 w-5 shrink-0 accent-[var(--foreground)]"
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{opt.label}</span>
            <span className="block text-xs text-[var(--muted)]">{opt.desc}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

export function TrainingScreen() {
  const ops = useGameStore((s) => s.career?.clubOps);
  const setTrainingPlanAction = useGameStore((s) => s.setTrainingPlanAction);
  if (!ops) return null;
  const coach = ops.staff.find((s) => s.role === "coach");

  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Panel>
          <SectionBar title="What to work on" />
          <Options name="focus" options={FOCUS_OPTIONS} value={ops.trainingFocus} onChange={(id) => setTrainingPlanAction(id, ops.trainingIntensity)} />
        </Panel>
        <Panel>
          <SectionBar title="How hard" />
          <Options name="intensity" options={INTENSITY_OPTIONS} value={ops.trainingIntensity} onChange={(id) => setTrainingPlanAction(ops.trainingFocus, id)} />
        </Panel>
      </div>
      <p className="max-w-prose text-sm text-[var(--muted)]">
        Training runs every Monday.{" "}
        {coach ? `${coach.name}, rated ${coach.rating}, leads it` : "You have no coach, so progress is slow"} at a level{" "}
        {ops.facilities.training} training ground.
      </p>
    </div>
  );
}
