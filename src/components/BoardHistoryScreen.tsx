"use client";

import { useState } from "react";
import { isSeasonComplete } from "@/engine";
import { useGameStore } from "@/store/gameStore";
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
    newsFilter === "all"
      ? career.news
      : career.news.filter((n) => n.category === newsFilter);

  const confidenceColor =
    board.confidence >= 70
      ? "bg-emerald-500"
      : board.confidence >= 45
        ? "bg-amber-500"
        : "bg-rose-500";

  return (
    <div className="space-y-5">
      {/* Board Confidence & Season Rollover */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold">Board Confidence & Expectations</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Season {career.season}/{career.season + 1} Objective:{" "}
              <strong className="text-slate-800 dark:text-slate-100">
                {board.expectationLabel}
              </strong>
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-2xl font-extrabold">{board.confidence}%</p>
            <p className="text-[11px] text-slate-500">Board Support</p>
          </div>
        </div>

        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className={`h-full rounded-full transition-all ${confidenceColor}`}
            style={{ width: `${board.confidence}%` }}
          />
        </div>

        {seasonDone && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-50 p-3.5 dark:bg-emerald-950/30">
            <p className="text-xs font-medium text-emerald-900 dark:text-emerald-200">
              Season {career.season}/{career.season + 1} is complete! Archive your stats, return loans, and start the new season.
            </p>
            <button
              type="button"
              onClick={() => setConfirmRollover(true)}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              Start Season {career.season + 1}/{career.season + 2}
            </button>
          </div>
        )}
      </section>

      {/* Job Offers */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Manager Job Offers ({board.jobOffers.length})
        </h3>
        {board.jobOffers.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No external job offers yet. Maintain strong board confidence (78%+) to attract approaches from other clubs.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {board.jobOffers.map((offer) => (
              <div
                key={offer.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
              >
                <div>
                  <p className="text-sm font-bold">{offer.clubName}</p>
                  <p className="text-xs text-slate-500">
                    {offer.leagueName} · Rep {offer.reputation} · Budget €
                    {(offer.transferBudgetEur / 1_000_000).toFixed(1)}M
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmJobId(offer.id)}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Accept Job
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Career History & Trophies */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
          Career History & Trophies ({board.history.length} completed season
          {board.history.length === 1 ? "" : "s"})
        </h3>
        {board.history.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            Completed seasons, league finishes, and trophies won will be recorded here after season rollover.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3">Season</th>
                  <th className="py-2 pr-3">Club</th>
                  <th className="py-2 pr-3">League</th>
                  <th className="py-2 pr-3 text-center">Finish</th>
                  <th className="py-2 pr-3 text-center">Pts</th>
                  <th className="py-2">Trophies</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {board.history.map((h) => (
                  <tr key={`${h.season}-${h.userClubId}`}>
                    <td className="py-2.5 pr-3 font-mono font-bold">
                      {h.season}/{h.season + 1}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">{h.userClubName}</td>
                    <td className="py-2.5 pr-3 text-slate-500">{h.leagueName}</td>
                    <td className="py-2.5 pr-3 text-center font-bold">#{h.leaguePosition}</td>
                    <td className="py-2.5 pr-3 text-center font-mono">{h.points}</td>
                    <td className="py-2.5">
                      {h.trophiesWon.length > 0 ? (
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          {h.trophiesWon.join(", ")}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Filterable News & Inbox Archive */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            News Archive ({filteredNews.length})
          </h3>
          <div className="flex flex-wrap gap-1">
            {(["all", "match", "transfer", "board", "finance", "youth"] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setNewsFilter(cat)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize ${
                  newsFilter === cat
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <ul className="mt-3 max-h-80 divide-y divide-slate-100 overflow-y-auto pr-1 text-xs dark:divide-slate-800">
          {filteredNews.map((item) => (
            <li key={item.id} className="py-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">{item.headline}</p>
                <span className="shrink-0 text-[11px] text-slate-400">{item.date}</span>
              </div>
              <p className="mt-0.5 text-slate-600 dark:text-slate-300">{item.body}</p>
            </li>
          ))}
        </ul>
      </section>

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
