"use client";

import { useState } from "react";
import {
  getAgeOnDate,
  playerName,
  selectDressingRoomLeaders,
  type TrainingFocus,
  type TrainingIntensity,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { HairlineMeter, Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";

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
    <div className="space-y-1 px-2 pb-3 sm:px-3">
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <label
            key={opt.id}
            className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition-colors ${
              active
                ? "border-[#FACC15] bg-[#FACC15]/12"
                : "border-transparent hover:bg-[var(--surface-2)]"
            }`}
          >
            <input
              type="radio"
              name={name}
              checked={active}
              onChange={() => onChange(opt.id)}
              className="h-5 w-5 shrink-0 accent-[#FACC15]"
            />
            <span className="min-w-0">
              <span className="display block text-base tracking-wide">{opt.label}</span>
              <span className="block text-xs text-[var(--muted)]">{opt.desc}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

export function TrainingScreen() {
  const career = useGameStore((s) => s.career);
  const setTrainingPlanAction = useGameStore((s) => s.setTrainingPlanAction);
  const setMentoringPairAction = useGameStore((s) => s.setMentoringPairAction);
  const removeMentoringPairAction = useGameStore((s) => s.removeMentoringPairAction);

  const [mentorId, setMentorId] = useState("");
  const [menteeId, setMenteeId] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  if (!career) return null;
  const ops = career.clubOps;
  const coach = ops.staff.find((s) => s.role === "coach");

  const squad = career.database.players.filter((p) => p.clubId === career.userClubId);
  const playersById = new Map(squad.map((p) => [p.id, p]));
  const mentors = squad.filter((p) => getAgeOnDate(p.dateOfBirth, career.currentDate) >= 27);
  const mentees = squad.filter((p) => getAgeOnDate(p.dateOfBirth, career.currentDate) <= 22);
  const leaderIds = selectDressingRoomLeaders(squad);
  const leaders = leaderIds.map((id) => playersById.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const cohesion = career.dressingRoom?.cohesion ?? 72;
  const pairs = career.dressingRoom?.mentoringPairs ?? [];

  const fieldCls = "min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 text-sm font-semibold text-[var(--foreground)]";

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

      <Panel className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Dressing Room &amp; Mentoring</h3>
            <p className="text-xs text-[var(--muted)]">
              Pair veterans (27+) with young talents (U22) to accelerate composure, decisions, and professionalism every Monday.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--muted)]">Cohesion</span>
            <div className="w-24">
              <HairlineMeter value={cohesion} tone="auto" />
            </div>
            <span className="font-bold tabular-nums">{cohesion}%</span>
          </div>
        </div>

        {leaders.length > 0 && (
          <p className="text-xs text-[var(--muted)]">
            Team Leaders:{" "}
            <span className="font-semibold text-[var(--foreground)]">
              {leaders.map((l) => playerName(l)).join(", ")}
            </span>
          </p>
        )}

        {pairs.length > 0 && (
          <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
            {pairs.map((pair) => {
              const m = playersById.get(pair.mentorId);
              const y = playersById.get(pair.menteeId);
              return (
                <li key={pair.menteeId} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span>
                    <strong>{m ? playerName(m) : "Veteran"}</strong> mentoring{" "}
                    <strong>{y ? playerName(y) : "Youth"}</strong>
                  </span>
                  <Button onClick={() => removeMentoringPairAction(pair.menteeId)}>Remove</Button>
                </li>
              );
            })}
          </ul>
        )}

        {mentors.length > 0 && mentees.length > 0 ? (
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <select
              aria-label="Select veteran mentor"
              value={mentorId}
              onChange={(e) => setMentorId(e.target.value)}
              className={fieldCls}
            >
              <option value="">Choose mentor (27+)...</option>
              {mentors.map((p) => (
                <option key={p.id} value={p.id}>
                  {playerName(p)} ({p.positions.primary}, {getAgeOnDate(p.dateOfBirth, career.currentDate)})
                </option>
              ))}
            </select>
            <select
              aria-label="Select young mentee"
              value={menteeId}
              onChange={(e) => setMenteeId(e.target.value)}
              className={fieldCls}
            >
              <option value="">Choose youth (U22)...</option>
              {mentees.map((p) => (
                <option key={p.id} value={p.id}>
                  {playerName(p)} ({p.positions.primary}, {getAgeOnDate(p.dateOfBirth, career.currentDate)})
                </option>
              ))}
            </select>
            <Button
              kind="primary"
              disabled={!mentorId || !menteeId}
              onClick={() => {
                const res = setMentoringPairAction(mentorId, menteeId);
                setMsg(res.message);
                if (res.ok) {
                  setMentorId("");
                  setMenteeId("");
                }
              }}
            >
              Pair
            </Button>
          </div>
        ) : (
          <p className="text-xs text-[var(--muted)]">
            You need at least one senior player (27+) and one young talent (22 or under) in your squad to set up mentoring.
          </p>
        )}
        {msg && <p className="text-xs text-[var(--muted)]">{msg}</p>}
      </Panel>

      <p className="max-w-prose text-sm text-[var(--muted)]">
        Training runs every Monday.{" "}
        {coach ? `${coach.name}, rated ${coach.rating}, leads it` : "You have no coach, so progress is slow"} at a level{" "}
        {ops.facilities.training} training ground.
      </p>
    </div>
  );
}
