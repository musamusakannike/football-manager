import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  getAgeOnDate,
  playerName,
  selectDressingRoomLeaders,
  type TrainingFocus,
  type TrainingIntensity,
} from '@/engine';
import { POSITION_NAMES } from '@shared-ui/readings';
import { Button, HairlineMeter, Panel, PickerButton, SectionBar } from '@/components/Primitives';
import { PlayerAvatar } from '@/components/ProceduralAssets';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

const FOCUS_OPTIONS: ReadonlyArray<{ id: TrainingFocus; label: string; desc: string }> = [
  { id: 'balanced', label: 'Balanced', desc: 'A little of everything' },
  { id: 'attacking', label: 'Attacking', desc: 'Finishing, shooting, dribbling, vision' },
  { id: 'defending', label: 'Defending', desc: 'Tackling, marking, heading, positioning' },
  { id: 'fitness', label: 'Fitness', desc: 'Pace, acceleration, stamina, strength' },
  { id: 'tactical', label: 'Tactical', desc: 'Vision, decisions, composure, passing' },
];

const INTENSITY_OPTIONS: ReadonlyArray<{ id: TrainingIntensity; label: string; desc: string }> = [
  { id: 'light', label: 'Light', desc: 'Legs stay fresh. Slower progress.' },
  { id: 'medium', label: 'Medium', desc: 'A little tiring, solid progress.' },
  { id: 'high', label: 'High', desc: 'Fastest progress. Tired legs and more injuries.' },
];

