import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  DEFENSIVE_LINES,
  MENTALITIES,
  PASSING_STYLES,
  PLAYER_INSTRUCTIONS,
  PLAYER_ROLES,
  PRESSING_LEVELS,
  TACTICAL_TRADE_OFFS,
  TEMPO_LEVELS,
  WIDTH_LEVELS,
  getRolesForPosition,
  type normalizeTactics,
  type PlayerInstruction,
  type PlayerRole,
  type Position,
  type TacticalChangePatch,
} from '@/engine';
import { Choice, More, PickerButton } from '@/components/Primitives';
import { useAppTheme } from '@/theme/tokens';

type Tactics = ReturnType<typeof normalizeTactics>;

const WORDS: Record<string, string> = {
  very_defensive: 'Defend deep',
  defensive: 'Careful',
  attacking: 'Attack',
  very_attacking: 'All out',
  low: 'Sit off',
  gegenpress: 'Non-stop',
  standard: 'Normal',
  balanced: 'Balanced',
};

const word = (id: string) => WORDS[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
const opts = <T extends string>(ids: readonly T[]) => ids.map((id) => ({ id, label: word(id) }));

function Setting<T extends string>({
  label,
  ids,
  value,
  info,
  onChange,
  disabled,
}: {
  label: string;
  ids: readonly T[];
  value: T;
  info: { upside: string; downside: string };
  onChange: (id: T) => void;
  disabled?: boolean;
}) {
  const theme = useAppTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 14, fontWeight: '700', color: theme.foreground }}>{label}</Text>
      <Choice options={opts(ids)} value={value} onChange={onChange} disabled={disabled} />
      <Text style={{ fontSize: 12, lineHeight: 17, color: theme.muted }}>
        {info.upside}. {info.downside}.
      </Text>
    </View>
  );
}

export function TeamStyle({
  tactics,
  onPatch,
  disabled,
}: {
  tactics: Tactics;
  onPatch: (patch: TacticalChangePatch) => void;
  disabled?: boolean;
}) {
  const theme = useAppTheme();
  const T = TACTICAL_TRADE_OFFS;

  return (
    <View style={{ gap: 18 }}>
      <Setting
        label="How much risk"
        ids={MENTALITIES}
        value={tactics.mentality}
        info={T.mentality[tactics.mentality]}
        onChange={(mentality) => onPatch({ mentality })}
        disabled={disabled}
      />
      <Setting
        label="How hard to chase the ball"
        ids={PRESSING_LEVELS}
        value={tactics.pressing}
        info={T.pressing[tactics.pressing]}
        onChange={(pressing) => onPatch({ pressing })}
        disabled={disabled}
      />
      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border, paddingTop: 6 }}>
        <More label="Finer details" note="Tempo, width, back line, passing">
          <View style={{ gap: 18, paddingTop: 6 }}>
            <Setting
              label="Tempo"
              ids={TEMPO_LEVELS}
              value={tactics.tempo}
              info={T.tempo[tactics.tempo]}
              onChange={(tempo) => onPatch({ tempo })}
              disabled={disabled}
            />
            <Setting
              label="Width"
              ids={WIDTH_LEVELS}
              value={tactics.width}
              info={T.width[tactics.width]}
              onChange={(width) => onPatch({ width })}
              disabled={disabled}
            />
            <Setting
              label="Back line"
              ids={DEFENSIVE_LINES}
              value={tactics.defensiveLine}
              info={T.defensiveLine[tactics.defensiveLine]}
              onChange={(defensiveLine) => onPatch({ defensiveLine })}
              disabled={disabled}
            />
            <Setting
              label="Passing"
              ids={PASSING_STYLES}
              value={tactics.passingStyle}
              info={T.passingStyle[tactics.passingStyle]}
              onChange={(passingStyle) => onPatch({ passingStyle })}
              disabled={disabled}
            />
          </View>
        </More>
      </View>
    </View>
  );
}

export function PlayerJob({
  players,
  playerId,
  onPick,
  tactics,
  onPatch,
  disabled,
}: {
  players: ReadonlyArray<{ id: string; label: string; slot?: Position }>;
  playerId: string;
  onPick: (id: string) => void;
  tactics: Tactics;
  onPatch: (patch: TacticalChangePatch) => void;
  disabled?: boolean;
}) {
  const theme = useAppTheme();
  const jobs = TACTICAL_TRADE_OFFS.playerInstructions;
  const current: PlayerInstruction = tactics.playerInstructions[playerId] ?? 'balanced';
  const currentRole: PlayerRole = tactics.playerRoles?.[playerId] ?? 'default';
  const pickedSlot = players.find((p) => p.id === playerId)?.slot;
  const roleOptions = pickedSlot ? getRolesForPosition(pickedSlot) : Object.values(PLAYER_ROLES);

  return (
    <View style={{ gap: 12 }}>
      <PickerButton
        label="Player"
        value={playerId}
        options={players.map((p) => {
          const role = tactics.playerRoles?.[p.id] ?? 'default';
          const job = tactics.playerInstructions[p.id] ?? 'balanced';
          const extra = [
            role !== 'default' ? PLAYER_ROLES[role].short : null,
            job !== 'balanced' ? jobs[job].label : null,
          ]
            .filter(Boolean)
            .join(', ');
          return {
            id: p.id,
            label: extra ? `${p.label} (${extra})` : p.label,
          };
        })}
        onChange={onPick}
      />

      {!disabled ? (
        <>
          <PickerButton
            label="Tactical Role"
            value={currentRole}
            options={roleOptions.map((r) => ({
              id: r.id,
              label: r.label,
              subtitle: r.description,
            }))}
            onChange={(role) => onPatch({ playerRole: { playerId, role } })}
          />
          <Text style={{ fontSize: 12, lineHeight: 17, color: theme.muted }}>
            {PLAYER_ROLES[currentRole].description}
          </Text>

          <PickerButton
            label="Instruction"
            value={current}
            options={PLAYER_INSTRUCTIONS.map((id) => ({
              id,
              label: id === 'balanced' ? 'Play as normal' : jobs[id].label,
              subtitle: `${jobs[id].upside}.`,
            }))}
            onChange={(instruction) =>
              onPatch({ playerInstruction: { playerId, instruction } })
            }
          />
        </>
      ) : null}

      <Text style={{ fontSize: 12, lineHeight: 18, color: theme.muted }}>
        {jobs[current].upside}. {jobs[current].downside}.
      </Text>
    </View>
  );
}
