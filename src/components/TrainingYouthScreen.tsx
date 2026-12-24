"use client";

import { useState } from "react";
import { getAgeOnDate, type TrainingFocus, type TrainingIntensity } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { PlayerAvatar } from "./assets/ProceduralAssets";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { ConfirmDialog } from "./ConfirmDialog";
import { TermHint } from "./TermHint";

const FOCUS_OPTIONS: ReadonlyArray<{ id: TrainingFocus; label: string; desc: string }> = [
  { id: "balanced", label: "Balanced", desc: "Passing, Stamina, Positioning, Composure" },
  { id: "attacking", label: "Attacking", desc: "Finishing, Shooting, Dribbling, Vision" },
  { id: "defending", label: "Defending", desc: "Tackling, Marking, Heading, Positioning" },
  { id: "fitness", label: "Fitness", desc: "Pace, Acceleration, Stamina, Strength" },
  { id: "tactical", label: "Tactical", desc: "Vision, Decisions, Composure, Passing" },
];

const INTENSITY_OPTIONS: ReadonlyArray<{ id: TrainingIntensity; label: string; desc: string }> = [
  { id: "light", label: "Light", desc: "Legs stay fresh. Slower progress." },
  { id: "medium", label: "Medium", desc: "A little tiring, solid progress." },
  { id: "high", label: "High", desc: "Fastest progress. Tired legs and more injuries." },
];

export function TrainingYouthScreen() {
  const career = useGameStore((s) => s.career);
  const setTrainingPlanAction = useGameStore((s) => s.setTrainingPlanAction);
  const promoteYouthAction = useGameStore((s) => s.promoteYouthAction);
  const [promoteId, setPromoteId] = useState<string | null>(null);

  if (!career) return null;
  const ops = career.clubOps;
  const userClub = career.database.clubs.find((c) => c.id === career.userClubId);
  const coach = ops.staff.find((s) => s.role === "coach");
  const youthCoach = ops.staff.find((s) => s.role === "youth_coach");

  return (
    <div className="space-y-4">
      <Panel>
        <SectionBar
          title="Weekly training"
          subtitle={`Runs every Monday. ${coach ? `${coach.name} (rated ${coach.rating}) leads it` : "No coach hired, so progress is slow"}, at a level ${ops.facilities.training} training ground.`}
        />

        <div className="space-y-4 p-4 text-xs">
          <div>
            <p className="text-xs font-semibold text-[var(--muted)]">
              What to work on
            </p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {FOCUS_OPTIONS.map((opt) => {
                const active = ops.trainingFocus === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTrainingPlanAction(opt.id, ops.trainingIntensity)}
                    className={`min-h-[60px] border p-3 text-left transition ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)]/12"
                        : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <p className="font-bold">{opt.label}</p>
                    <p className="mt-1 text-[11px] text-[var(--muted)]">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[var(--muted)]">
              How hard
            </p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
              {INTENSITY_OPTIONS.map((opt) => {
                const active = ops.trainingIntensity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTrainingPlanAction(ops.trainingFocus, opt.id)}
                    className={`min-h-[56px] border p-3 text-left transition ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)]/12"
                        : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <p className="font-bold">{opt.label}</p>
                    <p className="mt-1 text-[11px] text-[var(--muted)]">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Panel>

      <Panel>
        <SectionBar
          title={`Young players (${ops.youthProspects.length})`}
          subtitle={`Level ${ops.facilities.academy} academy${youthCoach ? `, run by ${youthCoach.name} (rated ${youthCoach.rating})` : ", with no youth coach"}. New players arrive each summer.`}
        />
        <div className="p-4">
          {ops.youthProspects.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">
              You have promoted everyone. A new group arrives next summer.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {ops.youthProspects.map((prospect) => {
                const age = getAgeOnDate(prospect.dateOfBirth, career.currentDate);
                return (
                  <div
                    key={prospect.id}
                    className="flex flex-col justify-between border border-[var(--border)] bg-[var(--surface-2)] p-3.5 text-xs"
                  >
                    <div className="flex items-start gap-2.5">
                      <PlayerAvatar
                        playerId={prospect.id}
                        primary={userClub?.colors.primary}
                        secondary={userClub?.colors.secondary}
                        size={42}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-extrabold text-[var(--accent-contrast)]">
                            {prospect.position}
                          </span>
                          <span className="text-[11px] text-[var(--muted)]">
                            Age {age}, {prospect.preferredFoot} foot
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm font-bold">
                          {prospect.firstName} {prospect.lastName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                          <TermHint termKey="OVR" /> <strong className="text-[var(--foreground)]">{prospect.estimatedOvr}</strong> ·{" "}
                          <TermHint termKey="POT" /> <strong className="text-[var(--accent)]">{prospect.potential}</strong>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPromoteId(prospect.id)}
                      className="mt-3 min-h-[44px] w-full bg-[var(--accent)] px-3 text-xs font-extrabold text-[var(--accent-contrast)] hover:brightness-110"
                    >
                      Promote for €2K a week
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Panel>

      <ConfirmDialog
        open={Boolean(promoteId)}
        title="Promote to the first team?"
        message="This signs the youth player to a 3-year first-team contract (€2,000/wk) and adds them to your senior squad."
        confirmLabel="Promote Player"
        onConfirm={() => {
          if (promoteId) promoteYouthAction(promoteId);
          setPromoteId(null);
        }}
        onCancel={() => setPromoteId(null)}
      />
    </div>
  );
}