function RadioGroup<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ id: T; label: string; desc: string }>;
  value: T;
  onChange: (id: T) => void;
}) {
  const theme = useAppTheme();
  return (
    <View style={{ paddingBottom: 6 }}>
      {options.map((opt) => {
        const selected = opt.id === value;
        return (
          <Pressable
            key={opt.id}
            onPress={() => onChange(opt.id)}
            style={[styles.radioRow, { borderTopColor: theme.border }]}
          >
            <Ionicons
              name={selected ? 'radio-button-on' : 'radio-button-off'}
              size={22}
              color={selected ? theme.foreground : theme.muted}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                {opt.label}
              </Text>
              <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>{opt.desc}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TrainingView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const setTrainingPlanAction = useGameStore((s) => s.setTrainingPlanAction);
  const setMentoringPairAction = useGameStore((s) => s.setMentoringPairAction);
  const removeMentoringPairAction = useGameStore((s) => s.removeMentoringPairAction);

  const [mentorId, setMentorId] = useState('');
  const [menteeId, setMenteeId] = useState('');

  if (!career) return null;
  const ops = career.clubOps;
  const coach = ops.staff.find((s) => s.role === 'coach');

  const squad = career.database.players.filter((p) => p.clubId === career.userClubId);
  const playersById = new Map(squad.map((p) => [p.id, p]));
  const mentors = squad.filter((p) => getAgeOnDate(p.dateOfBirth, career.currentDate) >= 27);
  const mentees = squad.filter((p) => getAgeOnDate(p.dateOfBirth, career.currentDate) <= 22);
  const leaderIds = selectDressingRoomLeaders(squad);
  const leaders = leaderIds.map((id) => playersById.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const cohesion = career.dressingRoom?.cohesion ?? 72;
  const pairs = career.dressingRoom?.mentoringPairs ?? [];

  return (
    <View style={{ gap: 14 }}>
      <Panel>
        <SectionBar title="What to work on" />
        <RadioGroup
          options={FOCUS_OPTIONS}
          value={ops.trainingFocus}
          onChange={(focus) => setTrainingPlanAction(focus, ops.trainingIntensity)}
        />
      </Panel>

      <Panel>
        <SectionBar title="How hard" />
        <RadioGroup
          options={INTENSITY_OPTIONS}
          value={ops.trainingIntensity}
          onChange={(intensity) => setTrainingPlanAction(ops.trainingFocus, intensity)}
        />
      </Panel>

      <Panel style={{ padding: 14, gap: 12 }}>
        <Text style={{ fontSize: 15, fontWeight: '800', color: theme.foreground }}>
          Dressing Room &amp; Mentoring
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={{ fontSize: 12, color: theme.muted }}>Cohesion</Text>
          <HairlineMeter value={cohesion} tone="auto" />
          <Text style={{ fontSize: 12, fontWeight: '800', color: theme.foreground }}>{cohesion}%</Text>
        </View>
        {leaders.length > 0 ? (
          <Text style={{ fontSize: 12, color: theme.muted }}>
            Leaders:{' '}
            <Text style={{ fontWeight: '700', color: theme.foreground }}>
              {leaders.map((l) => playerName(l)).join(', ')}
            </Text>
          </Text>
        ) : null}

        {pairs.map((pair) => {
          const m = playersById.get(pair.mentorId);
          const y = playersById.get(pair.menteeId);
          return (
            <View
              key={pair.menteeId}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: 10,
                borderRadius: 8,
                backgroundColor: theme.surface2,
                gap: 8,
              }}
            >
              <Text style={{ fontSize: 12, color: theme.foreground, flex: 1 }}>
                <Text style={{ fontWeight: '800' }}>{m ? playerName(m) : 'Veteran'}</Text> →{' '}
                <Text style={{ fontWeight: '800' }}>{y ? playerName(y) : 'Youth'}</Text>
              </Text>
              <Button
                label="Remove"
                onPress={() => removeMentoringPairAction(pair.menteeId)}
                style={{ minHeight: 34, paddingHorizontal: 10 }}
              />
            </View>
          );
        })}

        {mentors.length > 0 && mentees.length > 0 ? (
          <View style={{ gap: 8 }}>
            <PickerButton
              label="Mentor (27+)"
              value={mentorId}
              options={[
                { id: '', label: 'Select veteran…' },
                ...mentors.map((p) => ({
                  id: p.id,
                  label: `${playerName(p)} (${p.positions.primary}, ${getAgeOnDate(p.dateOfBirth, career.currentDate)})`,
                })),
              ]}
              onChange={setMentorId}
            />
            <PickerButton
              label="Youth (U22)"
              value={menteeId}
              options={[
                { id: '', label: 'Select youth…' },
                ...mentees.map((p) => ({
                  id: p.id,
                  label: `${playerName(p)} (${p.positions.primary}, ${getAgeOnDate(p.dateOfBirth, career.currentDate)})`,
                })),
              ]}
              onChange={setMenteeId}
            />
            <Button
              kind="primary"
              label="Pair Mentor & Youth"
              disabled={!mentorId || !menteeId}
              onPress={() => {
                const res = setMentoringPairAction(mentorId, menteeId);
                if (res.ok) {
                  setMentorId('');
                  setMenteeId('');
                }
              }}
              fullWidth
            />
          </View>
        ) : (
          <Text style={{ fontSize: 12, color: theme.muted }}>
            Requires at least one veteran (27+) and one youth (U22) in your squad.
          </Text>
        )}
      </Panel>

      <Text style={{ fontSize: 13, lineHeight: 19, color: theme.muted, paddingHorizontal: 4 }}>
        Training runs every Monday.{' '}
        {coach
          ? `${coach.name}, rated ${coach.rating}, leads it`
          : 'You have no coach, so progress is slow'}{' '}
        at a level {ops.facilities.training} training ground.
      </Text>
    </View>
  );
}

export function YouthView() {
  const theme = useAppTheme();
  const career = useGameStore((s) => s.career);
  const promoteYouthAction = useGameStore((s) => s.promoteYouthAction);
  if (!career) return null;

  const ops = career.clubOps;
  const club = career.database.clubs.find((c) => c.id === career.userClubId);
  const youthCoach = ops.staff.find((s) => s.role === 'youth_coach');

  const askPromote = (prospectId: string, name: string) => {
    Alert.alert(
      `Promote ${name}?`,
      'They sign a three-year contract at €2,000 a week and join your first-team squad today.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Promote', onPress: () => promoteYouthAction(prospectId) },
      ]
    );
  };

  return (
    <View style={{ gap: 14 }}>
      <Panel>
        {ops.youthProspects.length === 0 ? (
          <Text style={{ padding: 18, fontSize: 14, color: theme.muted }}>
            You have promoted everyone. A new group arrives next summer.
          </Text>
        ) : (
          ops.youthProspects.map((p, idx) => (
            <View
              key={p.id}
              style={[
                styles.youthRow,
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              ]}
            >
              <PlayerAvatar
                playerId={p.id}
                primary={club?.colors.primary}
                secondary={club?.colors.secondary}
                size={42}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>
                  {p.firstName} {p.lastName}
                </Text>
                <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                  {POSITION_NAMES[p.position]}, {getAgeOnDate(p.dateOfBirth, career.currentDate)}
                </Text>
                <Text style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>
                  Ability{' '}
                  <Text style={{ fontWeight: '700', color: theme.foreground }}>{p.estimatedOvr}</Text>{' '}
                  → potential{' '}
                  <Text style={{ fontWeight: '700', color: theme.good }}>{p.potential}</Text>
                </Text>
              </View>
              <Button
                label="Promote"
                onPress={() => askPromote(p.id, `${p.firstName} ${p.lastName}`)}
              />
            </View>
          ))
        )}
      </Panel>

      <Text style={{ fontSize: 13, lineHeight: 19, color: theme.muted, paddingHorizontal: 4 }}>
        New players arrive each summer. A better academy
        {youthCoach ? '' : ' and a youth coach'} brings better ones. Yours is level{' '}
        {ops.facilities.academy} of 5.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  radioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  youthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
