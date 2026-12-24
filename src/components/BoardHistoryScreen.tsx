"use client";

import { useState } from "react";
import { isSeasonComplete, ordinal } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { TONE_TEXT, formatDate, formatMoney, readBoard } from "@/ui/readings";
import { NewsIllustration, TrophyGraphic } from "./assets/ProceduralAssets";
import { HairlineMeter, Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { ConfirmDialog } from "./ConfirmDialog";

type NewsFilter = "all" | "match" | "transfer" | "board" | "finance" | "youth";

export function BoardHistoryScreen() {
  const career = useGameStore((s) => s.career);
  const acceptJobOfferAction = useGameStore((s) => s.acceptJobOfferAction);
  const rolloverSeasonAction = useGameStore((s) => s.rolloverSeasonAction);

  const [newsFilter, setNewsFilter] = useState<NewsFilter>("all");
  const [confirmJobId, setConfirmJobId] = useState<string | null>(null);
  const [confirmRollover, setConfirmRollover] = useState(false);

  if (!career) return null;

  const board = career.competitions.board;
  const review = career.pulse.boardReview;
  const seasonDone = isSeasonComplete(career);
  const filteredNews =
    newsFilter === "all" ? career.news : career.news.filter((n) => n.category === newsFilter);

  return (
    <div className="space-y-4">
      {/* Board Confidence */}
      <Panel>
        <SectionBar
          title="What the board thinks"
          subtitle={`Their goal this season: ${board.expectationLabel}`}
          right={
            <span className={`tabular-nums text-lg font-black ${TONE_TEXT[readBoard(board.confidence).tone]}`}>
              {readBoard(board.confidence).label}
            </span>
          }
        />
        <div className="space-y-3 p-4">
          <HairlineMeter value={board.confidence} tone="auto" />
          <p className="text-xs leading-relaxed text-[var(--muted)]">
            {board.confidence} out of 100. Wins and good press answers raise it, defeats lower it.
          </p>
          {review && (
            <div className="border-l-4 border-[var(--danger)] bg-[var(--surface-2)] p-3 text-[13px] leading-relaxed">
              <strong>The board wants an answer on the pitch.</strong> You need {Math.max(0, review.pointsNeeded - review.points)} more
              point{review.pointsNeeded - review.points === 1 ? "" : "s"} from the next {review.matchesLeft} league match
              {review.matchesLeft === 1 ? "" : "es"}. Miss it and they cut your transfer budget.
            </div>
          )}

          {seasonDone && (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--accent)]/50 bg-[var(--accent)]/10 p-3.5 text-xs">
              <p className="font-semibold">
                The season is over. Start the next one when you are ready.
              </p>
              <button
                type="button"
                onClick={() => setConfirmRollover(true)}
                className="min-h-[44px] bg-[var(--accent)] px-4 text-xs font-extrabold text-[var(--accent-contrast)]"
              >
                Start Season {career.season + 1}/{career.season + 2}
              </button>
            </div>
          )}
        </div>
      </Panel>

      {/* Job Offers */}
      <Panel>
        <SectionBar title={`Job offers (${board.jobOffers.length})`} />
        <div className="p-4 text-xs">
          {board.jobOffers.length === 0 ? (
            <p className="text-[var(--muted)]">
              Other clubs call when your board is delighted with you (78 or more).
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {board.jobOffers.map((offer) => (
                <div
                  key={offer.id}
                  className="flex items-center justify-between gap-3 border border-[var(--border)] bg-[var(--surface-2)] p-3.5"
                >
                  <div>
                    <p className="text-sm font-bold">{offer.clubName}</p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {offer.leagueName}, {formatMoney(offer.transferBudgetEur)} to spend
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmJobId(offer.id)}
                    className="min-h-[44px] bg-[var(--accent)] px-3.5 text-xs font-extrabold text-[var(--accent-contrast)]"
                  >
                    Accept
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>

      {/* Career History & Trophy Cabinet */}
      <Panel>
        <SectionBar
          title={"Your career so far"}
        />
        <div className="p-4 text-xs">
          {board.history.length === 0 ? (
            <p className="text-[var(--muted)]">
              Each finished season and every trophy is kept here.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
              {board.history.map((h) => (
                <li
                  key={`${h.season}-${h.userClubId}`}
                  className="flex flex-wrap items-center justify-between gap-2 p-3"
                >
                  <div>
                    <p className="font-bold">
                      <span className="mr-2 tabular-nums text-[var(--accent)]">
                        {h.season}/{h.season + 1}
                      </span>
                      {h.userClubName}
                    </p>
                    <p className="text-[11px] text-[var(--muted)]">
                      {h.leagueName}, finished {ordinal(h.leaguePosition)} with {h.points} points
                    </p>
                  </div>
                  {h.trophiesWon.length > 0 ? (
                    <div className="flex items-center gap-1.5 text-[var(--warning)]">
                      <TrophyGraphic kind="league" size={24} />
                      <span className="font-bold">{h.trophiesWon.join(", ")}</span>
                    </div>
                  ) : (
                    <span className="tabular-nums text-[var(--muted)]">—</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      {/* Filterable News Archive */}
      <Panel>
        <SectionBar
          title={`All news (${filteredNews.length})`}
          right={
            <div className="flex flex-wrap gap-1">
              {(["all", "match", "transfer", "board", "finance", "youth"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewsFilter(cat)}
                  className={`min-h-[44px] px-2.5 text-[11px] font-bold capitalize ${
                    newsFilter === cat
                      ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                      : "bg-[var(--surface-2)] text-[var(--muted)]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          }
        />
        <ul className="max-h-80 divide-y divide-[var(--border)] overflow-y-auto px-4 text-xs">
          {filteredNews.map((item) => (
            <li key={item.id} className="flex items-start gap-3 py-3">
              <NewsIllustration category={item.category} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold">{item.headline}</p>
                  <span className="shrink-0 text-[11px] text-[var(--muted)]">{formatDate(item.date)}</span>
                </div>
                <p className="mt-0.5 text-[var(--muted)]">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <ConfirmDialog
        open={Boolean(confirmJobId)}
        title="Accept Manager Job Offer?"
        message="You will leave your current club and immediately take charge of the new club."
        confirmLabel="Accept Job"
        onConfirm={() => {
          if (confirmJobId) acceptJobOfferAction(confirmJobId);
          setConfirmJobId(null);
        }}
        onCancel={() => setConfirmJobId(null)}
      />

      <ConfirmDialog
        open={confirmRollover}
        title={`Start Season ${career.season + 1}/${career.season + 2}?`}
        message="Loan players go home, prize money is paid, new youth players arrive, and the fixtures are drawn."
        confirmLabel="Start Next Season"
        onConfirm={() => {
          setConfirmRollover(false);
          rolloverSeasonAction();
        }}
        onCancel={() => setConfirmRollover(false)}
      />
    </div>
  );
}
