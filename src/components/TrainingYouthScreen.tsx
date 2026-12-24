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
  { id: "light", label: "Light", desc: "Zero fitness cost, steady growth" },
  { id: "medium", label: "Medium", desc: "Balanced growth & mild fatigue" },
  { id: "high", label: "High", desc: "Fastest growth, higher Monday fatigue" },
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
          eyebrow="Monday Development Cycle"
          title="Weekly Training Plan"
          subtitle={`Training Ground Lv.${ops.facilities.training}/5 · Coach Rating: ${coach?.rating ?? "None"}`}
        />

        <div className="space-y-4 p-4 text-xs">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
              Training Focus
            </p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {FOCUS_OPTIONS.map((opt) => {
                const active = ops.trainingFocus === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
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
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
              Session Intensity
            </p>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
              {INTENSITY_OPTIONS.map((opt) => {
                const active = ops.trainingIntensity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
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
          eyebrow="Academy Intake"
          title={`Youth Prospects (${ops.youthProspects.length})`}
          subtitle={`Academy Lv.${ops.facilities.academy}/5 · Youth Coach Rating: ${youthCoach?.rating ?? "None"}`}
        />
        <div className="p-4">
          {ops.youthProspects.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">
              All current academy prospects have been promoted. Fresh prospects arrive at season rollover.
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
                          <span className="bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[var(--accent-contrast)]">
                            {prospect.position}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--muted)]">
                            AGE {age} · {prospect.preferredFoot}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm font-bold">
                          {prospect.firstName} {prospect.lastName}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[var(--muted)]">
                          <TermHint termKey="OVR" /> <strong className="text-[var(--foreground)]">{prospect.estimatedOvr}</strong> ·{" "}
                          <TermHint termKey="POT" /> <strong className="text-[var(--accent)]">{prospect.potential}</strong>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPromoteId(prospect.id)}
                      className="mt-3 min-h-[44px] w-full bg-[var(--accent)] px-3 text-xs font-extrabold uppercase text-[var(--accent-contrast)] hover:brightness-110"
                    >
                      Promote (€2K/wk)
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
        title="Promote Academy Prospect?"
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
