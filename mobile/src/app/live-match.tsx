import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';
import {
  TEAM_TALK_DEFINITIONS,
  computeLiveStandingsAtMinute,
  getDatabaseIndexes,
  getGoalFlashesAtMinute,
  type LiveMatchSession,
  type MatchEvent,
  type MatchSide,
  type TeamTalkTone,
} from '@/engine';
import { AveragePositionsMap } from '@/components/AnalyticsCharts';
import { Button, Choice, Panel, SegmentedTabs } from '@/components/Primitives';
import { ClubCrest } from '@/components/ProceduralAssets';
import { ChoiceCard } from '@/components/StoryCard';
import { LineupReveal } from '@/components/match/LineupReveal';
import {
  FullTimeView,
  PreMatchView,
  ShootoutBoard,
  TouchlinePanel,
} from '@/components/match/MatchViews';
import { MomentumGraph } from '@/components/match/MomentumGraph';
import { Pitch2D } from '@/components/match/Pitch2D';
import { triggerFeedback } from '@/lib/feedback';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

const SPEEDS = [1, 2, 4] as const;
const TICK_MS = { 1: 600, 2: 300, 4: 130 } as const;
const HIGHLIGHT_RATE = { 1: 1, 2: 1.35, 4: 2 } as const;

const FEED_HIGHLIGHTS = new Set<MatchEvent['type']>([
  'goal',
  'own_goal',
  'red_card',
  'yellow_card',
  'injury',
  'substitution',
  'var_review',
  'halftime',
  'kickoff',
  'extra_time',
  'shootout_kick',
  'fulltime',
]);

const DRAMA: ReadonlyArray<MatchEvent['type']> = [
  'goal',
  'own_goal',
  'shootout_kick',
  'red_card',
  'penalty',
  'injury',
  'woodwork',
  'var_review',
];

const isGoal = (e: MatchEvent) => e.type === 'goal' || e.type === 'own_goal';

function clockLabel(m: LiveMatchSession): string {
  switch (m.status) {
    case 'halftime':
      return 'HT';
    case 'extra_time_break':
      return '90\'';
    case 'penalties':
      return 'PENS';
    case 'finished':
      return 'FT';
    default:
      return m.addedMinute > 0 ? `${m.minute}+${m.addedMinute}'` : `${m.minute}'`;
  }
}

