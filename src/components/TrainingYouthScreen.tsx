"use client";

import { useState } from "react";
import {
  getAgeOnDate,
  type TrainingFocus,
  type TrainingIntensity,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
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
  { id: "light", label: "Light", desc: "No fitness drain, modest growth" },
  { id: "medium", label: "Medium", desc: "Balanced growth & mild fatigue" },
  { id: "high", label: "High", desc: "Fastest growth, higher fatigue on Mondays" },
];

export function TrainingYouthScreen() {
  const career = useGameStore((s) => s.career);
  const setTrainingPlanAction = useGameStore((s) => s.setTrainingPlanAction);
  const promoteYouthAction = useGameStore((s) => s.promoteYouthAction);

  const [promoteId, setPromoteId] = useState<string | null>(null);

  if (!career) return null;
  const ops = career.clubOps;
  const coach = ops.staff.find((s) => s.role === "coach");
  const youthCoach = ops.staff.find((s) => s.role === "youth_coach");

  return (
    <div className="space-y-5">
      {/* Weekly Training Plan */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">Weekly Training Plan</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Training runs every Monday. Training Ground Lv.{ops.facilities.training} · Coach Rating:{" "}
              <strong>{coach?.rating ?? "None"}</strong>
            </p>
          </div>
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Focus</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {FOCUS_OPTIONS.map((opt) => {
              const active = ops.trainingFocus === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTrainingPlanAction(opt.id, ops.trainingIntensity)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Intensity</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {INTENSITY_OPTIONS.map((opt) => {
              const active = ops.trainingIntensity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTrainingPlanAction(ops.trainingFocus, opt.id)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Youth Academy */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">Youth Academy Prospects ({ops.youthProspects.length})</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Academy Lv.{ops.facilities.academy} · Youth Coach Rating:{" "}
              <strong>{youthCoach?.rating ?? "None"}</strong>. Promote prospects onto €2K/wk senior contracts.
            </p>
          </div>
        </div>

        {ops.youthProspects.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">
            All current academy prospects have been promoted. New prospects arrive at season rollover.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ops.youthProspects.map((prospect) => {
              const age = getAgeOnDate(prospect.dateOfBirth, career.currentDate);
              return (
                <div
                  key={prospect.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-emerald-600/15 px-2 py-0.5 font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        {prospect.position}
                      </span>
                      <span className="text-xs text-slate-500">
                        Age {age} · {prospect.preferredFoot} foot
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-bold">
                      {prospect.firstName} {prospect.lastName}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      <TermHint termKey="OVR" />: <strong>{prospect.estimatedOvr}</strong> ·{" "}
                      <TermHint termKey="POT" />:{" "}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {prospect.potential}
                      </strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPromoteId(prospect.id)}
                    className="mt-3 w-full rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    Promote to First Team
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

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
