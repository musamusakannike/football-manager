import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  getDatabaseIndexes,
  getFormationCoords,
  getFormationSlots,
  getUserLeagueTable,
  normalizeTactics,
  playerName,
  type GameState,
  type LiveMatchSession,
  type MatchSide,
} from '@/engine';
import { ManagerBust, PlayerBust, StadiumBackdropImage } from '@/components/ModularArt';
import { Button, FormStrip } from '@/components/Primitives';
import { ClubCrest } from '@/components/ProceduralAssets';

const COUNTDOWN_SECONDS = 6;

function shortName(full: string): string {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : full;
}

/**
 * Pre-match Line-up Reveal broadcast screen:
 * Displays starting XI as modular busts on the pitch with numbered name plates,
 * substitutes bench strip, manager card with league position & recent form,
 * and a 6-second auto-continue countdown that can be tapped anywhere to skip.
 */
export function LineupReveal({
  career,
  match,
  userSide,
  onDone,
}: {
  career: GameState;
  match: LiveMatchSession;
  userSide: MatchSide;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);
  const [pitchSize, setPitchSize] = useState({ width: 340, height: 390 });

  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (secondsLeft === 0) {
      onDone();
    }
  }, [secondsLeft, onDone]);

  const indexes = useMemo(() => getDatabaseIndexes(career.database), [career.database]);
  const userClub = indexes.clubsById.get(career.userClubId);
  const opponentId = userSide === 'home' ? match.away.clubId : match.home.clubId;
  const opponentClub = indexes.clubsById.get(opponentId);

  const rawTactics = career.tacticsByClubId[career.userClubId];
  const tactics = useMemo(
    () => (rawTactics ? normalizeTactics(rawTactics) : null),
    [rawTactics]
  );

  const slots = tactics ? getFormationSlots(tactics) : [];
  const coords = tactics ? getFormationCoords(tactics) : [];
  const team = userSide === 'home' ? match.home : match.away;
  const primary = userClub?.colors.primary ?? '#1D4ED8';
  const secondary = userClub?.colors.secondary ?? '#FACC15';

  // League position & recent form
  const { position, points, recentForm } = useMemo(() => {
    const table = getUserLeagueTable(career);
    const row = table.find((r) => r.clubId === career.userClubId);
    const form: Array<'W' | 'D' | 'L'> = (row?.form ?? []).slice(-5) as Array<'W' | 'D' | 'L'>;
    return {
      position: row?.position ?? null,
      points: row?.points ?? 0,
      recentForm: form,
    };
  }, [career]);

  const progressPct = ((COUNTDOWN_SECONDS - secondsLeft) / COUNTDOWN_SECONDS) * 100;

  return (
    <View style={styles.root}>
      <StadiumBackdropImage variant="night" opacity={0.52} />

      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: Math.max(insets.top, 12) + 8,
            paddingBottom: Math.max(insets.bottom, 16) + 12,
          },
        ]}
      >
        {/* Top Broadcast Bar */}
        <Pressable onPress={onDone} style={styles.topCard}>
          <View style={styles.matchupRow}>
            <View style={styles.teamBadge}>
              <ClubCrest
                clubId={match.home.clubId}
                shortName={match.home.shortName ?? match.home.clubName.slice(0, 3).toUpperCase()}
                primary={match.home.colors?.primary ?? '#1D4ED8'}
                secondary={match.home.colors?.secondary ?? '#FFFFFF'}
                reputation={match.home.reputation}
                size={30}
              />
              <Text style={styles.clubLabel} numberOfLines={1}>
                {match.home.clubName.toUpperCase()}
              </Text>
            </View>
            <View style={styles.vsPill}>
              <Text style={styles.vsText}>VS</Text>
            </View>
            <View style={[styles.teamBadge, { justifyContent: 'flex-end' }]}>
              <Text style={[styles.clubLabel, { textAlign: 'right' }]} numberOfLines={1}>
                {match.away.clubName.toUpperCase()}
              </Text>
              <ClubCrest
                clubId={match.away.clubId}
                shortName={match.away.shortName ?? match.away.clubName.slice(0, 3).toUpperCase()}
                primary={match.away.colors?.primary ?? '#38BDF8'}
                secondary={match.away.colors?.secondary ?? '#FFFFFF'}
                reputation={match.away.reputation}
                size={30}
              />
            </View>
          </View>

          <View style={styles.countdownRow}>
            <Text style={styles.revealTag}>
              STARTING XI · {tactics?.customFormation?.name ?? tactics?.formation ?? 'XI'}
            </Text>
            <Text style={styles.countdownText}>TAP TO SKIP · {secondsLeft}S</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
          </View>
        </Pressable>

        {/* Pitch with 11 PlayerBusts + Numbered Name Plates */}
        <Pressable
          onPress={onDone}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) setPitchSize({ width, height });
          }}
          style={styles.pitch}
        >
          <Svg
            viewBox="0 0 100 120"
            style={StyleSheet.absoluteFill}
            preserveAspectRatio="none"
          >
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <Rect
                key={i}
                x={0}
                y={i * 15}
                width={100}
                height={15}
                fill={i % 2 === 0 ? '#166534' : '#15803D'}
              />
            ))}
            <Rect x={4} y={4} width={92} height={112} fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth={0.8} />
            <Path d="M 4 60 L 96 60" stroke="rgba(255,255,255,0.42)" strokeWidth={0.8} />
            <Circle cx={50} cy={60} r={11} fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth={0.8} />
            <Rect x={24} y={4} width={52} height={16} fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth={0.8} />
            <Rect x={24} y={100} width={52} height={16} fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth={0.8} />
          </Svg>

          {team.onPitchIds.slice(0, 11).map((pid, idx) => {
            const coord = coords[idx] ?? { x: 50, y: 50 };
            const leftPx = (coord.y / 100) * pitchSize.width;
            const topPx = ((100 - Math.min(92, Math.max(8, coord.x))) / 100) * pitchSize.height;
            const p = indexes.playersById.get(pid);
            const shirt = idx + 1;
            const label = shortName(p ? playerName(p) : `Player ${shirt}`);
            return (
              <View
                key={pid}
                style={[
                  styles.playerNode,
                  {
                    left: Math.max(4, Math.min(pitchSize.width - 74, leftPx - 35)),
                    top: Math.max(4, Math.min(pitchSize.height - 62, topPx - 30)),
                  },
                ]}
              >
                <PlayerBust
                  playerId={pid}
                  primary={primary}
                  secondary={secondary}
                  size={40}
                  shirtNumber={shirt}
                />
                <View style={styles.namePlate}>
                  <Text style={styles.plateNum}>{shirt}</Text>
                  <Text style={styles.plateName} numberOfLines={1}>
                    {label.toUpperCase()}
                  </Text>
                </View>
              </View>
            );
          })}
        </Pressable>

        {/* Substitutes Strip */}
        <View style={styles.subsCard}>
          <Text style={styles.subsHeading}>SUBSTITUTES BENCH ({team.benchIds.length})</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {team.benchIds.map((pid, i) => {
              const p = indexes.playersById.get(pid);
              return (
                <View key={pid} style={styles.subChip}>
                  <Text style={styles.subNum}>#{12 + i}</Text>
                  <Text style={styles.subName} numberOfLines={1}>
                    {shortName(p ? playerName(p) : `Sub ${i + 1}`)}
                  </Text>
                  <Text style={styles.subPos}>{p?.positions.primary ?? slots[i] ?? 'SUB'}</Text>
                </View>
              );
            })}
          </ScrollView>
        </View>

        {/* Manager & Form Card */}
        <View style={styles.managerCard}>
          <ManagerBust
            seedId={`mgr:${career.managerName}:${career.userClubId}`}
            accent="#FACC15"
            size={60}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.mgrKicker}>HEAD COACH · {userClub?.name.toUpperCase()}</Text>
            <Text style={styles.mgrName} numberOfLines={1}>
              {career.managerName.toUpperCase()}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={styles.mgrMeta}>
                {position ? `POS #${position} · ${points} PTS` : 'CUP TIE'}
              </Text>
              <FormStrip form={recentForm} />
            </View>
          </View>
          {opponentClub ? (
            <View style={{ alignItems: 'center', gap: 2 }}>
              <Text style={styles.oppLabel}>OPP</Text>
              <ClubCrest
                clubId={opponentClub.id}
                shortName={opponentClub.shortName}
                primary={opponentClub.colors.primary}
                secondary={opponentClub.colors.secondary}
                reputation={opponentClub.reputation}
                size={28}
              />
            </View>
          ) : null}
        </View>

        <Button kind="primary" fullWidth label="Skip To Kick-Off" onPress={onDone} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#071021',
  },
  scroll: {
    paddingHorizontal: 14,
    gap: 12,
  },
  topCard: {
    backgroundColor: 'rgba(15, 29, 54, 0.92)',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#345388',
    padding: 12,
    gap: 8,
  },
  matchupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  teamBadge: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clubLabel: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  vsPill: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  vsText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  countdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  revealTag: {
    color: '#FACC15',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  countdownText: {
    color: '#94A8C7',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  progressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#162849',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FACC15',
  },
  pitch: {
    width: '100%',
    aspectRatio: 0.84,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#345388',
  },
  playerNode: {
    position: 'absolute',
    width: 70,
    alignItems: 'center',
  },
  namePlate: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(7, 16, 33, 0.92)',
    borderWidth: 1,
    borderColor: '#345388',
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 2,
    maxWidth: 74,
  },
  plateNum: {
    color: '#FACC15',
    fontSize: 9,
    fontWeight: '900',
  },
  plateName: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    flexShrink: 1,
  },
  subsCard: {
    backgroundColor: 'rgba(15, 29, 54, 0.92)',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#21375E',
    padding: 12,
    gap: 8,
  },
  subsHeading: {
    color: '#94A8C7',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  subChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#162849',
    borderWidth: 1,
    borderColor: '#294473',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  subNum: {
    color: '#FACC15',
    fontSize: 10,
    fontWeight: '900',
  },
  subName: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '800',
    maxWidth: 78,
  },
  subPos: {
    color: '#94A8C7',
    fontSize: 10,
    fontWeight: '800',
  },
  managerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(15, 29, 54, 0.94)',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#345388',
    padding: 12,
  },
  mgrKicker: {
    color: '#FACC15',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  mgrName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  mgrMeta: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '800',
  },
  oppLabel: {
    color: '#94A8C7',
    fontSize: 9,
    fontWeight: '900',
  },
});
