import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  FORMATION_IDS,
  FORMATIONS,
  SHOUT_COOLDOWN_MINUTES,
  SHOUT_DEFINITIONS,
  TEAM_TALK_DEFINITIONS,
  computePlayerMatchRating,
  createEmptyPlayerActions,
  describeLayoff,
  finalizeLiveMatch,
  generatePreMatchReport,
  getPositionGroup,
  getResultWinnerSide,
  playerName,
  type FormationId,
  type LiveMatchSession,
  type MatchSide,
  type PenaltyShootout,
  type Player,
  type TacticalChangePatch,
  type TeamTalkTone,
  type TouchlineShout,
} from '@/engine';
import { Button, Choice, More, Panel, PickerButton, SegmentedTabs } from '@/components/Primitives';
import { ClubCrest, PlayerAvatar } from '@/components/ProceduralAssets';
import { ChoiceCard } from '@/components/StoryCard';
import { PlayerJob, TeamStyle } from '@/components/TeamStyle';
import { MomentumGraph } from '@/components/match/MomentumGraph';
import { Pitch2D } from '@/components/match/Pitch2D';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

const WEATHER_NOTE = {
  clear: 'Clear and dry. No excuses.',
  overcast: 'Overcast and still. Good football weather.',
  rain: 'Wet pitch: passes skid, tackles slide, and more mistakes happen.',
  windy: 'Windy: long passes and crosses are harder to judge.',
  snow: 'Snow: heavy legs, slow ball, more mistakes.',
} as const;

export function MatchTeamsRow({
  session,
  center,
}: {
  session: LiveMatchSession;
  center: React.ReactNode;
}) {
  const theme = useAppTheme();
  return (
    <View style={styles.teamsRow}>
      <View style={styles.teamCol}>
        <ClubCrest
          clubId={session.home.clubId}
          shortName={session.home.shortName ?? session.home.clubName.slice(0, 3)}
          primary={session.home.colors?.primary ?? '#17201b'}
          secondary={session.home.colors?.secondary ?? '#ffffff'}
          reputation={session.home.reputation}
          size={44}
        />
        <Text style={[styles.teamName, { color: theme.foreground }]} numberOfLines={2}>
          {session.home.clubName}
        </Text>
      </View>

      <View style={styles.centerCol}>{center}</View>

      <View style={styles.teamCol}>
        <ClubCrest
          clubId={session.away.clubId}
          shortName={session.away.shortName ?? session.away.clubName.slice(0, 3)}
          primary={session.away.colors?.primary ?? '#38BDF8'}
          secondary={session.away.colors?.secondary ?? '#ffffff'}
          reputation={session.away.reputation}
          size={44}
        />
        <Text style={[styles.teamName, { color: theme.foreground }]} numberOfLines={2}>
          {session.away.clubName}
        </Text>
      </View>
    </View>
  );
}

export function ShootoutBoard({
  session,
  shootout,
}: {
  session: LiveMatchSession;
  shootout: PenaltyShootout;
}) {
  const theme = useAppTheme();
  const renderKicks = (side: MatchSide) => {
    const kicks = shootout.kicks.filter((k) => k.side === side);
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 4 }}>
        {kicks.map((k, idx) => {
          const scored = k.outcome === 'scored';
          return (
            <View
              key={idx}
              style={[
                styles.penDot,
                { backgroundColor: scored ? theme.good : theme.danger },
              ]}
            >
              <Text style={{ fontSize: 10, fontWeight: '800', color: theme.onStatus }}>
                {scored ? '✓' : '✕'}
              </Text>
            </View>
          );
        })}
      </View>
    );
  };

  return (
    <Panel style={{ padding: 14, gap: 10 }}>
      <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
        Penalty Shootout · {shootout.homeScore}–{shootout.awayScore}
      </Text>
      <View style={{ gap: 8 }}>
        <View>
          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted }}>
            {session.home.clubName}
          </Text>
          {renderKicks('home')}
        </View>
        <View>
          <Text style={{ fontSize: 12, fontWeight: '700', color: theme.muted }}>
            {session.away.clubName}
          </Text>
          {renderKicks('away')}
        </View>
      </View>
    </Panel>
  );
}

