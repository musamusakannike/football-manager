"use client";

import { useState } from "react";
import { getAgeOnDate } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { POSITION_NAMES } from "@/ui/readings";
import { PlayerBust } from "./assets/ModularArt";
import { ConfirmDialog } from "./ConfirmDialog";
import { TermHint } from "./TermHint";
import { Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";

export function YouthScreen() {
  const career = useGameStore((s) => s.career);
  const promoteYouthAction = useGameStore((s) => s.promoteYouthAction);
  const [promoteId, setPromoteId] = useState<string | null>(null);

  if (!career) return null;
  const ops = career.clubOps;
  const club = career.database.clubs.find((c) => c.id === career.userClubId);
  const youthCoach = ops.staff.find((s) => s.role === "youth_coach");

  return (
    <div className="space-y-4">
      <Panel className="overflow-hidden">
        {ops.youthProspects.length === 0 ? (
          <p className="p-5 text-sm text-[var(--muted)]">You have promoted everyone. A new group arrives next summer.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {ops.youthProspects.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                <PlayerBust playerId={p.id} primary={club?.colors.primary} secondary={club?.colors.secondary} size={48} />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-bold">
                    {p.firstName} {p.lastName}
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    {POSITION_NAMES[p.position]}, {getAgeOnDate(p.dateOfBirth, career.currentDate)}
                  </p>
                </div>
                <p className="text-sm">
                  <TermHint termKey="OVR" label="Ability" className="text-[var(--muted)]" />{" "}
                  <strong className="display text-base">{p.estimatedOvr}</strong>
                  <span className="mx-1.5 text-[var(--muted)]">could reach</span>
                  <strong className="display text-base text-[var(--good)]">{p.potential}</strong>
                </p>
                <Button kind="primary" onClick={() => setPromoteId(p.id)}>Promote</Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <p className="max-w-prose text-sm text-[var(--muted)]">
        New players arrive each summer. A better academy{youthCoach ? "" : " and a youth coach"} brings better ones. Yours is
        level {ops.facilities.academy} of 5.
      </p>

      <ConfirmDialog
        open={Boolean(promoteId)}
        title="Promote to the first team?"
        message="They sign a three-year contract at €2,000 a week and join your squad today."
        confirmLabel="Promote"
        onConfirm={() => {
          if (promoteId) promoteYouthAction(promoteId);
          setPromoteId(null);
        }}
        onCancel={() => setPromoteId(null)}
      />
    </div>
  );
}
