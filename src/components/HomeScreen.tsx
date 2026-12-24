"use client";

import { useMemo } from "react";
import { computeLeagueTable, getNextActionSummary, isSeasonComplete } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { ClubCrest, NewsIllustration, StadiumBackdrop } from "./assets/ProceduralAssets";
import { AnimatedNumber, FormStrip, HairlineMeter, Panel, SectionBar } from "./ui/BroadcastPrimitives";
import { ArrowRightIcon, MedicalIcon } from "./ui/Icons";
import { TermHint } from "./TermHint";
import { GuidedFirstWeek } from "./GuidedFirstWeek";

function formatCash(eur: number): string {
  const sign = eur < 0 ? "-" : "";
  const abs = Math.abs(eur);
  if (abs >= 1_000_000) return `${sign}€${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}€${Math.round(abs / 1_000)}K`;
  return `${sign}€${abs}`;
}

export function HomeScreen() {
  const career = useGameStore((s) => s.career);
  const continueDay = useGameStore((s) => s.continueDay);
  const rolloverSeasonAction = useGameStore((s) => s.rolloverSeasonAction);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const setSquadSubTab = useGameStore((s) => s.setSquadSubTab);
  const setClubSubTab = useGameStore((s) => s.setClubSubTab);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);

  const summary = useMemo(() => (career ? getNextActionSummary(career) : null), [career]);
  const seasonDone = useMemo(() => (career ? isSeasonComplete(career) : false), [career]);

  const clubsById = useMemo(
    () => new Map((career?.database.clubs ?? []).map((c) => [c.id, c])),
    [career],
  );

  const userTableRow = useMemo(() => {
    if (!career) return null;
    const clubs = career.database.clubs.filter((c) => c.leagueId === career.userLeagueId);
    const fixtures = career.fixtures.filter((f) => f.competitionId === career.userLeagueId);
    const table = computeLeagueTable(clubs, fixtures, career.resultsByFixtureId);
    return table.find((r) => r.clubId === career.userClubId) ?? null;
  }, [career]);

  const upcomingFixtures = useMemo(() => {
    if (!career) return [];
    return career.fixtures
      .filter(
        (f) =>
          f.status === "scheduled" &&
          (f.homeClubId === career.userClubId || f.awayClubId === career.userClubId),
      )
      .slice(0, 4)
      .map((f) => {
        const isHome = f.homeClubId === career.userClubId;
        const opp = clubsById.get(isHome ? f.awayClubId : f.homeClubId);
        return {
          ...f,
          isHome,
          opponent: opp,
        };
      });
  }, [career, clubsById]);

  const medicalList = useMemo(() => {
    if (!career) return { injured: [], fatigued: [] };
    const squad = career.database.players.filter((p) => p.clubId === career.userClubId);
    const injured = squad
      .filter((p) => (career.playerStateById[p.id]?.injuryDays ?? 0) > 0)
      .map((p) => ({
        player: p,
        days: career.playerStateById[p.id]?.injuryDays ?? 0,
      }))
      .sort((a, b) => b.days - a.days);

    const fatigued = squad
      .filter(
        (p) =>
          (career.playerStateById[p.id]?.injuryDays ?? 0) === 0 &&
          (career.playerStateById[p.id]?.fitness ?? 100) < 72,
      )
      .map((p) => ({
        player: p,
        fitness: Math.round(career.playerStateById[p.id]?.fitness ?? 100),
      }))
      .sort((a, b) => a.fitness - b.fitness)
      .slice(0, 4);

    return { injured, fatigued };
  }, [career]);

  if (!career || !summary) return null;

  const userClub = clubsById.get(career.userClubId);
  const userLeague = career.database.leagues.find((l) => l.id === career.userLeagueId);
  const tactics = career.tacticsByClubId[career.userClubId];
  const nextFixture = upcomingFixtures[0];
  const nextOpp = nextFixture?.opponent;
  const board = career.competitions.board;
  const boardMood =
    board.confidence >= 80
      ? "Delighted"
      : board.confidence >= 65
        ? "Pleased"
        : board.confidence >= 45
          ? "Cautious"
          : "Under Pressure";

  return (
    <div className="space-y-4">
      <GuidedFirstWeek />

      {/* Broadcast Matchday / Next Action Command Deck */}
      <Panel accentColor={userClub?.colors.primary}>
        <div className="relative">
          {userClub && (
            <StadiumBackdrop
              stadiumName={userClub.stadium.name}
              capacity={userClub.stadium.capacity}
              primary={userClub.colors.primary}
            />
          )}
          <div className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">
                {career.currentDate} · {userLeague?.name} · {summary.kind === "play_match" ? "MATCHDAY LIVE" : "NEXT ACTION"}
              </p>
              <h1 className="mt-1 truncate text-xl font-black tracking-tight sm:text-2xl">
                {seasonDone ? `Season ${career.season}/${career.season + 1} Complete` : summary.detail}
              </h1>
              {nextFixture && nextOpp && !seasonDone && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                  <span className="border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--foreground)]">
                    {nextFixture.isHome ? "HOME" : "AWAY"}
                  </span>
                  <ClubCrest
                    clubId={nextOpp.id}
                    shortName={nextOpp.shortName}
                    primary={nextOpp.colors.primary}
                    secondary={nextOpp.colors.secondary}
                    reputation={nextOpp.reputation}
                    size={22}
                  />
                  <span className="font-semibold text-[var(--foreground)]">{nextOpp.name}</span>
                  <span className="font-mono">· {nextFixture.date} · Rep {nextOpp.reputation}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => (seasonDone ? rolloverSeasonAction() : continueDay())}
              className="flex min-h-[48px] w-full shrink-0 items-center justify-center gap-2 bg-[var(--accent)] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-[var(--accent-contrast)] transition hover:brightness-110 active:scale-[0.99] sm:w-auto"
            >
              <span>{seasonDone ? `Start Season ${career.season + 1}` : summary.label}</span>
              <ArrowRightIcon size={15} />
            </button>
          </div>
        </div>

        {/* Hairline Telemetry Bar */}
        <div className="grid grid-cols-2 gap-px border-t border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
          <button
            type="button"
            onClick={() => setActiveTab("league")}
            className="bg-[var(--surface)] px-4 py-3 text-left transition hover:bg-[var(--surface-hover)]"
          >
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">Table Position</p>
            <p className="mt-1 font-mono text-xl font-black">
              {userTableRow ? `#${userTableRow.position}` : "—"}
            </p>
            <p className="font-mono text-[11px] text-[var(--muted)]">
              {userTableRow ? `${userTableRow.points} pts · ${userTableRow.played}P` : "Pre-season"}
            </p>
          </button>

          <div className="bg-[var(--surface)] px-4 py-3 text-left transition hover:bg-[var(--surface-hover)]">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
              <TermHint termKey="BoardConfidence" label="Board Mood" />
            </p>
            <button
              type="button"
              onClick={() => {
                setClubSubTab("board");
                setActiveTab("club");
              }}
              className="mt-1 block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <div className="flex items-baseline gap-2">
                <AnimatedNumber value={board.confidence} format={(v) => `${Math.round(v)}%`} className="font-mono text-xl font-black" />
                <span className="text-[11px] font-bold text-[var(--accent)]">{boardMood}</span>
              </div>
              <div className="mt-1.5">
                <HairlineMeter value={board.confidence} tone="auto" />
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setSquadSubTab("tactics");
              setActiveTab("squad");
            }}
            className="bg-[var(--surface)] px-4 py-3 text-left transition hover:bg-[var(--surface-hover)]"
          >
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">Tactical Shape</p>
            <p className="mt-1 font-mono text-xl font-black">{tactics?.formation ?? "4-3-3"}</p>
            <p className="truncate text-[11px] capitalize text-[var(--muted)]">
              {(tactics?.mentality ?? "balanced").replace(/_/g, " ")} · {(tactics?.pressing ?? "balanced")} press
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setClubSubTab("finances");
              setActiveTab("club");
            }}
            className="bg-[var(--surface)] px-4 py-3 text-left transition hover:bg-[var(--surface-hover)]"
          >
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">Cash & Form</p>
            <p className="mt-1 font-mono text-lg font-black">{formatCash(career.clubOps.cashBalanceEur)}</p>
            <div className="mt-1">
              <FormStrip form={userTableRow?.form ?? []} size="xs" />
            </div>
          </button>
        </div>
      </Panel>

      {/* Main Hub Grid: Left (Injuries + Schedule) | Right (Manager Inbox) */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-5">
          {/* Medical Room & Squad Readiness */}
          <Panel>
            <SectionBar
              eyebrow="Medical & Fitness"
              title={
                <span className="flex items-center gap-1.5">
                  <MedicalIcon size={15} className={medicalList.injured.length > 0 ? "text-rose-500" : "text-[var(--accent)]"} />
                  <span>Injuries ({medicalList.injured.length})</span>
                </span>
              }
              right={
                <button
                  type="button"
                  onClick={() => {
                    setSquadSubTab("roster");
                    setActiveTab("squad");
                  }}
                  className="inline-flex min-h-[44px] items-center px-2 font-mono text-[11px] font-bold uppercase text-[var(--accent)] hover:underline"
                >
                  Squad
                </button>
              }
            />
            <div className="p-3.5 text-xs">
              {medicalList.injured.length === 0 ? (
                <p className="text-[var(--muted)]">Full bill of health — no players currently sidelined.</p>
              ) : (
                <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
                  {medicalList.injured.map(({ player, days }) => (
                    <li key={player.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedPlayerId(player.id)}
                        className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[var(--surface-hover)]"
                      >
                        <span className="truncate font-semibold">
                          <span className="mr-1.5 font-mono text-[10px] text-[var(--muted)]">
                            {player.positions.primary}
                          </span>
                          {player.firstName} {player.lastName}
                        </span>
                        <span className="shrink-0 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-400">
                          {days}d OUT
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {medicalList.fatigued.length > 0 && (
                <div className="mt-3 border-t border-[var(--border)] pt-2.5">
                  <p className="font-mono text-[10px] font-bold uppercase text-amber-400">
                    Low Match Fitness
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {medicalList.fatigued.map(({ player, fitness }) => (
                      <button
                        key={player.id}
                        type="button"
                        onClick={() => setSelectedPlayerId(player.id)}
                        className="min-h-[36px] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-[10px] hover:border-amber-400"
                      >
                        {player.lastName} <span className="text-amber-400">{fitness}%</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Panel>

          {/* Upcoming Schedule */}
          <Panel>
            <SectionBar
              eyebrow="Schedule"
              title="Upcoming Fixtures"
              right={
                <button
                  type="button"
                  onClick={() => setActiveTab("league")}
                  className="inline-flex min-h-[44px] items-center px-2 font-mono text-[11px] font-bold uppercase text-[var(--accent)] hover:underline"
                >
                  Full Calendar
                </button>
              }
            />
            <div className="p-3.5">
              {upcomingFixtures.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">All scheduled fixtures complete.</p>
              ) : (
                <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
                  {upcomingFixtures.map((fix) => (
                    <li key={fix.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="w-6 shrink-0 border border-[var(--border)] bg-[var(--surface-2)] py-0.5 text-center font-mono text-[10px] font-bold">
                          {fix.isHome ? "H" : "A"}
                        </span>
                        {fix.opponent && (
                          <ClubCrest
                            clubId={fix.opponent.id}
                            shortName={fix.opponent.shortName}
                            primary={fix.opponent.colors.primary}
                            secondary={fix.opponent.colors.secondary}
                            reputation={fix.opponent.reputation}
                            size={24}
                          />
                        )}
                        <span className="truncate font-semibold">{fix.opponent?.name ?? "Opponent"}</span>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-[var(--muted)]">
                        R{fix.round} · {fix.date}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>
        </div>

        {/* Manager Inbox */}
        <Panel className="min-w-0 lg:col-span-7">
          <SectionBar
            eyebrow="Club Wire"
            title={`Inbox & Reports (${career.news.length})`}
            subtitle={`Board objective: ${board.expectationLabel}`}
            right={
              <button
                type="button"
                onClick={() => {
                  setClubSubTab("board");
                  setActiveTab("club");
                }}
                className="inline-flex min-h-[44px] items-center px-2 font-mono text-[11px] font-bold uppercase text-[var(--accent)] hover:underline"
              >
                Archive
              </button>
            }
          />
          <ul className="divide-y divide-[var(--border)]">
            {career.news.slice(0, 7).map((item) => (
              <li key={item.id} className="flex items-start gap-3 px-4 py-3">
                <NewsIllustration category={item.category} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                      {item.category}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--muted)]">{item.date}</span>
                  </div>
                  <p className="mt-0.5 text-sm font-bold leading-snug">{item.headline}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{item.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