export function PreMatchView({
  session,
  userSide,
  playersById,
  onKickOff,
  onSkip,
}: {
  session: LiveMatchSession;
  userSide: MatchSide;
  playersById: ReadonlyMap<string, Player>;
  onKickOff: () => void;
  onSkip: () => void;
}) {
  const theme = useAppTheme();
  const applyLiveTactics = useGameStore((s) => s.applyLiveTactics);
  const sendLiveTeamTalk = useGameStore((s) => s.sendLiveTeamTalk);
  const [applied, setApplied] = useState(false);
  const [tab, setTab] = useState<'talk' | 'report' | 'teams' | 'ground'>('talk');

  const report = useMemo(
    () => generatePreMatchReport(session, playersById, userSide),
    [session, playersById, userSide]
  );

  return (
    <View style={{ gap: 14 }}>
      <Panel style={{ padding: 18, gap: 14 }}>
        <MatchTeamsRow
          session={session}
          center={<Text style={{ fontSize: 20, fontWeight: '700', color: theme.muted }}>v</Text>}
        />
        {session.occasion ? (
          <Text style={{ fontSize: 13, textAlign: 'center', color: theme.muted, lineHeight: 19 }}>
            <Text style={{ fontWeight: '800', color: theme.foreground }}>
              {session.occasion.label}.{' '}
            </Text>
            {session.occasion.detail}
          </Text>
        ) : null}
        <Button kind="primary" label="Kick off" onPress={onKickOff} fullWidth style={{ minHeight: 52 }} />
        <Button kind="quiet" label="Skip to the result" onPress={onSkip} fullWidth />
      </Panel>

      <Panel style={{ padding: 14, gap: 14 }}>
        <SegmentedTabs
          scrollable
          value={tab}
          onChange={setTab}
          items={[
            { id: 'talk', label: 'Team talk' },
            { id: 'report', label: 'Opponent' },
            { id: 'teams', label: 'Line-ups' },
            { id: 'ground', label: 'Conditions' },
          ]}
        />

        {tab === 'talk' &&
          (session.preMatchTalkDone ? (
            <Text style={{ fontSize: 14, color: theme.foreground }}>
              Message delivered. They are in the tunnel.
            </Text>
          ) : (
            <View style={{ gap: 8 }}>
              <Text style={{ fontSize: 13, color: theme.muted }}>
                One message before they go out, if you want to.
              </Text>
              {(['calm', 'motivate', 'demand', 'no_pressure'] as TeamTalkTone[]).map((tone) => (
                <ChoiceCard
                  key={tone}
                  label={TEAM_TALK_DEFINITIONS[tone].label}
                  effect={TEAM_TALK_DEFINITIONS[tone].description}
                  onPress={() => sendLiveTeamTalk(tone, 'pre_match')}
                />
              ))}
            </View>
          ))}

        {tab === 'report' && (() => {
          const userTeam = userSide === 'home' ? session.home : session.away;
          const oppInst = userTeam.tactics.oppositionInstructions ?? {};
          return (
            <View style={{ gap: 12 }}>
              {report.opponentManagerName ? (
                <View style={{ padding: 12, borderRadius: 10, backgroundColor: theme.surface2 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: theme.muted, textTransform: 'uppercase' }}>
                    Opposing Manager
                  </Text>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground, marginTop: 2 }}>
                    {report.opponentManagerName}
                    {report.opponentArchetypeLabel ? ` · ${report.opponentArchetypeLabel}` : ''}
                  </Text>
                </View>
              ) : null}

              <Text style={{ fontSize: 14, lineHeight: 20, color: theme.foreground }}>
                {report.tacticalSummary}
              </Text>
              <View>
                <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
                  Assistant suggests
                </Text>
                <Text style={{ fontSize: 13, lineHeight: 19, color: theme.muted, marginTop: 4 }}>
                  {report.assistantRecommendation}
                </Text>
                {report.recommendedPatch ? (
                  <Button
                    disabled={applied}
                    label={applied ? 'Done, tactics changed' : 'Use this advice'}
                    onPress={() => {
                      applyLiveTactics(report.recommendedPatch!);
                      setApplied(true);
                    }}
                    style={{ marginTop: 10, alignSelf: 'flex-start' }}
                  />
                ) : null}
              </View>

              <View style={{ padding: 12, borderRadius: 10, backgroundColor: theme.surface2, gap: 10 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.foreground }}>
                  OPPOSITION INSTRUCTIONS
                </Text>
                <PickerButton
                  label="Tackle Intensity"
                  value={oppInst.tackleIntensity ?? 'normal'}
                  options={[
                    { id: 'cautious', label: 'Stay on Feet (fewer cards)' },
                    { id: 'normal', label: 'Normal Tackling' },
                    { id: 'hard', label: 'Get Stuck In (+disruption)' },
                  ]}
                  onChange={(tackleIntensity) =>
                    applyLiveTactics({
                      oppositionInstructions: {
                        ...oppInst,
                        tackleIntensity: tackleIntensity as 'normal' | 'hard' | 'cautious',
                      },
                    })
                  }
                />
                <PickerButton
                  label="Tight-Mark Threat"
                  value={oppInst.markPlayerId ?? ''}
                  options={[
                    { id: '', label: 'None (zonal)' },
                    ...report.keyThreats.map((t) => ({
                      id: t.playerId,
                      label: `${t.name} (${t.position}, ${t.ovr})`,
                    })),
                  ]}
                  onChange={(markPlayerId) =>
                    applyLiveTactics({
                      oppositionInstructions: {
                        ...oppInst,
                        markPlayerId: markPlayerId || undefined,
                      },
                    })
                  }
                />
              </View>
            </View>
          );
        })()}

        {tab === 'teams' && <Pitch2D session={session} mode="lineup" />}

        {tab === 'ground' && (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
              {session.environment.stadiumName}
            </Text>
            <Text style={{ fontSize: 13, color: theme.muted }}>
              Attendance: {session.environment.attendance.toLocaleString('en')} /{' '}
              {session.environment.capacity.toLocaleString('en')}
            </Text>
            <Text style={{ fontSize: 13, color: theme.muted }}>
              Weather: {WEATHER_NOTE[session.environment.weather]}
            </Text>
            <Text style={{ fontSize: 13, color: theme.muted }}>
              Referee: {session.environment.refereeName} (
              {session.environment.refereeStrictness >= 0.7
                ? 'strict with cards'
                : session.environment.refereeStrictness <= 0.35
                  ? 'lets play flow'
                  : 'balanced'}
              )
            </Text>
          </View>
        )}
      </Panel>
    </View>
  );
}

