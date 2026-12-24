"use client";

import { useState } from "react";
import { isSeasonComplete } from "@/engine";
import { useGameStore } from "@/store/gameStore";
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
  const seasonDone = isSeasonComplete(career);
  const filteredNews =
    newsFilter === "all" ? career.news : career.news.filter((n) => n.category === newsFilter);

  return (
    <div className="space-y-4">
      {/* Board Confidence */}
      <Panel>
        <SectionBar
          eyebrow="Executive Board"
          title="Board Confidence & Objective"
          subtitle={`Season ${career.season}/${career.season + 1}: ${board.expectationLabel}`}
          right={
            <span className="font-mono text-2xl font-black text-[var(--accent)] tabular-nums">
              {board.confidence}%
            </span>
          }
        />
        <div className="space-y-3 p-4">
          <HairlineMeter value={board.confidence} tone="auto" />

          {seasonDone && (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--accent)]/50 bg-[var(--accent)]/10 p-3.5 text-xs">
              <p className="font-semibold">
                Season {career.season}/{career.season + 1} complete! Archive trophies, return loans, and launch next season.
              </p>
              <button
                type="button"
                onClick={() => setConfirmRollover(true)}
                className="min-h-[44px] bg-[var(--accent)] px-4 text-xs font-extrabold uppercase text-[var(--accent-contrast)]"
              >
                Start Season {career.season + 1}/{career.season + 2}
              </button>
            </div>
          )}
        </div>
      </Panel>

      {/* Job Offers */}
      <Panel>
        <SectionBar eyebrow="Approaches" title={`Manager Job Offers (${board.jobOffers.length})`} />
        <div className="p-4 text-xs">
          {board.jobOffers.length === 0 ? (
            <p className="text-[var(--muted)]">
              Maintain strong board confidence (78%+) to attract approaches from rival clubs.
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
                    <p className="font-mono text-[11px] text-[var(--muted)]">
                      {offer.leagueName} · REP {offer.reputation} · €
                      {(offer.transferBudgetEur / 1_000_000).toFixed(1)}M
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmJobId(offer.id)}
                    className="min-h-[44px] bg-[var(--accent)] px-3.5 text-xs font-extrabold uppercase text-[var(--accent-contrast)]"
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
          eyebrow="Trophy Cabinet"
          title={`Career History (${board.history.length} season${board.history.length === 1 ? "" : "s"})`}
        />
        <div className="p-4 text-xs">
          {board.history.length === 0 ? (
            <p className="text-[var(--muted)]">
              Completed seasons, league finishes, and silverware appear here after season rollover.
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
                      <span className="mr-2 font-mono text-[var(--accent)]">
                        {h.season}/{h.season + 1}
                      </span>
                      {h.userClubName}
                    </p>
                    <p className="font-mono text-[11px] text-[var(--muted)]">
                      {h.leagueName} · Finish #{h.leaguePosition} · {h.points} pts
                    </p>
                  </div>
                  {h.trophiesWon.length > 0 ? (
                    <div className="flex items-center gap-1.5 text-amber-400">
                      <TrophyGraphic kind="league" size={24} />
                      <span className="font-bold">{h.trophiesWon.join(", ")}</span>
                    </div>
                  ) : (
                    <span className="font-mono text-[var(--muted)]">—</span>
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
          eyebrow="Press Wire"
          title={`News Archive (${filteredNews.length})`}
          right={
            <div className="flex flex-wrap gap-1">
              {(["all", "match", "transfer", "board", "finance", "youth"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNewsFilter(cat)}
                  className={`min-h-[36px] px-2.5 font-mono text-[10px] font-bold uppercase ${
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
                  <span className="shrink-0 font-mono text-[10px] text-[var(--muted)]">{item.date}</span>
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
        message="This archives the completed season, returns loan players, awards prize money, and schedules next season's leagues and cups."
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
