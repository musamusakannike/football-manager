"use client";

import { useMemo } from "react";
import {
  diffDays,
  getManagerFocus,
  getMatchOccasion,
  getNextActionSummary,
  getOpponent,
  getSquadReadiness,
  getUserFixture,
  getUserLeagueTable,
  isSeasonComplete,
  ordinal,
  playerName,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { daysAway, formatDate, readBoard, TONE_TEXT, type Tone } from "@/ui/readings";
import { GuideCard, GuideFinished, GUIDE_STEPS, useGuideStep } from "./Guide";
import { StoryBody } from "./StoryCard";
import { Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { Crest } from "./ui/Crest";
import { ArrowRightIcon, ChevronIcon } from "./ui/Icons";

/** Today: the next match, one thing that needs you, and three readings. Nothing else. */
export function HomeScreen() {
  const career = useGameStore((s) => s.career);
  const isAdvancing = useGameStore((s) => s.isAdvancing);
  const continueDay = useGameStore((s) => s.continueDay);
  const continueOneDay = useGameStore((s) => s.continueOneDay);
  const rolloverSeasonAction = useGameStore((s) => s.rolloverSeasonAction);
  const openTarget = useGameStore((s) => s.openTarget);
  const guide = useGuideStep();

  const view = useMemo(() => {
    if (!career) return null;
    const table = getUserLeagueTable(career);
    const fixture = getUserFixture(career);
    return {
      table,
      row: table.find((r) => r.clubId === career.userClubId),
      fixture,
      opponent: fixture ? getOpponent(career, fixture) : undefined,
      occasion: fixture ? getMatchOccasion(career, fixture, table) : undefined,
      summary: getNextActionSummary(career),
      seasonDone: isSeasonComplete(career),
      readiness: getSquadReadiness(career),
      focus: getManagerFocus(career),
    };
  }, [career]);

  if (!career || !view) return null;
  if (guide === 0 || guide === 1 || guide === 2) return <GuideCard step={guide} />;

  const { table, row, fixture, opponent, occasion, summary, seasonDone, readiness, focus } = view;
  const club = career.database.clubs.find((c) => c.id === career.userClubId);
  if (!club) return null;

  const board = career.competitions.board;
  const mood = readBoard(board.confidence);
  const isHome = fixture?.homeClubId === career.userClubId;
  const daysToMatch = fixture ? diffDays(career.currentDate, fixture.date) : 0;
  const competition =
    fixture?.competitionType === "league"
      ? (career.database.leagues.find((l) => l.id === fixture.competitionId)?.name ?? "League")
      : (career.competitions.cups.find((c) => c.id === fixture?.competitionId)?.name ?? "Cup");
  const deadlineDay = career.pulse.deadlineHour !== null;

  const missing = readiness.injured.length + readiness.suspended.length;
  const squad: { value: string; note: string; tone: Tone } =
    readiness.verdict === "fix"
      ? {
          value: "Needs changes",
          note:
            readiness.unavailableInSquad.length === 1
              ? `${playerName(readiness.unavailableInSquad[0])} is picked but can't play`
              : `${readiness.unavailableInSquad.length} picked players can't play`,
          tone: "bad",
        }
      : readiness.verdict === "tired"
        ? daysToMatch >= 5
          ? { value: "Recovering", note: "Tired now, fresh by the next match", tone: "good" }
          : { value: "Tired legs", note: `${readiness.tiredStarters.length} starters need rest`, tone: "ok" }
        : { value: "Ready to play", note: missing === 0 ? "Everyone is available" : `${missing} out, all covered`, tone: "good" };

  const played = row && row.played > 0;
  const review = career.pulse.boardReview;
  const focusStory = focus.newsId ? career.news.find((n) => n.id === focus.newsId) : undefined;

  const readings = [
    { label: "Your team", ...squad, target: "tactics" },
    {
      label: "League",
      value: played ? `${ordinal(row.position)} place` : "Not started",
      note: played ? `${row.points} points from ${row.played} ${row.played === 1 ? "match" : "matches"}` : `${table.length} clubs, all level`,
      tone: played && row.position > table.length - 3 ? "bad" : "plain",
      target: "table",
    },
    {
      label: "Board",
      value: mood.label,
      note: review
        ? `Wants ${review.pointsNeeded - review.points} more points in ${review.matchesLeft}`
        : `Goal: ${board.expectationLabel.toLowerCase()}`,
      tone: mood.tone === "good" ? "plain" : mood.tone,
      target: "board",
    },
  ] as const;

  return (
    <div className="space-y-4">
      {career.sacked && (
        <Panel className="flex flex-wrap items-center justify-between gap-3 border-2 border-[var(--danger)] p-4">
          <div>
            <p className="text-sm font-bold text-[var(--danger)]">You have been sacked by the board.</p>
            <p className="text-xs text-[var(--muted)]">Review your emergency job offers to continue your career at a new club.</p>
          </div>
          <Button kind="primary" onClick={() => openTarget("board")}>
            Choose Next Club
          </Button>
        </Panel>
      )}
      {guide === 3 && (
        <p className="px-1 text-sm leading-relaxed">
          <strong>Last step.</strong> {GUIDE_STEPS[3].why}
        </p>
      )}

      {/* The next match, in the club's colours, and the one button that moves the game on */}
      <section className="rounded-2xl bg-[var(--club)] text-[var(--club-ink)]">
        <div className="flex items-center justify-between gap-4 p-5 sm:gap-8 sm:p-8">
          <div className="min-w-0">
            {seasonDone ? (
              <>
                <p className="text-sm font-medium">
                  Season {career.season}/{career.season + 1} is over
                </p>
                <h1 className="display mt-2 text-3xl sm:text-5xl">
                  {row ? `You finished ${ordinal(row.position)} with ${row.points} points` : "Season complete"}
                </h1>
                <p className="mt-3 max-w-prose text-sm leading-relaxed">
                  The next season brings a fresh budget and new youth players. Players you turned down will leave.
                </p>
              </>
            ) : fixture && opponent ? (
              <>
                <p className="text-sm font-medium">
                  {daysToMatch === 0 ? "Matchday" : `Next match ${daysAway(daysToMatch)}`}, {formatDate(fixture.date)}
                </p>
                <h1 className="display mt-2 text-3xl sm:text-5xl">{opponent.name}</h1>
                <p className="mt-2 text-sm font-medium sm:text-base">
                  {isHome ? "At home" : "Away"} in the {competition}
                  {occasion && `. ${occasion.label}.`}
                </p>
              </>
            ) : (
              <h1 className="display text-3xl">{summary.detail}</h1>
            )}
          </div>
          {!seasonDone && opponent && (
            <span className="shrink-0">
              <Crest club={opponent} size={120} className="h-20 w-20 sm:h-32 sm:w-32" />
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 pb-5 sm:px-8 sm:pb-8">
          <Button
            kind="club"
            disabled={isAdvancing}
            onClick={() => (seasonDone ? rolloverSeasonAction() : continueDay())}
            className="min-h-[54px] w-full px-8 text-base sm:w-auto"
          >
            {isAdvancing ? "Moving on…" : seasonDone ? "Start the next season" : summary.label}
            {!isAdvancing && <ArrowRightIcon size={18} />}
          </Button>
          {!seasonDone && summary.kind === "advance_day" && daysToMatch > 1 && !deadlineDay && guide !== 3 && (
            <button
              type="button"
              disabled={isAdvancing}
              onClick={continueOneDay}
              className="min-h-[44px] w-full text-sm font-medium underline underline-offset-4 disabled:opacity-50 sm:w-auto"
            >
              Move one day only
            </button>
          )}
          {deadlineDay && <p className="text-sm">Deadline day: each press moves on a few hours.</p>}
        </div>
      </section>

      {guide === "done" && <GuideFinished />}

      {/* At most one thing to deal with first */}
      {!seasonDone && focus.id !== "clear" && (
        <Panel className="p-5">
          <h2 className="text-lg font-bold leading-snug">{focus.title}</h2>
          {focusStory ? (
            <div className="mt-2">
              <StoryBody item={focusStory} />
            </div>
          ) : (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-prose text-sm leading-relaxed text-[var(--muted)]">{focus.why}</p>
              {focus.link && <Button onClick={() => openTarget(focus.link!.target)}>{focus.link.label}</Button>}
            </div>
          )}
        </Panel>
      )}

      <Panel className="grid divide-y divide-[var(--border)] overflow-hidden sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {readings.map((r) => (
          <button
            key={r.label}
            type="button"
            onClick={() => openTarget(r.target)}
            className="flex min-w-0 items-center gap-3 !rounded-none px-5 py-4 text-left -outline-offset-2 hover:bg-[var(--surface-2)]"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-[var(--muted)]">{r.label}</span>
              <span className={`mt-0.5 block text-lg font-bold leading-tight ${r.tone === "plain" ? "" : TONE_TEXT[r.tone]}`}>
                {r.value}
              </span>
              <span className="mt-1 block text-xs leading-snug text-[var(--muted)]">{r.note}</span>
            </span>
            <ChevronIcon size={18} className="text-[var(--muted)]" />
          </button>
        ))}
      </Panel>
    </div>
  );
}