export default function LiveMatchRoute() {
  const insets = useSafeAreaInsets();
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const hapticsEnabled = useGameStore((s) => s.hapticsEnabled);
  const seenLineupRevealIds = useGameStore((s) => s.seenLineupRevealIds);
  const markLineupRevealSeen = useGameStore((s) => s.markLineupRevealSeen);
  const stepMatch = useGameStore((s) => s.stepMatch);
  const simMatchToEnd = useGameStore((s) => s.simMatchToEnd);
  const applyLiveTactics = useGameStore((s) => s.applyLiveTactics);
  const sendLiveTeamTalk = useGameStore((s) => s.sendLiveTeamTalk);
  const sendLiveShout = useGameStore((s) => s.sendLiveShout);
  const dismissAssistantNote = useGameStore((s) => s.dismissAssistantNote);
  const makeLiveSubstitution = useGameStore((s) => s.makeLiveSubstitution);

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(2);
  const [below, setBelow] = useState<'coach' | 'feed' | 'stats' | 'live_table'>('coach');
  const [slowMoReplay, setSlowMoReplay] = useState(false);
  const [shown, setShown] = useState<{ event: MatchEvent; replay: boolean } | null>(null);
  const [banner, setBanner] = useState<MatchEvent | null>(null);

  const playersById = useMemo(
    () => (career ? getDatabaseIndexes(career.database).playersById : new Map()),
    [career]
  );

  const match = career?.liveMatch ?? null;
  const userSide: MatchSide =
    match && match.away.clubId === career?.userClubId ? 'away' : 'home';

  const announce = useCallback(
    (event: MatchEvent) => {
      if (isGoal(event)) triggerFeedback('goal', hapticsEnabled);
      else if (event.type === 'red_card' || event.type === 'yellow_card') {
        triggerFeedback('card', hapticsEnabled);
      } else if (event.type === 'woodwork') triggerFeedback('woodwork', hapticsEnabled);
      if (
        ['goal', 'own_goal', 'red_card', 'injury', 'yellow_card', 'var_review'].includes(event.type)
      ) {
        setBanner(event);
      }
    },
    [hapticsEnabled]
  );

  const tick = useCallback(() => {
    const before = useGameStore.getState().career?.liveMatch;
    if (!before || before.status === 'finished') return;
    stepMatch(1);
    const after = useGameStore.getState().career?.liveMatch;
    if (!after) return;

    const fresh = after.events.slice(before.events.length);
    if (
      fresh.some(
        (e) => e.type === 'kickoff' || e.type === 'halftime' || e.type === 'extra_time'
      ) ||
      after.status === 'finished'
    ) {
      triggerFeedback('whistle', hapticsEnabled);
    }

    const mine = (e: MatchEvent) => e.side === userSide;
    const mustStop =
      ['finished', 'halftime', 'extra_time_break', 'penalties'].includes(after.status) ||
      fresh.some((e) => (e.type === 'injury' || e.type === 'red_card') && mine(e));
    if (mustStop) setIsPlaying(false);

    let star: MatchEvent | undefined;
    for (const type of DRAMA) {
      star = fresh.find((e) => e.type === type);
      if (star) break;
    }
    star ??= fresh.find((e) => e.type === 'yellow_card' || e.type === 'substitution');
    if (!star) return;

    if (star.sequence && star.sequence.length > 0) {
      setBanner(null);
      setShown({ event: star, replay: false });
    } else {
      announce(star);
    }
  }, [announce, hapticsEnabled, stepMatch, userSide]);

  const endHighlight = useCallback(() => {
    setShown((cur) => {
      if (cur && !cur.replay) {
        setTimeout(() => announce(cur.event), 0);
      }
      return null;
    });
  }, [announce]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 2100);
    return () => clearTimeout(t);
  }, [banner]);

  const running =
    isPlaying &&
    !shown &&
    !(banner && (isGoal(banner) || banner.type === 'red_card')) &&
    ['first_half', 'second_half', 'extra_time'].includes(match?.status ?? '');

  useEffect(() => {
    if (!running) return;
    const t = setTimeout(tick, TICK_MS[speed]);
    return () => clearTimeout(t);
  }, [running, speed, tick, match?.minute, match?.addedMinute, match?.status]);

  if (!career) return <Redirect href="/" />;
  if (!match) return <Redirect href="/(tabs)" />;

  const start = () => {
    setIsPlaying(true);
    tick();
  };
  const skipToEnd = () => {
    setIsPlaying(false);
    setShown(null);
    setBanner(null);
    simMatchToEnd();
  };

  if (match.status === 'pre_match') {
    const showReveal = !seenLineupRevealIds.includes(match.fixtureId);
    if (showReveal) {
      return (
        <LineupReveal
          career={career}
          match={match}
          userSide={userSide}
          onDone={() => markLineupRevealSeen(match.fixtureId)}
        />
      );
    }
    return (
      <View style={[styles.root, { backgroundColor: theme.background, paddingTop: Math.max(insets.top, 12) }]}>
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 36 }}>
          <PreMatchView
            session={match}
            userSide={userSide}
            playersById={playersById}
            onKickOff={start}
            onSkip={skipToEnd}
          />
        </ScrollView>
      </View>
    );
  }

  if (match.status === 'finished' && !shown && !banner) {
    return (
      <View style={[styles.root, { backgroundColor: theme.background, paddingTop: Math.max(insets.top, 12) }]}>
        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 36 }}>
          <FullTimeView session={match} userSide={userSide} playersById={playersById} />
        </ScrollView>
      </View>
    );
  }

  const hiddenFrom =
    shown && !shown.replay ? match.events.findIndex((e) => e.id === shown.event.id) : -1;
  const events = hiddenFrom >= 0 ? match.events.slice(0, hiddenFrom) : match.events;
  const hiddenGoals = hiddenFrom >= 0 ? match.events.slice(hiddenFrom).filter(isGoal) : [];
  const homeGoals = match.homeGoals - hiddenGoals.filter((e) => e.side === 'home').length;
  const awayGoals = match.awayGoals - hiddenGoals.filter((e) => e.side === 'away').length;
  const feed = events
    .filter((e) => FEED_HIGHLIGHTS.has(e.type) || e.highlightLevel === 'key')
    .slice()
    .reverse();

  const atBreak = !shown && (match.status === 'halftime' || match.status === 'extra_time_break');
  const mainAction =
    match.status === 'halftime'
      ? { label: 'Start 2nd half', run: start }
      : match.status === 'extra_time_break'
        ? { label: 'Start extra time', run: start }
        : match.status === 'penalties'
          ? {
              label: (match.shootout?.kicks.length ?? 0) === 0 ? 'First penalty' : 'Next penalty',
              run: tick,
            }
          : { label: isPlaying ? 'Pause' : 'Play', run: () => setIsPlaying((p) => !p) };

  const stats: ReadonlyArray<[string, string, string]> = [
    ['Possession', `${match.home.stats.possessionPct}%`, `${match.away.stats.possessionPct}%`],
    ['Shots', `${match.home.stats.shots}`, `${match.away.stats.shots}`],
    ['On target', `${match.home.stats.shotsOnTarget}`, `${match.away.stats.shotsOnTarget}`],
    ['xG', match.home.stats.xg.toFixed(1), match.away.stats.xg.toFixed(1)],
    ['Corners', `${match.home.stats.corners}`, `${match.away.stats.corners}`],
    ['Fouls', `${match.home.stats.fouls}`, `${match.away.stats.fouls}`],
  ];

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      {/* Sticky Broadcast Scoreboard + Skia Pitch */}
      <View
        style={[
          styles.topZone,
          {
            paddingTop: Math.max(insets.top, 8) + 4,
            backgroundColor: theme.surface,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <View style={styles.scoreRow}>
          <View style={styles.clubPillLeft}>
            <ClubCrest
              clubId={match.home.clubId}
              shortName={match.home.shortName ?? match.home.clubName.slice(0, 3)}
              primary={match.home.colors?.primary ?? '#17201b'}
              secondary={match.home.colors?.secondary ?? '#ffffff'}
              reputation={match.home.reputation}
              size={24}
            />
            <Text style={[styles.shortName, { color: theme.foreground }]} numberOfLines={1}>
              {match.home.shortName ?? match.home.clubName}
            </Text>
          </View>

          <View style={[styles.scoreBadge, { backgroundColor: theme.accent }]}>
            <Text style={[styles.scoreDigits, { color: theme.accentContrast }]}>
              {homeGoals} – {awayGoals}
            </Text>
            <Text style={[styles.clockText, { color: theme.accentContrast }]}>
              {clockLabel(match)}
            </Text>
          </View>

          <View style={styles.clubPillRight}>
            <Text style={[styles.shortName, { color: theme.foreground }]} numberOfLines={1}>
              {match.away.shortName ?? match.away.clubName}
            </Text>
            <ClubCrest
              clubId={match.away.clubId}
              shortName={match.away.shortName ?? match.away.clubName.slice(0, 3)}
              primary={match.away.colors?.primary ?? '#38BDF8'}
              secondary={match.away.colors?.secondary ?? '#ffffff'}
              reputation={match.away.reputation}
              size={24}
            />
          </View>
        </View>

        <Pitch2D
          session={match}
          highlight={shown?.event ?? null}
          rate={shown?.replay ? (slowMoReplay ? 0.45 : 0.85) : HIGHLIGHT_RATE[speed]}
          onHighlightEnd={endHighlight}
        >
          {banner ? (
            <View pointerEvents="none" style={styles.bannerOverlay}>
              <View
                style={[
                  styles.bannerPill,
                  {
                    backgroundColor: isGoal(banner)
                      ? '#1a7444'
                      : banner.type === 'red_card'
                        ? '#b4281f'
                        : 'rgba(11,14,20,0.92)',
                  },
                ]}
              >
                <Text style={styles.bannerTitle}>
                  {isGoal(banner)
                    ? 'GOAL!'
                    : banner.type === 'red_card'
                      ? 'RED CARD'
                      : banner.type === 'injury'
                        ? 'INJURY'
                        : 'KEY MOMENT'}
                </Text>
                <Text style={styles.bannerBody} numberOfLines={2}>
                  {banner.text}
                </Text>
              </View>
            </View>
          ) : null}
        </Pitch2D>

        {match.aroundTheGrounds && match.aroundTheGrounds.length > 0 && (() => {
          const flashes = getGoalFlashesAtMinute(match, match.minute);
          if (flashes.length === 0) return null;
          return (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: theme.surface2,
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 5,
              }}
            >
              <Text style={{ fontSize: 10, fontWeight: '900', color: theme.good }}>LIVE</Text>
              <Text style={{ flex: 1, fontSize: 11, fontWeight: '700', color: theme.foreground }} numberOfLines={1}>
                {flashes.map((f) => f.headline).join('  ·  ')}
              </Text>
            </View>
          );
        })()}

        {/* Playback Controls */}
        <View style={styles.controlsRow}>
          <Button
            kind="primary"
            label={mainAction.label}
            onPress={mainAction.run}
            style={{ flex: 1, minHeight: 40 }}
          />
          {(() => {
            const lastGoal = [...events].reverse().find((e) => isGoal(e) && e.sequence?.length);
            if (!lastGoal || shown) return null;
            return (
              <Pressable
                onPress={() => {
                  setSlowMoReplay(true);
                  setShown({ event: lastGoal, replay: true });
                }}
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 8,
                  borderRadius: 8,
                  backgroundColor: theme.surface2,
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: theme.foreground }}>0.5x Replay</Text>
              </Pressable>
            );
          })()}
          <View style={{ width: 112 }}>
            <Choice
              value={String(speed)}
              onChange={(v) => setSpeed(Number(v) as (typeof SPEEDS)[number])}
              options={[
                { id: '1', label: '1x' },
                { id: '2', label: '2x' },
                { id: '4', label: '4x' },
              ]}
            />
          </View>
          <Pressable onPress={skipToEnd} style={{ paddingHorizontal: 6, paddingVertical: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: theme.muted }}>Skip</Text>
          </Pressable>
        </View>
      </View>

      {/* Scrollable Coaching / Commentary / Stats / Live Table below pitch */}
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 32 }}>
        {atBreak && !match.halfTimeTalkDone && match.status === 'halftime' ? (
          <Panel style={{ padding: 14, gap: 8 }}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: theme.foreground }}>
              Half-time team talk
            </Text>
            {(['calm', 'motivate', 'demand', 'praise'] as TeamTalkTone[]).map((tone) => (
              <ChoiceCard
                key={tone}
                label={TEAM_TALK_DEFINITIONS[tone].label}
                effect={TEAM_TALK_DEFINITIONS[tone].description}
                onPress={() => sendLiveTeamTalk(tone, 'halftime')}
              />
            ))}
          </Panel>
        ) : null}

        {match.shootout ? <ShootoutBoard session={match} shootout={match.shootout} /> : null}

        <SegmentedTabs
          value={below}
          onChange={setBelow}
          items={[
            { id: 'coach', label: 'Touchline' },
            { id: 'feed', label: 'Feed' },
            { id: 'stats', label: 'Stats' },
            ...(match.aroundTheGrounds && match.aroundTheGrounds.length > 0
              ? [{ id: 'live_table' as const, label: 'Live Table' }]
              : []),
          ]}
        />

        {below === 'coach' && (
          <TouchlinePanel
            session={match}
            userSide={userSide}
            playersById={playersById}
            onApplyTactics={applyLiveTactics}
            onMakeSub={makeLiveSubstitution}
            onSendShout={sendLiveShout}
            onDismissNote={dismissAssistantNote}
          />
        )}

        {below === 'live_table' && (
          <Panel style={{ padding: 12, gap: 6 }}>
            <Text style={{ fontSize: 12, color: theme.muted, marginBottom: 4 }}>
              As-it-stands league standings updating live with every goal.
            </Text>
            {computeLiveStandingsAtMinute(career, match, match.minute).map((row, idx) => (
              <View
                key={row.clubId}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingVertical: 7,
                  borderTopWidth: idx > 0 ? StyleSheet.hairlineWidth : 0,
                  borderTopColor: theme.border,
                }}
              >
                <Text style={{ width: 20, fontSize: 12, fontWeight: '700', color: theme.muted }}>
                  {row.position}
                </Text>
                <Text
                  style={{
                    width: 24,
                    fontSize: 11,
                    fontWeight: '800',
                    color:
                      row.positionDelta > 0
                        ? theme.good
                        : row.positionDelta < 0
                          ? theme.danger
                          : theme.muted,
                  }}
                >
                  {row.positionDelta > 0
                    ? `↑${row.positionDelta}`
                    : row.positionDelta < 0
                      ? `↓${Math.abs(row.positionDelta)}`
                      : '–'}
                </Text>
                <Text
                  style={{
                    flex: 1,
                    fontSize: 13,
                    fontWeight: row.isUserClub ? '900' : '600',
                    color: theme.foreground,
                  }}
                  numberOfLines={1}
                >
                  {row.clubName}
                </Text>
                {row.liveScore ? (
                  <Text style={{ fontSize: 11, color: theme.muted }}>
                    {row.liveScore} {row.liveOpponentShort}
                  </Text>
                ) : null}
                <Text style={{ width: 28, textAlign: 'right', fontSize: 13, fontWeight: '800', color: theme.foreground }}>
                  {row.points}
                </Text>
              </View>
            ))}
          </Panel>
        )}

        {below === 'feed' && (
          <Panel style={{ padding: 14, gap: 10 }}>
            {feed.length === 0 ? (
              <Text style={{ fontSize: 13, color: theme.muted }}>
                Press Play to follow the match minute by minute.
              </Text>
            ) : (
              feed.slice(0, 30).map((ev) => (
                <View key={ev.id} style={[styles.feedRow, { borderTopColor: theme.border }]}>
                  <Text style={{ width: 42, fontSize: 12, fontWeight: '800', color: theme.muted }}>
                    {ev.type === 'shootout_kick'
                      ? 'PEN'
                      : `${ev.minute}${ev.addedMinute ? `+${ev.addedMinute}` : ''}'`}
                  </Text>
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 13,
                      lineHeight: 19,
                      fontWeight: isGoal(ev) || ev.type === 'red_card' ? '800' : '400',
                      color: isGoal(ev)
                        ? theme.good
                        : ev.type === 'red_card'
                          ? theme.danger
                          : theme.foreground,
                    }}
                  >
                    {ev.text}
                  </Text>
                </View>
              ))
            )}
          </Panel>
        )}

        {below === 'stats' && (
          <Panel style={{ padding: 14, gap: 12 }}>
            <MomentumGraph
              history={match.momentumHistory}
              events={events}
              homeColor={match.home.colors?.primary ?? '#10B981'}
              awayColor={match.away.colors?.primary ?? '#38BDF8'}
              homeShort={match.home.shortName ?? match.home.clubName.slice(0, 3)}
              awayShort={match.away.shortName ?? match.away.clubName.slice(0, 3)}
            />
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted }}>
                Average Tactical Shape ({match[userSide].clubName})
              </Text>
              <AveragePositionsMap team={match[userSide]} playersById={playersById} />
            </View>
            {stats.map(([label, h, a]) => (
              <View key={label} style={[styles.statRow, { borderTopColor: theme.border }]}>
                <Text style={[styles.statNum, { color: theme.foreground }]}>{h}</Text>
                <Text style={{ flex: 1, textAlign: 'center', fontSize: 13, color: theme.muted }}>
                  {label}
                </Text>
                <Text style={[styles.statNum, { color: theme.foreground }]}>{a}</Text>
              </View>
            ))}
          </Panel>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topZone: {
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 10,
    borderBottomWidth: 1,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  clubPillLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  clubPillRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  shortName: {
    fontSize: 13,
    fontWeight: '800',
    flexShrink: 1,
  },
  scoreBadge: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    alignItems: 'center',
    minWidth: 88,
  },
  scoreDigits: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  clockText: {
    fontSize: 11,
    fontWeight: '700',
    opacity: 0.85,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bannerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  bannerPill: {
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxWidth: '90%',
    alignItems: 'center',
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  bannerBody: {
    color: '#F8FAFC',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 2,
  },
  feedRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  statNum: {
    width: 54,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
  },
});
