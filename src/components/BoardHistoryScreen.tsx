"use client";

import { useState } from "react";
import { ordinal } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TONE_TEXT, formatMoney, readBoard } from "@/ui/readings";
import { TrophyGraphic } from "./assets/ProceduralAssets";
import { ConfirmDialog } from "./ConfirmDialog";
import { HairlineMeter, Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";

export function BoardHistoryScreen() {
  const career = useGameStore((s) => s.career);
  const acceptJobOfferAction = useGameStore((s) => s.acceptJobOfferAction);
  const [confirmJobId, setConfirmJobId] = useState<string | null>(null);
  if (!career) return null;

  const board = career.competitions.board;
  const review = career.pulse.boardReview;
  const mood = readBoard(board.confidence);
  const needed = review ? Math.max(0, review.pointsNeeded - review.points) : 0;

  return (
    <div className="space-y-4">
      <Panel className="p-5 sm:p-7">
        <p className="text-sm text-[var(--muted)]">The board is</p>
        <p className={`display mt-1 text-3xl sm:text-4xl ${TONE_TEXT[mood.tone]}`}>{mood.label.toLowerCase()}</p>
        <div className="mt-4 max-w-md">
          <HairlineMeter value={board.confidence} tone="auto" />
          <p className="mt-2 text-xs text-[var(--muted)]">Confidence {board.confidence} of 100</p>
        </div>
        <p className="mt-4 text-sm">
          Goal this season: <strong>{board.expectationLabel.toLowerCase()}</strong>.
        </p>
        {review && (
          <p className="mt-4 max-w-prose rounded-lg bg-[var(--surface-2)] p-4 text-sm leading-relaxed">
            <strong className="text-[var(--danger)]">They want points soon.</strong> Win {needed} more from the next{" "}
            {review.matchesLeft} league {review.matchesLeft === 1 ? "match" : "matches"}, or they cut your transfer budget.
          </p>
        )}
      </Panel>

      <Panel className="overflow-hidden">
        <SectionBar
          title="Job offers"
          subtitle={board.jobOffers.length === 0 ? "Other clubs call when your board is delighted with you." : undefined}
          className={board.jobOffers.length === 0 ? "pb-5" : ""}
        />
        <ul className="divide-y divide-[var(--border)]">
          {board.jobOffers.map((offer) => (
            <li key={offer.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <span>
                <span className="block text-sm font-semibold">{offer.clubName}</span>
                <span className="block text-xs text-[var(--muted)]">
                  {offer.leagueName}, {formatMoney(offer.transferBudgetEur)} to spend
                </span>
              </span>
              <Button onClick={() => setConfirmJobId(offer.id)}>Take the job</Button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel className="overflow-hidden">
        <SectionBar
          title="Your career"
          subtitle={board.history.length === 0 ? "Finished seasons and trophies are kept here." : undefined}
          className={board.history.length === 0 ? "pb-5" : ""}
        />
        <ul className="divide-y divide-[var(--border)]">
          {board.history.map((h) => (
            <li key={`${h.season}-${h.userClubId}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
              <span>
                <span className="block font-semibold">
                  {h.season}/{h.season + 1}, {h.userClubName}
                </span>
                <span className="block text-xs text-[var(--muted)]">
                  {ordinal(h.leaguePosition)} in the {h.leagueName}, {h.points} points
                </span>
              </span>
              {h.trophiesWon.length > 0 && (
                <span className="flex items-center gap-2 font-semibold">
                  <TrophyGraphic kind="league" size={28} />
                  {h.trophiesWon.join(", ")}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <ConfirmDialog
        open={Boolean(confirmJobId)}
        title="Take this job?"
        message="You leave your current club today and take charge of the new one."
        confirmLabel="Take the job"
        onConfirm={() => {
          if (confirmJobId) acceptJobOfferAction(confirmJobId);
          setConfirmJobId(null);
        }}
        onCancel={() => setConfirmJobId(null)}
      />
    </div>
  );
}