export function TouchlinePanel({
  session,
  userSide,
  playersById,
  onApplyTactics,
  onMakeSub,
  onSendShout,
  onDismissNote,
}: {
  session: LiveMatchSession;
  userSide: MatchSide;
  playersById: ReadonlyMap<string, Player>;
  onApplyTactics: (patch: TacticalChangePatch) => void;
  onMakeSub: (outId: string, inId: string) => { ok: boolean; reason?: string };
  onSendShout: (shout: TouchlineShout) => { ok: boolean; reason?: string };
  onDismissNote: (noteId: string) => void;
}) {
  const theme = useAppTheme();
  const [tab, setTab] = useState<'shout' | 'subs' | 'tactics' | 'assistant'>('shout');
  const [selectedOutId, setSelectedOutId] = useState('');
  const [selectedInId, setSelectedInId] = useState('');
  const [selectedRolePlayerId, setSelectedRolePlayerId] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const team = session[userSide];
  const isFinished = session.status === 'finished';
  const isFreeWindow = ['halftime', 'pre_match', 'extra_time_break'].includes(session.status);
  const goalsFor = userSide === 'home' ? session.homeGoals : session.awayGoals;
  const goalsAgainst = userSide === 'home' ? session.awayGoals : session.homeGoals;
  const slots = FORMATIONS[team.tactics.formation].slots;
  const activeNotes = session.assistantNotes.filter((n) => !n.dismissed);

  const shoutCooldown =
    team.lastShoutMinute !== null
      ? Math.max(0, SHOUT_COOLDOWN_MINUTES - (session.minute - team.lastShoutMinute))
      : 0;
  const shoutsBlocked = isFinished || session.status === 'pre_match' || shoutCooldown > 0;

  const effectiveRolePlayerId =
    selectedRolePlayerId && team.onPitchIds.includes(selectedRolePlayerId)
      ? selectedRolePlayerId
      : (team.onPitchIds[1] ?? team.onPitchIds[0] ?? '');

  const handleConfirmSub = () => {
    if (!selectedOutId || !selectedInId) return;
    const res = onMakeSub(selectedOutId, selectedInId);
    if (!res.ok) setFeedback({ ok: false, text: res.reason ?? 'Substitution not allowed.' });
    else {
      setFeedback({ ok: true, text: 'Substitution made.' });
      setSelectedOutId('');
      setSelectedInId('');
    }
  };

  return (
    <Panel style={{ padding: 14, gap: 12 }}>
      <SegmentedTabs
        value={tab}
        onChange={(id) => {
          setTab(id);
          setFeedback(null);
        }}
        items={[
          { id: 'shout', label: 'Shout' },
          { id: 'subs', label: 'Subs' },
          { id: 'tactics', label: 'Tactics' },
          { id: 'assistant', label: 'Advice', badge: activeNotes.length },
        ]}
      />

      {feedback ? (
        <Text
          style={{
            fontSize: 13,
            fontWeight: '700',
            color: feedback.ok ? theme.good : theme.danger,
          }}
        >
          {feedback.text}
        </Text>
      ) : null}

      {tab === 'shout' && (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 12, color: theme.muted }}>
            {shoutCooldown > 0
              ? `Next shout available in ${shoutCooldown} min.`
              : 'One shout every few minutes. Pick what they need to hear.'}
          </Text>
          <View style={styles.shoutGrid}>
            {(Object.keys(SHOUT_DEFINITIONS) as TouchlineShout[]).map((key) => {
              const def = SHOUT_DEFINITIONS[key];
              const isActive = team.activeShout?.shout === key;
              return (
                <Pressable
                  key={key}
                  disabled={shoutsBlocked}
                  onPress={() => {
                    const res = onSendShout(key);
                    setFeedback(
                      res.ok
                        ? { ok: true, text: `They heard you: ${def.label.toLowerCase()}.` }
                        : { ok: false, text: res.reason ?? 'Cannot send shout now.' }
                    );
                  }}
                  style={[
                    styles.shoutCard,
                    {
                      backgroundColor: isActive ? theme.accent : theme.surface2,
                      opacity: shoutsBlocked ? 0.45 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '800',
                      color: isActive ? theme.accentContrast : theme.foreground,
                    }}
                  >
                    {def.label}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11,
                      marginTop: 2,
                      color: isActive ? theme.accentContrast : theme.muted,
                    }}
                    numberOfLines={2}
                  >
                    {def.description}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {tab === 'subs' && (
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 12, color: theme.muted }}>
            Subs used: {team.substitutionsUsed}/{team.maxSubstitutions} · Windows:{' '}
            {team.subWindowsUsed}/{team.maxSubWindows}
            {isFreeWindow ? ' (Free window now!)' : ''}
          </Text>

          <Text style={{ fontSize: 12, fontWeight: '800', color: theme.foreground }}>
            1. Tap who comes OFF
          </Text>
          <View style={{ gap: 4 }}>
            {team.onPitchIds.map((pid, idx) => {
              const p = playersById.get(pid);
              const sentOff = team.sentOffIds.includes(pid);
              const fit = Math.round(team.fitnessByPlayerId[pid] ?? 100);
              const rating = computePlayerMatchRating({
                actions: team.actionsByPlayerId[pid] ?? createEmptyPlayerActions(),
                goals: team.goalsByPlayerId[pid] ?? 0,
                assists: team.assistsByPlayerId[pid] ?? 0,
                yellowCards: team.yellowCardsByPlayerId[pid] ?? 0,
                redCards: sentOff ? 1 : 0,
                goalsFor,
                goalsAgainst,
                minutesPlayed: team.minutesByPlayerId[pid] ?? 1,
                isGk: idx === 0,
                isDef: getPositionGroup(slots[idx]) === 'DEF',
              });
              const selected = selectedOutId === pid;
              return (
                <Pressable
                  key={pid}
                  disabled={sentOff || isFinished}
                  onPress={() => setSelectedOutId(selected ? '' : pid)}
                  style={[
                    styles.subRow,
                    {
                      backgroundColor: selected ? theme.accent : theme.surface2,
                      opacity: sentOff ? 0.4 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 13,
                      fontWeight: '700',
                      color: selected ? theme.accentContrast : theme.foreground,
                    }}
                    numberOfLines={1}
                  >
                    {slots[idx]} · {playerName(p)}
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: selected
                        ? theme.accentContrast
                        : fit < 62
                          ? theme.danger
                          : fit < 75
                            ? theme.warning
                            : theme.muted,
                    }}
                  >
                    {fit}% · {rating.toFixed(1)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={{ fontSize: 12, fontWeight: '800', color: theme.foreground, marginTop: 4 }}>
            2. Tap who comes ON
          </Text>
          <View style={{ gap: 4 }}>
            {team.benchIds.map((pid) => {
              const p = playersById.get(pid);
              const fit = Math.round(team.fitnessByPlayerId[pid] ?? 100);
              const selected = selectedInId === pid;
              return (
                <Pressable
                  key={pid}
                  disabled={isFinished}
                  onPress={() => setSelectedInId(selected ? '' : pid)}
                  style={[
                    styles.subRow,
                    { backgroundColor: selected ? theme.accent : theme.surface2 },
                  ]}
                >
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 13,
                      fontWeight: '700',
                      color: selected ? theme.accentContrast : theme.foreground,
                    }}
                    numberOfLines={1}
                  >
                    {p?.positions.primary} · {playerName(p)}
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
                      color: selected ? theme.accentContrast : theme.muted,
                    }}
                  >
                    {fit}%
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Button
            kind="primary"
            disabled={!selectedOutId || !selectedInId || isFinished}
            label="Make substitution"
            onPress={handleConfirmSub}
            fullWidth
          />
        </View>
      )}

      {tab === 'tactics' && (
        <View style={{ gap: 14 }}>
          <PickerButton
            label="Formation"
            value={team.tactics.formation}
            options={FORMATION_IDS.map((fId) => ({
              id: fId as FormationId,
              label: FORMATIONS[fId].label,
            }))}
            onChange={(formation) => onApplyTactics({ formation })}
          />
          <TeamStyle tactics={team.tactics} onPatch={onApplyTactics} disabled={isFinished} />
          <More label="Individual player job">
            <PlayerJob
              players={team.onPitchIds.map((id, i) => ({
                id,
                label: `${slots[i]} · ${playerName(playersById.get(id))}`,
              }))}
              playerId={effectiveRolePlayerId}
              onPick={setSelectedRolePlayerId}
              tactics={team.tactics}
              onPatch={onApplyTactics}
              disabled={isFinished}
            />
          </More>
        </View>
      )}

      {tab === 'assistant' &&
        (activeNotes.length === 0 ? (
          <Text style={{ fontSize: 13, color: theme.muted }}>
            Your assistant will flag fatigue, tactical gaps, or match trends here.
          </Text>
        ) : (
          <View style={{ gap: 10 }}>
            {activeNotes.map((note) => (
              <View
                key={note.id}
                style={{ backgroundColor: theme.surface2, borderRadius: 10, padding: 12, gap: 8 }}
              >
                <Text style={{ fontSize: 14, fontWeight: '800', color: theme.foreground }}>
                  {note.headline}
                </Text>
                <Text style={{ fontSize: 13, color: theme.muted, lineHeight: 18 }}>
                  {note.detail}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {note.recommendedPatch ? (
                    <Button
                      kind="primary"
                      label="Apply advice"
                      onPress={() => {
                        onApplyTactics(note.recommendedPatch!);
                        onDismissNote(note.id);
                      }}
                      style={{ minHeight: 36, paddingVertical: 6 }}
                    />
                  ) : null}
                  <Button
                    label="Dismiss"
                    onPress={() => onDismissNote(note.id)}
                    style={{ minHeight: 36, paddingVertical: 6 }}
                  />
                </View>
              </View>
            ))}
          </View>
        ))}
    </Panel>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
function pressEffect(morale: number, board: number): string {
  const parts = [
    morale !== 0 ? `players ${signed(morale)}` : null,
    board !== 0 ? `board ${signed(board)}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'no effect';
}

export function FullTimeView({
  session,
  userSide,
  playersById,
}: {
  session: LiveMatchSession;
  userSide: MatchSide;
  playersById: ReadonlyMap<string, Player>;
}) {
  const theme = useAppTheme();
  const answerLivePress = useGameStore((s) => s.answerLivePress);
  const finishLiveMatch = useGameStore((s) => s.finishLiveMatch);
  const [side, setSide] = useState<MatchSide>(userSide);
  const [tab, setTab] = useState<'story' | 'press' | 'ratings' | 'numbers'>('story');

  const result = useMemo(() => finalizeLiveMatch(session), [session]);
  const winner = getResultWinnerSide(result);
  const outcome = winner === null ? 'draw' : winner === userSide ? 'win' : 'loss';
  const potm = result.potmPlayerId ? playersById.get(result.potmPlayerId) : undefined;
  const potmPerf = potm ? result.playerPerformances[potm.id] : undefined;
  const potmTeam = potmPerf?.clubId === session.home.clubId ? session.home : session.away;
  const goals = session.events.filter((e) => e.type === 'goal' || e.type === 'own_goal');
  const incidents = session.events.filter(
    (e) => e.type === 'var_review' || e.type === 'red_card' || e.type === 'injury'
  );
  const answered = session.pressQuestions.filter((q) => q.selectedTone).length;
  const ratings = Object.values(result.playerPerformances)
    .filter((p) => p.clubId === session[side].clubId)
    .sort((a, b) => b.rating - a.rating);

  const stats: ReadonlyArray<[string, string, string]> = [
    ['Possession', `${session.home.stats.possessionPct}%`, `${session.away.stats.possessionPct}%`],
    ['Shots', `${session.home.stats.shots}`, `${session.away.stats.shots}`],
    ['On target', `${session.home.stats.shotsOnTarget}`, `${session.away.stats.shotsOnTarget}`],
    ['xG', session.home.stats.xg.toFixed(1), session.away.stats.xg.toFixed(1)],
    ['Corners', `${session.home.stats.corners}`, `${session.away.stats.corners}`],
    ['Fouls', `${session.home.stats.fouls}`, `${session.away.stats.fouls}`],
    ['Yellow cards', `${session.home.stats.yellowCards}`, `${session.away.stats.yellowCards}`],
    ['Red cards', `${session.home.stats.redCards}`, `${session.away.stats.redCards}`],
  ];

  return (
    <View style={{ gap: 14 }}>
      <Panel style={{ padding: 18, gap: 14 }}>
        <Text
          style={{
            textAlign: 'center',
            fontSize: 18,
            fontWeight: '800',
            color:
              outcome === 'win'
                ? theme.good
                : outcome === 'loss'
                  ? theme.danger
                  : theme.foreground,
          }}
        >
          {outcome === 'win'
            ? result.shootout
              ? 'You win on penalties'
              : 'You win'
            : outcome === 'loss'
              ? result.shootout
                ? 'Beaten on penalties'
                : 'Beaten'
              : 'It ends level'}
        </Text>

        <MatchTeamsRow
          session={session}
          center={
            <View style={{ alignItems: 'center' }}>
              <Text style={[styles.bigScore, { color: theme.foreground }]}>
                {session.homeGoals}–{session.awayGoals}
              </Text>
              <Text style={{ fontSize: 11, color: theme.muted, marginTop: 2 }}>
                {result.shootout
                  ? `${result.shootout.homeScore}–${result.shootout.awayScore} pens`
                  : result.extraTime
                    ? 'AET'
                    : 'Full time'}
              </Text>
            </View>
          }
        />

        {goals.length > 0 ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(['home', 'away'] as const).map((s) => (
              <View key={s} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                {goals
                  .filter((g) => g.side === s)
                  .map((g) => (
                    <Text key={g.id} style={{ fontSize: 11, color: theme.muted, textAlign: 'center' }}>
                      {playerName(playersById.get(g.playerId ?? ''))} {g.minute}
                      {g.addedMinute ? `+${g.addedMinute}` : ''}&apos;
                      {g.type === 'own_goal' ? ' (OG)' : ''}
                    </Text>
                  ))}
              </View>
            ))}
          </View>
        ) : null}

        <Button
          kind="primary"
          label="Done"
          onPress={() => void finishLiveMatch()}
          fullWidth
          style={{ minHeight: 52 }}
        />
      </Panel>

      {result.shootout ? <ShootoutBoard session={session} shootout={result.shootout} /> : null}

      <Panel style={{ padding: 14, gap: 14 }}>
        <SegmentedTabs
          scrollable
          value={tab}
          onChange={setTab}
          items={[
            { id: 'story', label: 'Report' },
            ...(session.pressQuestions.length > 0
              ? [
                  {
                    id: 'press' as const,
                    label: 'Press',
                    badge: session.pressQuestions.length - answered,
                  },
                ]
              : []),
            { id: 'ratings', label: 'Ratings' },
            { id: 'numbers', label: 'Stats' },
          ]}
        />

        {tab === 'story' && (
          <View style={{ gap: 12 }}>
            {potm && potmPerf ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <PlayerAvatar
                  playerId={potm.id}
                  primary={potmTeam.colors?.primary}
                  secondary={potmTeam.colors?.secondary}
                  size={54}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, color: theme.muted }}>Player of the match</Text>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: theme.foreground }}>
                    {playerName(potm)}
                  </Text>
                  <Text style={{ fontSize: 13, color: theme.muted }}>
                    {potmTeam.clubName} · rated {potmPerf.rating.toFixed(1)}
                  </Text>
                </View>
              </View>
            ) : null}
            {incidents.map((e) => (
              <Text key={e.id} style={{ fontSize: 13, lineHeight: 19, color: theme.muted }}>
                <Text style={{ fontWeight: '800', color: theme.foreground }}>{e.minute}&apos; </Text>
                {e.text}
              </Text>
            ))}
          </View>
        )}

        {tab === 'press' && (
          <View style={{ gap: 16 }}>
            <Text style={{ fontSize: 13, color: theme.muted }}>
              {answered > 0
                ? `Effect so far: ${pressEffect(session.pressMoraleDelta, session.pressBoardDelta)}.`
                : 'Optional. Your players and the board both read what you say.'}
            </Text>
            {session.pressQuestions.map((q) => (
              <View key={q.id} style={{ gap: 8 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                  {q.question}
                </Text>
                {q.options.map((opt) => {
                  const picked = q.selectedTone === opt.tone;
                  return (
                    <Pressable
                      key={opt.tone}
                      onPress={() => answerLivePress(q.id, opt.tone)}
                      style={[
                        styles.pressBtn,
                        { backgroundColor: picked ? theme.accent : theme.surface2 },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: picked ? '700' : '500',
                          color: picked ? theme.accentContrast : theme.foreground,
                        }}
                      >
                        {opt.label}
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          marginTop: 2,
                          color: picked ? theme.accentContrast : theme.muted,
                        }}
                      >
                        {pressEffect(opt.moraleDelta, opt.boardDelta)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        )}

        {tab === 'ratings' && (
          <View style={{ gap: 10 }}>
            <Choice
              value={side}
              onChange={setSide}
              options={[
                { id: 'home', label: session.home.shortName ?? session.home.clubName },
                { id: 'away', label: session.away.shortName ?? session.away.clubName },
              ]}
            />
            {ratings.map((perf) => {
              const p = playersById.get(perf.playerId);
              const notes = [
                `${perf.minutesPlayed}m`,
                perf.goals > 0 ? `${perf.goals}G` : null,
                perf.assists > 0 ? `${perf.assists}A` : null,
                perf.redCards > 0 ? 'RC' : perf.yellowCards > 0 ? 'YC' : null,
                perf.injuryDays ? `Inj (${describeLayoff(perf.injuryDays)})` : null,
              ].filter(Boolean);
              return (
                <View
                  key={perf.playerId}
                  style={[styles.ratingRow, { borderTopColor: theme.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                      {playerName(p)}{' '}
                      <Text style={{ fontSize: 12, fontWeight: '400', color: theme.muted }}>
                        {p?.positions.primary}
                      </Text>
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.muted }}>{notes.join(' · ')}</Text>
                  </View>
                  <Text
                    style={{
                      fontSize: 15,
                      fontWeight: '800',
                      color:
                        perf.rating >= 7.4
                          ? theme.good
                          : perf.rating < 6
                            ? theme.danger
                            : theme.foreground,
                    }}
                  >
                    {perf.rating.toFixed(1)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {tab === 'numbers' && (
          <View style={{ gap: 14 }}>
            <MomentumGraph
              history={session.momentumHistory}
              events={session.events}
              homeColor={session.home.colors?.primary ?? '#10B981'}
              awayColor={session.away.colors?.primary ?? '#38BDF8'}
              homeShort={session.home.shortName ?? session.home.clubName.slice(0, 3)}
              awayShort={session.away.shortName ?? session.away.clubName.slice(0, 3)}
            />
            {stats.map(([label, h, a]) => (
              <View key={label} style={[styles.statRow, { borderTopColor: theme.border }]}>
                <Text style={[styles.statNum, { color: theme.foreground }]}>{h}</Text>
                <Text style={{ flex: 1, textAlign: 'center', fontSize: 13, color: theme.muted }}>
                  {label}
                </Text>
                <Text style={[styles.statNum, { color: theme.foreground }]}>{a}</Text>
              </View>
            ))}
          </View>
        )}
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  teamsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  teamCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  teamName: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
  },
  centerCol: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 72,
  },
  bigScore: {
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -1,
  },
  penDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shoutGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  shoutCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 10,
    padding: 11,
    minHeight: 66,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
  },
  pressBtn: {
    borderRadius: 10,
    padding: 12,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  statNum: {
    width: 56,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
  },
});
