"use client";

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
  type PlayerRole,
  type Position,
  type TacticalChangePatch,
} from "@/engine";
import type { normalizeTactics, PlayerInstruction } from "@/engine";
import { TermHint } from "./TermHint";
import { Choice, More } from "./ui/BroadcastPrimitives";

type Tactics = ReturnType<typeof normalizeTactics>;

/** The words on the buttons. The engine's own names are for the engine. */
const WORDS: Record<string, string> = {
  very_defensive: "Defend deep",
  defensive: "Careful",
  attacking: "Attack",
  very_attacking: "All out",
  low: "Sit off",
  gegenpress: "Non-stop",
  standard: "Normal",
  balanced: "Balanced",
};
const word = (id: string) => WORDS[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
const options = <T extends string>(ids: readonly T[]) => ids.map((id) => ({ id, label: word(id) }));

function Setting<T extends string>({
  term,
  label,
  ids,
  value,
  info,
  onChange,
  disabled,
}: {
  term: string;
  label: string;
  ids: readonly T[];
  value: T;
  info: { upside: string; downside: string };
  onChange: (id: T) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold">
        <TermHint termKey={term} label={label} />
      </p>
      <Choice label={label} options={options(ids)} value={value} onChange={onChange} disabled={disabled} />
      <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
        {info.upside}. {info.downside}.
      </p>
    </div>
  );
}

/** The two settings that matter most, with the finer ones folded away. Used before and during matches. */
export function TeamStyle({
  tactics,
  onPatch,
  disabled,
}: {
  tactics: Tactics;
  onPatch: (patch: TacticalChangePatch) => void;
  disabled?: boolean;
}) {
  const T = TACTICAL_TRADE_OFFS;
  return (
    <div className="space-y-5">
      <Setting term="Mentality" label="How much risk" ids={MENTALITIES} value={tactics.mentality} info={T.mentality[tactics.mentality]} onChange={(mentality) => onPatch({ mentality })} disabled={disabled} />
      <Setting term="Pressing" label="How hard to chase the ball" ids={PRESSING_LEVELS} value={tactics.pressing} info={T.pressing[tactics.pressing]} onChange={(pressing) => onPatch({ pressing })} disabled={disabled} />
      <More label="Finer details" note="Tempo, width, back line, passing" className="border-t border-[var(--border)] pt-1">
        <div className="space-y-5 pb-1 pt-2">
          <Setting term="Tempo" label="Tempo" ids={TEMPO_LEVELS} value={tactics.tempo} info={T.tempo[tactics.tempo]} onChange={(tempo) => onPatch({ tempo })} disabled={disabled} />
          <Setting term="Width" label="Width" ids={WIDTH_LEVELS} value={tactics.width} info={T.width[tactics.width]} onChange={(width) => onPatch({ width })} disabled={disabled} />
          <Setting term="DefensiveLine" label="Back line" ids={DEFENSIVE_LINES} value={tactics.defensiveLine} info={T.defensiveLine[tactics.defensiveLine]} onChange={(defensiveLine) => onPatch({ defensiveLine })} disabled={disabled} />
          <Setting term="PassingStyle" label="Passing" ids={PASSING_STYLES} value={tactics.passingStyle} info={T.passingStyle[tactics.passingStyle]} onChange={(passingStyle) => onPatch({ passingStyle })} disabled={disabled} />
        </div>
      </More>
    </div>
  );
}

/** Give one player a tactical role and instruction of their own. */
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
  const jobs = TACTICAL_TRADE_OFFS.playerInstructions;
  const current: PlayerInstruction = tactics.playerInstructions[playerId] ?? "balanced";
  const currentRole: PlayerRole = tactics.playerRoles?.[playerId] ?? "default";
  const pickedSlot = players.find((p) => p.id === playerId)?.slot;
  const roleOptions = pickedSlot ? getRolesForPosition(pickedSlot) : Object.values(PLAYER_ROLES);
  const field = "mt-1.5 min-h-[46px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 text-sm font-semibold";
  return (
    <div className="space-y-4">
      <label className="block text-sm font-semibold">
        Player
        <select value={playerId} onChange={(e) => onPick(e.target.value)} className={field}>
          {players.map((p) => {
            const roleTag = (tactics.playerRoles?.[p.id] ?? "default") !== "default"
              ? PLAYER_ROLES[tactics.playerRoles![p.id]!].short
              : null;
            const jobTag = (tactics.playerInstructions[p.id] ?? "balanced") !== "balanced"
              ? jobs[tactics.playerInstructions[p.id]!].label
              : null;
            const extra = [roleTag, jobTag].filter(Boolean).join(", ");
            return (
              <option key={p.id} value={p.id}>
                {p.label}
                {extra ? ` (${extra})` : ""}
              </option>
            );
          })}
        </select>
      </label>

      <label className="block text-sm font-semibold">
        Tactical Role
        <select
          value={currentRole}
          disabled={disabled}
          onChange={(e) => onPatch({ playerRole: { playerId, role: e.target.value as PlayerRole } })}
          className={field}
        >
          {roleOptions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs leading-relaxed text-[var(--muted)]">
        {PLAYER_ROLES[currentRole].description}
      </p>

      <label className="block text-sm font-semibold">
        Instruction
        <select
          value={current}
          disabled={disabled}
          onChange={(e) => onPatch({ playerInstruction: { playerId, instruction: e.target.value as PlayerInstruction } })}
          className={field}
        >
          {PLAYER_INSTRUCTIONS.map((id) => (
            <option key={id} value={id}>
              {id === "balanced" ? "Play as normal" : jobs[id].label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs leading-relaxed text-[var(--muted)]">
        {jobs[current].upside}. {jobs[current].downside}.
      </p>
    </div>
  );
}
