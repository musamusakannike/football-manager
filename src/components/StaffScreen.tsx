"use client";

import { useState } from "react";
import { useGameStore } from "@/store/gameStore";
import { Panel, SectionBar } from "./ui/BroadcastPrimitives";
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
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel>
        <SectionBar
          eyebrow="Technical Team"
          title={`Backroom Staff (${ops.staff.length}/5)`}
          subtitle="Hiring a specialist in an occupied role replaces the current holder."
        />
        <div className="p-4 text-xs">
          {ops.staff.length === 0 ? (
            <p className="text-[var(--muted)]">No backroom staff hired.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
              {ops.staff.map((st) => (
                <li key={st.id} className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{st.name}</p>
                    <p className="font-mono text-[11px] font-bold text-[var(--accent)]">
                      {ROLE_LABELS[st.role] ?? st.role} · RTG {st.rating}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                      {st.specialty} · €{st.weeklyWageEur.toLocaleString()}/wk
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFireTargetId(st.id)}
                    className="min-h-[44px] shrink-0 border border-rose-500/50 px-3 text-xs font-bold text-rose-400 hover:bg-rose-500/10"
                  >
                    Release
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      <Panel>
        <SectionBar
          eyebrow="Recruitment"
          title="Staff Market"
          subtitle="Upgrade coaches, physios, scouts, and youth specialists."
        />
        <div className="p-4 text-xs">
          <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
            {ops.staffMarket.map((st) => (
              <li key={st.id} className="flex items-center justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{st.name}</p>
                  <p className="font-mono text-[11px] font-semibold text-[var(--foreground)]">
                    {ROLE_LABELS[st.role] ?? st.role} · RTG {st.rating}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                    {st.specialty} · €{st.weeklyWageEur.toLocaleString()}/wk
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => hireStaffAction(st.id)}
                  className="min-h-[44px] shrink-0 bg-[var(--accent)] px-4 text-xs font-extrabold uppercase text-[var(--accent-contrast)] hover:brightness-110"
                >
                  Hire
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Panel>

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
