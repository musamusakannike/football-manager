import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
} from '@/engine';
import { daysAway, formatDate, readBoard, type Tone } from '@shared-ui/readings';
import { StadiumBackdropImage } from '@/components/ModularArt';
import { Button, Panel } from '@/components/Primitives';
import { Crest } from '@/components/ProceduralAssets';
import { GUIDE_STEPS, GuideCard, StoryBody, useGuideStep } from '@/components/StoryCard';
import { useGameStore } from '@/store/gameStore';
import { toneColor, useAppTheme } from '@/theme/tokens';

export function HomeView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const isAdvancing = useGameStore((s) => s.isAdvancing);
  const continueDay = useGameStore((s) => s.continueDay);
  const continueOneDay = useGameStore((s) => s.continueOneDay);
  const rolloverSeasonAction = useGameStore((s) => s.rolloverSeasonAction);
  const openTarget = useGameStore((s) => s.openTarget);
  const setSubTab = useGameStore((s) => s.setSubTab);
  const skipTutorial = useGameStore((s) => s.skipTutorial);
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
  const board = career.competitions.board;
  const mood = readBoard(board.confidence);
  const isHome = fixture?.homeClubId === career.userClubId;
  const daysToMatch = fixture ? diffDays(career.currentDate, fixture.date) : 0;
  const competition =
    fixture?.competitionType === 'league'
      ? (career.database.leagues.find((l) => l.id === fixture.competitionId)?.name ?? 'League')
      : (career.competitions.cups.find((c) => c.id === fixture?.competitionId)?.name ?? 'Cup');
  const deadlineDay = career.pulse.deadlineHour !== null;

  const missing = readiness.injured.length + readiness.suspended.length;
  const squad: { value: string; note: string; tone: Tone } =
    readiness.verdict === 'fix'
      ? {
          value: 'Needs changes',
          note:
            readiness.unavailableInSquad.length === 1
              ? `${playerName(readiness.unavailableInSquad[0])} is picked but can't play`
              : `${readiness.unavailableInSquad.length} picked players can't play`,
          tone: 'bad',
        }
      : readiness.verdict === 'tired'
        ? daysToMatch >= 5
          ? { value: 'Recovering', note: 'Tired now, fresh by the next match', tone: 'good' }
          : { value: 'Tired legs', note: `${readiness.tiredStarters.length} starters need rest`, tone: 'ok' }
        : {
            value: 'Ready to play',
            note: missing === 0 ? 'Everyone is available' : `${missing} out, all covered`,
            tone: 'good',
          };

  const played = row && row.played > 0;
  const review = career.pulse.boardReview;
  const focusStory = focus.newsId ? career.news.find((n) => n.id === focus.newsId) : undefined;

  const readings = [
    { label: 'Your team', ...squad, target: 'tactics' as const },
    {
      label: 'League',
      value: played ? `${ordinal(row.position)} place` : 'Not started',
      note: played
        ? `${row.points} ${row.points === 1 ? 'point' : 'points'} from ${row.played} ${row.played === 1 ? 'match' : 'matches'}`
        : `${table.length} clubs, all level`,
      tone: (played && row.position > table.length - 3 ? 'bad' : 'plain') as Tone | 'plain',
      target: 'table' as const,
    },
    {
      label: 'Board',
      value: mood.label,
      note: review
        ? `Wants ${review.pointsNeeded - review.points} more points in ${review.matchesLeft}`
        : `Goal: ${board.expectationLabel.toLowerCase()}`,
      tone: (mood.tone === 'good' ? 'plain' : mood.tone) as Tone | 'plain',
      target: 'board' as const,
    },
  ];

  return (
    <View style={{ gap: 14 }}>
      {career.sacked ? (
        <Panel style={{ padding: 14, gap: 8, borderWidth: 2, borderColor: theme.danger }}>
          <Text style={{ fontSize: 14, fontWeight: '900', color: theme.danger }}>
            YOU HAVE BEEN SACKED BY THE BOARD.
          </Text>
          <Text style={{ fontSize: 12, color: theme.muted }}>
            Choose a new club from your job offers to continue your career.
          </Text>
          <Button
            kind="primary"
            label="Choose Next Club"
            onPress={() => openTarget('board')}
            fullWidth
          />
        </Panel>
      ) : null}
      {guide === 3 ? (
        <Text style={{ fontSize: 14, lineHeight: 20, color: theme.foreground, paddingHorizontal: 4 }}>
          <Text style={{ fontWeight: '900', color: theme.accent }}>LAST STEP. </Text>
          {GUIDE_STEPS[3].why}
        </Text>
      ) : null}

      {/* Stadium-Backdrop Next Match Hero */}
      <View
        style={[
          styles.heroCard,
          {
            backgroundColor: '#09142A',
            borderWidth: 2,
            borderColor: theme.borderStrong,
            borderBottomWidth: 4,
            overflow: 'hidden',
          },
        ]}
      >
        <StadiumBackdropImage variant="night" opacity={0.48} />
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            {seasonDone ? (
              <>
                <Text style={[styles.heroMeta, { color: '#FACC15' }]}>
                  SEASON {career.season}/{career.season + 1} COMPLETE
                </Text>
                <Text style={[styles.heroOpponent, { color: '#FFFFFF' }]}>
                  {row
                    ? `FINISHED ${ordinal(row.position).toUpperCase()} (${row.points} PTS)`
                    : 'SEASON COMPLETE'}
                </Text>
                <Text style={[styles.heroDetail, { color: '#CBD5E1' }]}>
                  The next season brings a fresh budget and new youth players.
                </Text>
              </>
            ) : fixture && opponent ? (
              <>
                <Text style={[styles.heroMeta, { color: '#FACC15' }]}>
                  {(daysToMatch === 0 ? 'MATCHDAY' : `NEXT MATCH ${daysAway(daysToMatch)}`).toUpperCase()} ·{' '}
                  {formatDate(fixture.date).toUpperCase()}
                </Text>
                <Text style={[styles.heroOpponent, { color: '#FFFFFF' }]}>
                  {opponent.name.toUpperCase()}
                </Text>
                <Text style={[styles.heroDetail, { color: '#CBD5E1' }]}>
                  {isHome ? 'At home' : 'Away'} in the {competition}
                  {occasion ? `. ${occasion.label}.` : ''}
                </Text>
              </>
            ) : (
              <Text style={[styles.heroOpponent, { color: '#FFFFFF' }]}>{summary.detail.toUpperCase()}</Text>
            )}
          </View>

          {!seasonDone && opponent ? <Crest club={opponent} size={74} /> : null}
        </View>

        <View style={{ gap: 8 }}>
          <Button
            kind="primary"
            disabled={isAdvancing}
            label={
              isAdvancing
                ? 'Moving on…'
                : seasonDone
                  ? 'Start the next season'
                  : summary.label
            }
            onPress={() => void (seasonDone ? rolloverSeasonAction() : continueDay())}
            fullWidth
            style={{ minHeight: 54 }}
            icon={
              !isAdvancing ? (
                <Ionicons name="arrow-forward" size={18} color={theme.accentContrast} />
              ) : undefined
            }
          />

          {!seasonDone &&
          summary.kind === 'advance_day' &&
          daysToMatch > 1 &&
          !deadlineDay &&
          guide !== 3 ? (
            <Pressable
              disabled={isAdvancing}
              onPress={() => void continueOneDay()}
              style={{ alignItems: 'center', paddingVertical: 6 }}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#E2E8F0', letterSpacing: 0.5 }}>
                MOVE ONE DAY ONLY →
              </Text>
            </Pressable>
          ) : null}

          {deadlineDay ? (
            <Text style={{ fontSize: 12.5, color: '#FACC15', fontWeight: '700' }}>
              Deadline day: each press moves on a few hours.
            </Text>
          ) : null}
        </View>
      </View>

      {/* Press Desk Quick Banner */}
      <Pressable
        onPress={() => setSubTab('home', 'press')}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: theme.surface,
          borderColor: theme.breakingRed,
          borderWidth: 1.5,
          borderBottomWidth: 3,
          borderRadius: 14,
          paddingHorizontal: 14,
          paddingVertical: 12,
          gap: 10,
        }}
      >
        <View style={{ backgroundColor: theme.breakingRed, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 }}>
          <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 }}>PRESS</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13, fontWeight: '900', color: theme.foreground }}>
            TODAY&apos;S BACK PAGES ARE OUT
          </Text>
          <Text style={{ fontSize: 11.5, color: theme.muted }}>
            Read 4 newspapers, transfer wire &amp; share front pages
          </Text>
        </View>
        <Ionicons name="newspaper-outline" size={20} color={theme.accent} />
      </Pressable>

      {guide === 'done' ? (
        <Panel style={{ padding: 16 }}>
          <Text style={{ fontSize: 16, fontWeight: '800', color: theme.foreground }}>
            You are up and running
          </Text>
          <Text style={{ fontSize: 14, color: theme.muted, marginTop: 4, lineHeight: 20 }}>
            Check your squad between matches, answer the inbox, and guide your club through the season.
          </Text>
          <Button
            label="Got it"
            onPress={skipTutorial}
            style={{ marginTop: 12, alignSelf: 'flex-start' }}
          />
        </Panel>
      ) : null}

      {/* Focus item */}
      {!seasonDone && focus.id !== 'clear' ? (
        <Panel style={{ padding: 16 }}>
          <Text style={{ fontSize: 17, fontWeight: '800', color: theme.foreground, marginBottom: 8 }}>
            {focus.title}
          </Text>
          {focusStory ? (
            <StoryBody item={focusStory} />
          ) : (
            <View style={{ gap: 10 }}>
              <Text style={{ fontSize: 14, lineHeight: 20, color: theme.muted }}>{focus.why}</Text>
              {focus.link ? (
                <Button
                  label={focus.link.label}
                  onPress={() => openTarget(focus.link!.target)}
                  style={{ alignSelf: 'flex-start' }}
                />
              ) : null}
            </View>
          )}
        </Panel>
      ) : null}

      {/* Three readings */}
      <Panel>
        {readings.map((r, idx) => (
          <Pressable
            key={r.label}
            onPress={() => openTarget(r.target)}
            style={[
              styles.readingRow,
              idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 12, color: theme.muted }}>{r.label}</Text>
              <Text
                style={{
                  fontSize: 17,
                  fontWeight: '800',
                  color: toneColor(r.tone, theme),
                  marginTop: 2,
                }}
              >
                {r.value}
              </Text>
              <Text style={{ fontSize: 13, color: theme.muted, marginTop: 2 }}>{r.note}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.muted} />
          </Pressable>
        ))}
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 16,
    padding: 18,
    gap: 16,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroMeta: {
    fontSize: 13,
    fontWeight: '600',
    opacity: 0.9,
  },
  heroOpponent: {
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: -0.6,
    marginTop: 4,
  },
  heroDetail: {
    fontSize: 14,
    marginTop: 4,
    opacity: 0.92,
    lineHeight: 20,
  },
  readingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
});
