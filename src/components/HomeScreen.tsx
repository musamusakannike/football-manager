"use client";

import { useMemo } from "react";
import {
  diffDays,
  generateNewspapers,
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
import { ManagerBust, StadiumBackdropImage } from "./assets/ModularArt";
import { GuideCard, GuideFinished, GUIDE_STEPS, useGuideStep } from "./Guide";
import { StoryBody } from "./StoryCard";
import { FormStrip, Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { Crest } from "./ui/Crest";
import { ArrowRightIcon, ChevronIcon, NewspaperIcon } from "./ui/Icons";

/** Today: stadium-backed matchday hero, latest Press headline, manager focus, and bold stat tiles. */
export function HomeScreen() {
  const career = useGameStore((s) => s.career);
  const isAdvancing = useGameStore((s) => s.isAdvancing);
  const continueDay = useGameStore((s) => s.continueDay);
  const continueOneDay = useGameStore((s) => s.continueOneDay);
  const rolloverSeasonAction = useGameStore((s) => s.rolloverSeasonAction);
  const openTarget = useGameStore((s) => s.openTarget);
  const go = useGameStore((s) => s.go);
  const guide = useGuideStep();

  const view = useMemo(() => {
    if (!career) return null;
    const table = getUserLeagueTable(career);
    const fixture = getUserFixture(career);
    const papers = generateNewspapers(career);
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
      frontPage: papers[0],
    };
  }, [career]);

  if (!career || !view) return null;
  if (guide === 0 || guide === 1 || guide === 2) return <GuideCard step={guide} />;

  const { table, row, fixture, opponent, occasion, summary, seasonDone, readiness, focus, frontPage } = view;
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
    { label: "YOUR TEAM", ...squad, target: "tactics" as const },
    {
      label: "LEAGUE TABLE",
      value: played ? `${ordinal(row.position)} place` : "Not started",
      note: played ? `${row.points} pts from ${row.played} ${row.played === 1 ? "match" : "matches"}` : `${table.length} clubs, all level`,
      tone: (played && row.position > table.length - 3 ? "bad" : "plain") as Tone | "plain",
      target: "table" as const,
    },
    {
      label: "BOARD CONFIDENCE",
      value: mood.label,
      note: review
        ? `Wants ${review.pointsNeeded - review.points} more pts in ${review.matchesLeft}`
        : `Goal: ${board.expectationLabel.toLowerCase()}`,
      tone: (mood.tone === "good" ? "plain" : mood.tone) as Tone | "plain",
      target: "board" as const,
    },
  ];

  return (
    <div className="space-y-4">
      {career.sacked && (
        <Panel className="flex flex-wrap items-center justify-between gap-3 border-2 border-[var(--danger)] p-4">
          <div>
            <p className="display text-lg text-[var(--danger)]">YOU HAVE BEEN SACKED BY THE BOARD</p>
            <p className="text-xs text-[var(--muted)]">Review your emergency job offers to continue your career at a new club.</p>
          </div>
          <Button kind="primary" onClick={() => openTarget("board")}>
            Choose Next Club
          </Button>
        </Panel>
      )}
      {guide === 3 && (
        <div className="rounded-xl border border-[#FACC15]/50 bg-[#FACC15]/10 px-4 py-3 text-sm leading-relaxed">
          <strong className="text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#0B1D3A]">Last step.</strong>{" "}
          {GUIDE_STEPS[3].why}
        </div>
      )}

      {/* Stadium-Backed Matchday Hero */}
      <section className="relative overflow-hidden rounded-3xl border-2 border-[#345388] bg-[#071021] text-white shadow-[0_18px_50px_rgba(2,8,23,0.55)]">
        <StadiumBackdropImage variant="night" priority />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
          style={{ backgroundColor: club.colors.primary }}
        />

        <div className="relative z-10 p-5 sm:p-8">
          <div className="flex items-start justify-between gap-3 sm:gap-8">
            <div className="min-w-0 flex-1 pr-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="display rounded-md bg-[#FACC15] px-2.5 py-0.5 text-xs text-[#091326]">
                  {seasonDone
                    ? `SEASON ${career.season}/${career.season + 1} COMPLETE`
                    : daysToMatch === 0
                      ? "MATCHDAY"
                      : `NEXT MATCH · ${daysAway(daysToMatch).toUpperCase()}`}
                </span>
                {fixture && !seasonDone && (
                  <span className="text-xs font-bold text-[#CBD5E1]">{formatDate(fixture.date)}</span>
                )}
              </div>

              {seasonDone ? (
                <>
                  <h1 className="display mt-3 break-words text-2xl leading-none sm:text-4xl">
                    {row ? `FINISHED ${ordinal(row.position)} · ${row.points} PTS` : "SEASON COMPLETE"}
                  </h1>
                  <p className="mt-3 max-w-prose text-sm leading-relaxed text-[#CBD5E1]">
                    The next season brings a fresh budget and new youth players. Players you turned down will leave.
                  </p>
                </>
              ) : fixture && opponent ? (
                <>
                  <h1 className="display mt-3 break-words text-2xl leading-[0.98] sm:text-4xl lg:text-5xl">
                    {opponent.name}
                  </h1>
                  <p className="mt-2 text-sm font-semibold text-[#CBD5E1] sm:text-base">
                    {isHome ? "At home" : "Away"} in the <strong className="text-white">{competition}</strong>
                    {occasion && <span className="text-[#FACC15]"> · {occasion.label}</span>}
                  </p>
                </>
              ) : (
                <h1 className="display mt-3 break-words text-2xl sm:text-4xl">{summary.detail}</h1>
              )}

              {/* Manager mini strip & recent form */}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <div className="inline-flex items-center gap-2 rounded-xl border border-[#2A4576] bg-[#0B162C]/85 px-2.5 py-1.5">
                  <ManagerBust seedId={`mgr_${career.managerName}`} accent="#FACC15" size={32} className="rounded-lg" />
                  <span className="text-xs font-bold text-white">{career.managerName}</span>
                </div>
                {row && row.form.length > 0 && <FormStrip form={row.form} size="xs" />}
              </div>
            </div>

            {!seasonDone && opponent && (
              <span className="shrink-0">
                <Crest club={opponent} size={120} className="h-20 w-20 drop-shadow-2xl sm:h-32 sm:w-32" />
              </span>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              kind="primary"
              disabled={isAdvancing}
              onClick={() => (seasonDone ? rolloverSeasonAction() : continueDay())}
              className="min-h-[54px] w-full px-8 text-lg sm:w-auto"
            >
              {isAdvancing ? "Moving on…" : seasonDone ? "Start the next season" : summary.label}
              {!isAdvancing && <ArrowRightIcon size={20} />}
            </Button>
            {!seasonDone && summary.kind === "advance_day" && daysToMatch > 1 && !deadlineDay && guide !== 3 && (
              <Button
                kind="ghost"
                disabled={isAdvancing}
                onClick={continueOneDay}
                className="min-h-[50px] w-full border-[#345388] bg-[#0F1D36]/85 text-white hover:bg-[#162849] sm:w-auto"
              >
                Move 1 Day
              </Button>
            )}
            {deadlineDay && (
              <span className="rounded-lg bg-[#DC2626] px-3 py-1.5 text-xs font-black uppercase tracking-wider text-white">
                Deadline Day · Hour-by-Hour
              </span>
            )}
          </div>
        </div>
      </section>

      {guide === "done" && <GuideFinished />}

      {/* Press Quick Card */}
      {frontPage && (
        <Panel className="overflow-hidden border-[#345388]">
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="display inline-flex items-center gap-1.5 rounded-md bg-[#DC2626] px-2 py-0.5 text-[11px] tracking-wider text-white">
                  <NewspaperIcon size={13} />
                  PRESS DESK
                </span>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                  {frontPage.paperName}
                </span>
              </div>
              <h2 className="display mt-2 text-xl leading-tight sm:text-2xl">
                {frontPage.lead.headline}
              </h2>
              <p className="mt-1 line-clamp-2 text-xs text-[var(--muted)] sm:text-sm">
                {frontPage.lead.summary}
              </p>
            </div>
            <Button
              kind="secondary"
              onClick={() => go("home", "press")}
              className="w-full shrink-0 sm:w-auto"
            >
              READ PAPERS
              <ArrowRightIcon size={16} />
            </Button>
          </div>
        </Panel>
      )}

      {/* Manager Focus Card */}
      {!seasonDone && focus.id !== "clear" && (
        <Panel className="border-l-4 border-l-[#FACC15] p-5">
          <h2 className="display text-xl leading-snug">{focus.title}</h2>
          {focusStory ? (
            <div className="mt-2">
              <StoryBody item={focusStory} />
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-prose text-sm leading-relaxed text-[var(--muted)]">{focus.why}</p>
              {focus.link && (
                <Button kind="secondary" onClick={() => openTarget(focus.link!.target)}>
                  {focus.link.label}
                </Button>
              )}
            </div>
          )}
        </Panel>
      )}

      {/* Bold Navy Stat Tiles */}
      <div className="grid gap-3 sm:grid-cols-3">
        {readings.map((r) => (
          <button
            key={r.label}
            type="button"
            onClick={() => openTarget(r.target)}
            className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 text-left shadow-md transition-all hover:border-[#FACC15] hover:bg-[var(--surface-2)]"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-extrabold uppercase tracking-widest text-[var(--muted)]">
                {r.label}
              </span>
              <span
                className={`display mt-1 block text-2xl leading-tight ${
                  r.tone === "plain" ? "" : TONE_TEXT[r.tone]
                }`}
              >
                {r.value}
              </span>
              <span className="mt-1 block text-xs leading-snug text-[var(--muted)]">{r.note}</span>
            </span>
            <ChevronIcon size={18} className="shrink-0 text-[var(--muted)]" />
          </button>
        ))}
      </div>
    </div>
  );
}
