"use client";

import { useState } from "react";
import { ordinal } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TONE_TEXT, formatMoney, readBoard } from "@/ui/readings";
import { ManagerBust } from "./assets/ModularArt";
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
  const profile = career.managerProfile;
  const records = career.clubRecords;
  const sackedOffers = career.sacked ? (career.sackedJobOffers ?? []) : [];

  return (
    <div className="space-y-4">
      {career.sacked && (
        <Panel className="border-2 border-[var(--danger)] p-5 sm:p-6 space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--danger)]">Board Decision</p>
          <h2 className="display text-3xl sm:text-4xl">You have been relieved of your duties</h2>
          <p className="text-sm text-[var(--muted)]">
            Your managerial career continues. Choose a new club from the offers below to rebuild your reputation.
          </p>
          <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
            {sackedOffers.map((offer) => (
              <li key={offer.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="block text-sm font-bold">{offer.clubName}</span>
                  <span className="block text-xs text-[var(--muted)]">
                    {offer.leagueName} · Rep {offer.reputation} · Budget {formatMoney(offer.transferBudgetEur)}
                  </span>
                </span>
                <Button kind="primary" onClick={() => acceptJobOfferAction(offer.id)}>
                  Take the job
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel className="p-5 sm:p-7">
        <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--muted)]">Board Mood</p>
        <p className={`display mt-1 text-4xl sm:text-5xl ${TONE_TEXT[mood.tone]}`}>{mood.label}</p>
        <div className="mt-4 max-w-md">
          <HairlineMeter value={board.confidence} tone="auto" />
          <p className="mt-2 text-xs font-bold text-[var(--muted)]">Confidence {board.confidence} of 100</p>
        </div>
        <p className="mt-4 text-sm">
          Goal this season: <strong className="text-[var(--foreground)]">{board.expectationLabel}</strong>.
        </p>
        {review && (
          <p className="mt-4 max-w-prose rounded-xl border border-[var(--danger)]/40 bg-[var(--surface-2)] p-4 text-sm leading-relaxed">
            <strong className="text-[var(--danger)]">They want points soon.</strong> Win {needed} more from the next{" "}
            {review.matchesLeft} league {review.matchesLeft === 1 ? "match" : "matches"}, or you risk the sack.
          </p>
        )}
      </Panel>

      {profile && (
        <Panel className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <ManagerBust seedId={`mgr_${career.managerName}`} accent="#FACC15" size={62} />
              <div>
                <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--muted)]">Manager Profile</p>
                <h3 className="display text-2xl">{career.managerName}</h3>
              </div>
            </div>
            <span className="display rounded-lg bg-[#FACC15] px-3 py-1 text-sm tabular-nums text-[#091326]">
              REP {profile.reputation}/99
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-sm tabular-nums">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">Matches</dt>
              <dd className="display mt-0.5 text-2xl">{profile.matchesManaged}</dd>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">W-D-L</dt>
              <dd className="display mt-0.5 text-2xl">
                {profile.wins}-{profile.draws}-{profile.losses}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">Win Rate</dt>
              <dd className="display mt-0.5 text-2xl">
                {profile.matchesManaged > 0 ? `${Math.round((profile.wins / profile.matchesManaged) * 100)}%` : "—"}
              </dd>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <dt className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">Trophies</dt>
              <dd className="display mt-0.5 text-2xl text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#0B1D3A]">
                {profile.trophiesWon.length}
              </dd>
            </div>
          </dl>
        </Panel>
      )}

      {records && (
        <Panel className="p-5 sm:p-6 space-y-3">
          <h3 className="text-sm font-bold">Club Records</h3>
          <dl className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-lg bg-[var(--surface-2)] p-3">
              <dt className="text-[var(--muted)]">Longest Unbeaten Run</dt>
              <dd className="mt-0.5 text-sm font-bold tabular-nums">
                {records.longestUnbeatenRun} match{records.longestUnbeatenRun === 1 ? "" : "es"}
                {records.currentUnbeatenRun > 0 ? ` (now ${records.currentUnbeatenRun})` : ""}
              </dd>
            </div>
            <div className="rounded-lg bg-[var(--surface-2)] p-3">
              <dt className="text-[var(--muted)]">Biggest Win</dt>
              <dd className="mt-0.5 text-sm font-bold">
                {records.biggestWin ? `${records.biggestWin.score} vs ${records.biggestWin.opponent}` : "None yet"}
              </dd>
            </div>
            <div className="rounded-lg bg-[var(--surface-2)] p-3">
              <dt className="text-[var(--muted)]">Top Season Scorer</dt>
              <dd className="mt-0.5 text-sm font-bold">
                {records.topSeasonScorer
                  ? `${records.topSeasonScorer.playerName} (${records.topSeasonScorer.goals})`
                  : "None yet"}
              </dd>
            </div>
          </dl>
        </Panel>
      )}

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
