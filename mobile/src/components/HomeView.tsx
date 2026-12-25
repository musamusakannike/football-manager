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
        ? `${row.points} points from ${row.played} ${row.played === 1 ? 'match' : 'matches'}`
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
          <Text style={{ fontSize: 14, fontWeight: '800', color: theme.danger }}>
            You have been sacked by the board.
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
          <Text style={{ fontWeight: '800' }}>Last step. </Text>
          {GUIDE_STEPS[3].why}
        </Text>
      ) : null}

      {/* Club-coloured Next Match Hero */}
      <View style={[styles.heroCard, { backgroundColor: theme.club }]}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            {seasonDone ? (
              <>
                <Text style={[styles.heroMeta, { color: theme.clubInk }]}>
                  Season {career.season}/{career.season + 1} is over
                </Text>
                <Text style={[styles.heroOpponent, { color: theme.clubInk }]}>
                  {row
                    ? `Finished ${ordinal(row.position)} (${row.points} pts)`
                    : 'Season complete'}
                </Text>
                <Text style={[styles.heroDetail, { color: theme.clubInk }]}>
                  The next season brings a fresh budget and new youth players.
                </Text>
              </>
            ) : fixture && opponent ? (
              <>
                <Text style={[styles.heroMeta, { color: theme.clubInk }]}>
                  {daysToMatch === 0 ? 'Matchday' : `Next match ${daysAway(daysToMatch)}`},{' '}
                  {formatDate(fixture.date)}
                </Text>
                <Text style={[styles.heroOpponent, { color: theme.clubInk }]}>
                  {opponent.name}
                </Text>
                <Text style={[styles.heroDetail, { color: theme.clubInk }]}>
                  {isHome ? 'At home' : 'Away'} in the {competition}
                  {occasion ? `. ${occasion.label}.` : ''}
                </Text>
              </>
            ) : (
              <Text style={[styles.heroOpponent, { color: theme.clubInk }]}>{summary.detail}</Text>
            )}
          </View>

          {!seasonDone && opponent ? <Crest club={opponent} size={74} /> : null}
        </View>

        <View style={{ gap: 8 }}>
          <Button
            kind="club"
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
            style={{ minHeight: 52 }}
            icon={
              !isAdvancing ? (
                <Ionicons name="arrow-forward" size={18} color={theme.club} />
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
              style={{ alignItems: 'center', paddingVertical: 8 }}
            >
              <Text style={{ fontSize: 14, fontWeight: '600', color: theme.clubInk, textDecorationLine: 'underline' }}>
                Move one day only
              </Text>
            </Pressable>
          ) : null}

          {deadlineDay ? (
            <Text style={{ fontSize: 13, color: theme.clubInk, opacity: 0.9 }}>
              Deadline day: each press moves on a few hours.
            </Text>
          ) : null}
        </View>
      </View>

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
