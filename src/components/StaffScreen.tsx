"use client";

import { useState } from "react";
import type { StaffMember } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { formatMoney } from "@/ui/readings";
import { ConfirmDialog } from "./ConfirmDialog";
import { Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { Sheet } from "./ui/Sheet";

const JOBS: ReadonlyArray<{ role: StaffMember["role"]; title: string; effect: string }> = [
  { role: "assistant", title: "Assistant manager", effect: "Players outside the team stay sharper." },
  { role: "coach", title: "First-team coach", effect: "Players improve faster in training." },
  { role: "scout", title: "Chief scout", effect: "Scout reports are more precise." },
  { role: "physio", title: "Head physio", effect: "Tired legs recover faster." },
  { role: "youth_coach", title: "Youth coach", effect: "Better young players every summer." },
];

/** One row per job. Candidates appear only for the job you are looking at. */
export function StaffScreen() {
  const ops = useGameStore((s) => s.career?.clubOps);
  const hireStaffAction = useGameStore((s) => s.hireStaffAction);
  const fireStaffAction = useGameStore((s) => s.fireStaffAction);
  const [openRole, setOpenRole] = useState<StaffMember["role"] | null>(null);
  const [fireTargetId, setFireTargetId] = useState<string | null>(null);
  if (!ops) return null;

  const job = JOBS.find((j) => j.role === openRole);
  const current = ops.staff.find((s) => s.role === openRole);
  const candidates = ops.staffMarket.filter((s) => s.role === openRole).sort((a, b) => b.rating - a.rating);
  const about = (s: StaffMember) => `Rated ${s.rating}, ${formatMoney(s.weeklyWageEur)} a week`;

  return (
    <>
      <Panel className="divide-y divide-[var(--border)]">
        {JOBS.map((j) => {
          const person = ops.staff.find((s) => s.role === j.role);
          const available = ops.staffMarket.filter((s) => s.role === j.role).length;
          return (
            <div key={j.role} className="flex items-center gap-4 px-4 py-3.5 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-[var(--muted)]">{j.title}</p>
                <p className={`text-base font-semibold ${person ? "" : "text-[var(--danger)]"}`}>{person ? person.name : "Nobody hired"}</p>
                <p className="text-xs text-[var(--muted)]">{person ? about(person) : j.effect}</p>
              </div>
              {(person || available > 0) && (
                <Button onClick={() => setOpenRole(j.role)}>{person ? "Change" : "Hire"}</Button>
              )}
            </div>
          );
        })}
      </Panel>

      {job && (
        <Sheet title={job.title} onClose={() => setOpenRole(null)}>
          <p className="-mt-2 text-sm text-[var(--muted)]">{job.effect} A higher rating does the job better.</p>
          <h3 className="mt-5 text-sm font-bold">People you can hire</h3>
          {candidates.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--muted)]">Nobody is available for this job right now.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {candidates.map((st) => (
                <li key={st.id} className="flex items-center justify-between gap-3 py-3">
                  <span>
                    <span className="block text-sm font-semibold">{st.name}</span>
                    <span className="block text-xs text-[var(--muted)]">
                      {about(st)}
                      {current && `. ${st.rating > current.rating ? "Better than" : st.rating < current.rating ? "Not as good as" : "As good as"} ${current.name}`}
                    </span>
                  </span>
                  <Button
                    kind="primary"
                    onClick={() => {
                      hireStaffAction(st.id);
                      setOpenRole(null);
                    }}
                  >
                    Hire
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {current && (
            <Button kind="danger" onClick={() => setFireTargetId(current.id)} className="mt-4 w-full">
              Let {current.name} go
            </Button>
          )}
        </Sheet>
      )}

      <ConfirmDialog
        open={Boolean(fireTargetId)}
        title="Let this person go?"
        message="They leave today, and you lose their help until you hire a replacement."
        confirmLabel="Let them go"
        destructive
        onConfirm={() => {
          if (fireTargetId) fireStaffAction(fireTargetId);
          setFireTargetId(null);
          setOpenRole(null);
        }}
        onCancel={() => setFireTargetId(null)}
      />
    </>
  );
}
