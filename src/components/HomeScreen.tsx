"use client";

import { useMemo, useState } from "react";
import {
  diffDays,
  getManagerFocus,
  getMatchOccasion,
  getNextActionSummary,
  getOpponent,
  getPlayerAvailability,
  getSquadReadiness,
  getUserFixture,
  getUserLeagueTable,
  isSeasonComplete,
  needsAnswer,
  ordinal,
  playerName,
  YELLOWS_PER_BAN,
  type Club,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { daysAway, formatDate, readBoard, TONE_TEXT, type Tone } from "@/ui/readings";
import { ClubCrest, StadiumBackdrop } from "./assets/ProceduralAssets";
import { FormStrip, Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { ArrowRightIcon } from "./ui/Icons";
import { GUIDE_ORDER, GuidedFirstWeek } from "./GuidedFirstWeek";
import { StoryBody, StoryRow } from "./StoryCard";

const INBOX_PAGE = 6;

function Crest({ club, size }: { club: Club; size: number }) {
  return (
    <ClubCrest
      clubId={club.id}
      shortName={club.shortName}
      primary={club.colors.primary}
      secondary={club.colors.secondary}
      reputation={club.reputation}
      size={size}
    />
  );
}

export function HomeScreen() {
  const career = useGameStore((s) => s.career);
  const isAdvancing = useGameStore((s) => s.isAdvancing);
  const continueDay = useGameStore((s) => s.continueDay);
  const continueOneDay = useGameStore((s) => s.continueOneDay);
  const rolloverSeasonAction = useGameStore((s) => s.rolloverSeasonAction);
  const openTarget = useGameStore((s) => s.openTarget);
  const readStory = useGameStore((s) => s.readStory);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const guideActive = useGameStore(
    (s) => !s.tutorialDismissed && GUIDE_ORDER.some((g) => !s.tutorialSteps[g.key]),
  );

  const [openStoryId, setOpenStoryId] = useState<string | null>(null);
  const [inboxCount, setInboxCount] = useState(INBOX_PAGE);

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
      upcoming: career.fixtures
        .filter(
          (f) =>
            f.status === "scheduled" &&
            (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId),
        )
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(1, 4),
    };
  }, [career]);

  if (!career || !view) return null;
  const { table, row, fixture, opponent, occasion, summary, seasonDone, readiness, focus } = view;

  const club = career.database.clubs.find((c) => c.id === career.userClubId);
  if (!club) return null;
  const clubsById = new Map(career.database.clubs.map((c) => [c.id, c]));
  const board = career.competitions.board;
  const mood = readBoard(board.confidence);
  const isHome = fixture?.homeClubId === career.userClubId;
  const daysToMatch = fixture ? diffDays(career.currentDate, fixture.date) : 0;
  const competition =
    fixture?.competitionType === "league"
      ? (career.database.leagues.find((l) => l.id === fixture.competitionId)?.name ?? "League")
      : (career.competitions.cups.find((c) => c.id === fixture?.competitionId)?.name ?? "Cup");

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
          ? { value: "Recovering", note: "Tired after the match, fresh by the next", tone: "good" }
          : { value: "Tired legs", note: `${readiness.tiredStarters.length} starters need rest`, tone: "ok" }
        : { value: "Ready", note: missing === 0 ? "Everyone is available" : `${missing} out, covered`, tone: "good" };

  const played = row && row.played > 0;
  const focusStory = !guideActive && focus.newsId ? career.news.find((n) => n.id === focus.newsId) : undefined;
  const showFocus = focus.id === "lineup" || (!guideActive && focus.id !== "clear");
  const inbox = career.news.filter((n) => n.id !== focusStory?.id && !(guideActive && n.kind === "welcome" && needsAnswer(n)));
  const unread = inbox.filter((n) => !n.read).length;

  const around = (() => {
    if (!row) return [];
    const start = Math.max(0, Math.min(table.length - 5, row.position - 3));
    return table.slice(start, start + 5);
  })();

  const outPlayers = [...readiness.injured, ...readiness.suspended];

  return (
    <div className="space-y-4">
      {/* 1. Who you are, what is next, one button */}
      <Panel accentColor={club.colors.primary}>
        <div className="lg:grid lg:grid-cols-5">
        <div className="lg:order-2 lg:col-span-2">
          <StadiumBackdrop
            stadiumName={club.stadium.name}
            capacity={club.stadium.capacity}
            primary={club.colors.primary}
            compact
          />
        </div>
        <div className="p-4 sm:p-5 lg:order-1 lg:col-span-3">
          {seasonDone ? (
            <>
              <p className="text-xs font-bold text-[var(--accent)]">
                Season {career.season}/{career.season + 1} is over
              </p>
              <h1 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">
                {row ? `You finished ${ordinal(row.position)} with ${row.points} points` : "Season complete"}
              </h1>
              <p className="mt-1 max-w-prose text-[13px] leading-relaxed text-[var(--muted)]">
                The next season brings a fresh budget, new youth players, and expiring contracts. Players you turned
                down will leave.
              </p>
            </>
          ) : fixture && opponent ? (
            <>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                <span className="font-bold text-[var(--accent)]">
                  {daysToMatch === 0 ? "Matchday" : `Next match ${daysAway(daysToMatch)}`}
                </span>
                <span className="text-[var(--muted)]">
                  {competition} · {formatDate(fixture.date)}
                </span>
                {occasion && (
                  <span className="border border-[var(--warning)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--warning)]">
                    {occasion.label}
                  </span>
                )}
              </div>
              <h1 className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:max-w-lg">
                <span className="flex min-w-0 flex-col items-center gap-1.5 text-center sm:flex-row sm:text-left">
                  <Crest club={club} size={46} />
                  <span className="min-w-0 text-[15px] font-extrabold leading-tight tracking-tight">{club.name}</span>
                </span>
                <span className="text-xs font-bold text-[var(--muted)]">{isHome ? "at home to" : "away to"}</span>
                <span className="flex min-w-0 flex-col items-center gap-1.5 text-center sm:flex-row sm:text-left">
                  <Crest club={opponent} size={46} />
                  <span className="min-w-0 text-[15px] font-extrabold leading-tight tracking-tight">
                    {opponent.name}
                  </span>
                </span>
              </h1>
              {occasion && (
                <p className="mt-3 max-w-prose text-[13px] leading-relaxed text-[var(--muted)]">{occasion.detail}</p>
              )}
            </>
          ) : (
            <h1 className="text-xl font-black tracking-tight">{summary.detail}</h1>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button
              kind="primary"
              disabled={isAdvancing}
              onClick={() => (seasonDone ? rolloverSeasonAction() : continueDay())}
              className="min-h-[50px] w-full text-sm sm:w-auto sm:px-7"
            >
              {isAdvancing ? "Playing the calendar…" : seasonDone ? "Start the next season" : summary.label}
              {!isAdvancing && <ArrowRightIcon size={16} />}
            </Button>
            {!seasonDone && summary.kind === "advance_day" && daysToMatch > 1 && career.pulse.deadlineHour === null && (
              <Button kind="quiet" disabled={isAdvancing} onClick={continueOneDay} className="!px-0 text-[var(--muted)]">
                Just one day
              </Button>
            )}
            {!seasonDone && summary.kind === "advance_day" && (
              <p className="text-xs text-[var(--muted)]">
                {career.pulse.deadlineHour !== null
                  ? "Each press moves deadline day on by a few hours."
                  : "Stops when something needs you."}
              </p>
            )}
          </div>
        </div>

        </div>
        {/* Three readings: squad, table, board */}
        <div className="grid grid-cols-3 gap-px border-t border-[var(--border)] bg-[var(--border)]">
          {(
            [
              { label: "Squad", ...squad, target: "squad" },
              {
                label: "League",
                value: played ? ordinal(row.position) : "Not started",
                note: played ? `${row.points} pts from ${row.played}` : `${table.length} clubs`,
                tone: played && row.position > table.length - 3 ? "bad" : "good",
                target: "table",
              },
              {
                label: "Board",
                value: mood.label,
                note: career.pulse.boardReview
                  ? `Wants ${career.pulse.boardReview.pointsNeeded - career.pulse.boardReview.points} more pts in ${career.pulse.boardReview.matchesLeft}`
                  : `Goal: ${board.expectationLabel}`,
                tone: mood.tone,
                target: "board",
              },
            ] as const
          ).map((cell) => (
            <button
              key={cell.label}
              type="button"
              onClick={() => openTarget(cell.target)}
              className="min-w-0 bg-[var(--surface)] px-3 py-3 text-left hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] sm:px-5"
            >
              <span className="block text-[11px] text-[var(--muted)]">{cell.label}</span>
              <span className={`mt-0.5 block text-sm font-extrabold leading-tight sm:text-base ${TONE_TEXT[cell.tone]}`}>
                {cell.value}
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-[var(--muted)]">{cell.note}</span>
            </button>
          ))}
        </div>
      </Panel>

      {/* 2. One thing to look at */}
      <GuidedFirstWeek />
      {showFocus && (
        <Panel accentColor={focus.id === "lineup" ? "var(--danger)" : "var(--warning)"} className="p-4">
          <p className="text-xs font-bold text-[var(--muted)]">Before you continue</p>
          <h2 className="mt-1 text-base font-extrabold tracking-tight">{focus.title}</h2>
          {focusStory ? (
            <div className="mt-2">
              <StoryBody item={focusStory} />
            </div>
          ) : (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-prose text-[13px] leading-relaxed text-[var(--muted)]">{focus.why}</p>
              {focus.link && <Button onClick={() => openTarget(focus.link!.target)}>{focus.link.label}</Button>}
            </div>
          )}
        </Panel>
      )}

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-12">
        {/* 3. Inbox */}
        <Panel className="min-w-0 lg:col-span-7">
          <SectionBar title="Inbox" subtitle={unread > 0 ? `${unread} unread` : "All caught up"} />
          {inbox.length === 0 ? (
            <p className="p-4 text-[13px] text-[var(--muted)]">
              Nothing here yet. Stories arrive as the season moves.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {inbox.slice(0, inboxCount).map((item) => (
                <StoryRow
                  key={item.id}
                  item={item}
                  expanded={openStoryId === item.id}
                  onToggle={() => {
                    setOpenStoryId((cur) => (cur === item.id ? null : item.id));
                    readStory(item.id);
                  }}
                />
              ))}
            </ul>
          )}
          {inbox.length > inboxCount && (
            <div className="border-t border-[var(--border)] p-2 text-center">
              <Button kind="quiet" onClick={() => setInboxCount((n) => n + 12)}>
                Show older messages
              </Button>
            </div>
          )}
        </Panel>

        <div className="min-w-0 space-y-4 lg:col-span-5">
          {/* 4. Who cannot play, and why */}
          <Panel>
            <SectionBar
              title="Team news"
              right={
                <Button kind="quiet" onClick={() => openTarget("squad")}>
                  Full squad
                </Button>
              }
            />
            {outPlayers.length === 0 && readiness.tiredStarters.length === 0 && readiness.oneBookingAway.length === 0 ? (
              <p className="p-4 text-[13px] text-[var(--muted)]">Everyone is fit and available.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {[
                  ...outPlayers.map((p) => {
                    const a = getPlayerAvailability(career.playerStateById[p.id], career.currentDate);
                    return { p, tag: a.short, detail: a.detail, tone: "bad" as Tone };
                  }),
                  ...readiness.tiredStarters.slice(0, 4).map((p) => ({
                    p,
                    tag: `${Math.round(career.playerStateById[p.id]?.fitness ?? 0)}%`,
                    detail: "Tired. Slower, and more likely to get hurt.",
                    tone: "ok" as Tone,
                  })),
                  ...readiness.oneBookingAway.slice(0, 3).map((p) => ({
                    p,
                    tag: `${YELLOWS_PER_BAN - 1} yellows`,
                    detail: "One more yellow card means a one-match ban.",
                    tone: "ok" as Tone,
                  })),
                ]
                  .slice(0, 6)
                  .map(({ p, tag, detail, tone }) => (
                    <li key={`${p.id}-${tag}`}>
                      <button
                        type="button"
                        onClick={() => setSelectedPlayerId(p.id)}
                        className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2 text-left hover:bg-[var(--surface-hover)]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-bold">{playerName(p)}</span>
                          <span className="block text-[11px] leading-snug text-[var(--muted)]">{detail}</span>
                        </span>
                        <span className={`shrink-0 text-xs font-extrabold tabular-nums ${TONE_TEXT[tone]}`}>{tag}</span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </Panel>

          {/* 5. Table pressure */}
          <Panel>
            <SectionBar
              title={played ? "Around you in the table" : "Your league"}
              right={
                <Button kind="quiet" onClick={() => openTarget("table")}>
                  Full table
                </Button>
              }
            />
            {!played ? (
              <p className="p-4 text-[13px] leading-relaxed text-[var(--muted)]">
                The table starts after the first round. A win is worth 3 points and a draw 1.
              </p>
            ) : (
              <ol className="divide-y divide-[var(--border)]">
                {around.map((r) => {
                  const c = clubsById.get(r.clubId);
                  const mine = r.clubId === career.userClubId;
                  return (
                    <li
                      key={r.clubId}
                      className={`flex min-h-[44px] items-center gap-2.5 px-4 py-1.5 text-[13px] ${mine ? "bg-[var(--accent)]/10 font-extrabold" : ""}`}
                    >
                      <span className="w-5 text-right tabular-nums text-[var(--muted)]">{r.position}</span>
                      {c && <Crest club={c} size={20} />}
                      <span className="min-w-0 flex-1 truncate">{r.clubName}</span>
                      <span className="hidden sm:block">
                        <FormStrip form={r.form} size="xs" />
                      </span>
                      <span className="w-7 text-right font-extrabold tabular-nums">{r.points}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>

          {view.upcoming.length > 0 && (
            <Panel>
              <SectionBar title="After that" />
              <ul className="divide-y divide-[var(--border)]">
                {view.upcoming.map((f) => {
                  const home = f.homeClubId === career.userClubId;
                  const opp = clubsById.get(home ? f.awayClubId : f.homeClubId);
                  return (
                    <li key={f.id} className="flex min-h-[44px] items-center gap-2.5 px-4 py-2 text-[13px]">
                      {opp && <Crest club={opp} size={22} />}
                      <span className="min-w-0 flex-1 truncate font-medium">{opp?.name}</span>
                      <span className="shrink-0 text-xs text-[var(--muted)]">
                        {f.competitionType === "league" ? "" : "Cup, "}
                        {home ? "home" : "away"}, {formatDate(f.date)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
