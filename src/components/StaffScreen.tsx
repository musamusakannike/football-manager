"use client";

import { useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { ConfirmDialog } from "./ConfirmDialog";

const ROLE_LABELS: Record<string, string> = {
  assistant: "Assistant Manager",
  coach: "First-Team Coach",
  scout: "Chief Scout",
  physio: "Head Physio",
  youth_coach: "Youth Coach",
};

export function StaffScreen() {
  const career = useGameStore((s) => s.career);
  const hireStaffAction = useGameStore((s) => s.hireStaffAction);
  const fireStaffAction = useGameStore((s) => s.fireStaffAction);

  const [fireTargetId, setFireTargetId] = useState<string | null>(null);

  if (!career) return null;
  const ops = career.clubOps;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Current Staff */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <h2 className="text-base font-bold">Backroom Staff ({ops.staff.length}/5)</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Hiring a specialist in an occupied role automatically replaces the current holder.
        </p>

        {ops.staff.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">No backroom staff hired.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {ops.staff.map((st) => (
              <li
                key={st.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
              >
                <div>
                  <p className="text-sm font-bold">{st.name}</p>
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                    {ROLE_LABELS[st.role] ?? st.role} · Rating {st.rating}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {st.specialty} · €{st.weeklyWageEur.toLocaleString()}/wk
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFireTargetId(st.id)}
                  className="rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  Release
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Staff Market */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <h2 className="text-base font-bold">Available Staff Market</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Hire higher-rated coaches, physios, scouts, and youth specialists to improve weekly performance.
        </p>

        <ul className="mt-4 space-y-2.5">
          {ops.staffMarket.map((st) => (
            <li
              key={st.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800"
            >
              <div>
                <p className="text-sm font-bold">{st.name}</p>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {ROLE_LABELS[st.role] ?? st.role} · Rating {st.rating}
                </p>
                <p className="text-[11px] text-slate-500">
                  {st.specialty} · €{st.weeklyWageEur.toLocaleString()}/wk
                </p>
              </div>
              <button
                type="button"
                onClick={() => hireStaffAction(st.id)}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
              >
                Hire
              </button>
            </li>
          ))}
        </ul>
      </section>

      <ConfirmDialog
        open={Boolean(fireTargetId)}
        title="Release Staff Member?"
        message="This removes the staff member from your backroom team immediately."
        confirmLabel="Release"
        destructive
        onConfirm={() => {
          if (fireTargetId) fireStaffAction(fireTargetId);
          setFireTargetId(null);
        }}
        onCancel={() => setFireTargetId(null)}
      />
    </div>
  );
}
