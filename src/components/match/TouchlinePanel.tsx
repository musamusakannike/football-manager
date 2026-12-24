"use client";

import { useState } from "react";
import {
  DEFENSIVE_LINES,
  FORMATION_IDS,
  FORMATIONS,
  MENTALITIES,
  PASSING_STYLES,
  PLAYER_INSTRUCTIONS,
  PRESSING_LEVELS,
  SHOUT_COOLDOWN_MINUTES,
  SHOUT_DEFINITIONS,
  TACTICAL_TRADE_OFFS,
  TEMPO_LEVELS,
  WIDTH_LEVELS,
  computePlayerMatchRating,
  createEmptyPlayerActions,
  getPositionGroup,
  type LiveMatchSession,
  type MatchSide,
  type Player,
  type PlayerInstruction,
  type TacticalChangePatch,
  type TouchlineShout,
} from "@/engine";

type PanelTab = "tactics" | "subs" | "roles" | "assistant";

interface TouchlinePanelProps {
  session: LiveMatchSession;
  userSide: MatchSide;
  playersById: ReadonlyMap<string, Player>;
  onApplyTactics: (patch: TacticalChangePatch) => void;
  onMakeSub: (outId: string, inId: string) => { ok: boolean; reason?: string };
  onSendShout: (shout: TouchlineShout) => { ok: boolean; reason?: string };
  onDismissNote: (noteId: string) => void;
}

export function TouchlinePanel({
  session,
  userSide,
  playersById,
  onApplyTactics,
  onMakeSub,
  onSendShout,
  onDismissNote,
}: TouchlinePanelProps) {
  const [tab, setTab] = useState<PanelTab>("tactics");
  const [selectedOutId, setSelectedOutId] = useState<string>("");
  const [selectedInId, setSelectedInId] = useState<string>("");
  const [selectedRolePlayerId, setSelectedRolePlayerId] = useState<string>("");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const team = session[userSide];
  const isFinished = session.status === "finished";
  const isFreeWindow = session.status === "halftime" || session.status === "pre_match";
  const goalsFor = userSide === "home" ? session.homeGoals : session.awayGoals;
  const goalsAgainst = userSide === "home" ? session.awayGoals : session.homeGoals;
  const slots = FORMATIONS[team.tactics.formation].slots;

  const activeNotes = session.assistantNotes.filter((n) => !n.dismissed);
  const rampRemaining = team.activeTransition
    ? Math.max(0, team.activeTransition.rampMinutes - (session.minute - team.activeTransition.startMinute))
    : 0;

  const shoutCooldown =
    team.lastShoutMinute !== null
      ? Math.max(0, SHOUT_COOLDOWN_MINUTES - (session.minute - team.lastShoutMinute))
      : 0;

  const injuredOnPitchCount = team.onPitchIds.filter((id) => team.injuredIds.includes(id)).length;

  const handleConfirmSub = () => {
    if (!selectedOutId || !selectedInId) return;
    const res = onMakeSub(selectedOutId, selectedInId);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.reason ?? "Substitution not allowed." });
    } else {
      setFeedback({ ok: true, text: "Substitution confirmed." });
      setSelectedOutId("");
      setSelectedInId("");
    }
  };

  const handleShout = (shout: TouchlineShout) => {
    const res = onSendShout(shout);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.reason ?? "Cannot send shout now." });
    } else {
      setFeedback({ ok: true, text: `Shout sent: ${SHOUT_DEFINITIONS[shout].label}` });
    }
  };

  const effectiveRolePlayerId =
    selectedRolePlayerId && team.onPitchIds.includes(selectedRolePlayerId)
      ? selectedRolePlayerId
      : team.onPitchIds[1] ?? team.onPitchIds[0] ?? "";

  return (
    <section className="flex min-w-0 flex-col border border-[var(--border)] bg-[var(--surface)]">
      {/* Panel Header Tabs */}
      <div className="grid min-w-0 grid-cols-4 border-b border-[var(--border)] bg-[var(--surface-2)]">
        {(
          [
            { id: "tactics", label: "Tactics" },
            {
              id: "subs",
              label: `Subs ${team.substitutionsUsed}/${team.maxSubstitutions}`,
              alert: injuredOnPitchCount > 0,
            },
            { id: "roles", label: "Shouts" },
            {
              id: "assistant",
              label: `Asst${activeNotes.length > 0 ? ` (${activeNotes.length})` : ""}`,
              alert: activeNotes.some((n) => n.kind === "advice"),
            },
          ] as ReadonlyArray<{ id: PanelTab; label: string; alert?: boolean }>
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setFeedback(null);
              }}
              className={`relative min-h-[44px] min-w-0 truncate border-b-2 px-1.5 py-2.5 text-[11px] font-bold uppercase tracking-wider transition ${
                active
                  ? "border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)]"
                  : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              {item.label}
              {item.alert && !active && (
                <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-rose-500 align-middle" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tactical Adaptation / Feedback Strip */}
      {(rampRemaining > 0 || feedback) && (
        <div className="border-b border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-[11px]">
          {rampRemaining > 0 && team.activeTransition && (
            <p className="font-mono text-[var(--accent)]">
              ADAPTING ({team.activeTransition.rampMinutes - rampRemaining}/{team.activeTransition.rampMinutes}m):{" "}
              <span className="font-sans text-[var(--foreground)]">{team.activeTransition.summary}</span>
            </p>
          )}
          {feedback && (
            <p className={feedback.ok ? "text-[var(--accent)]" : "text-rose-400"}>{feedback.text}</p>
          )}
        </div>
      )}

      {/* TAB 1: TACTICS */}
      {tab === "tactics" && (
        <div className="space-y-3.5 p-3.5 text-xs">
          {/* Formation & Mentality */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Formation
              </label>
              <select
                aria-label="Live formation"
                disabled={isFinished}
                value={team.tactics.formation}
                onChange={(e) => onApplyTactics({ formation: e.target.value as typeof team.tactics.formation })}
                className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 font-mono text-xs font-bold text-[var(--foreground)] disabled:opacity-50"
              >
                {FORMATION_IDS.map((f) => (
                  <option key={f} value={f}>
                    {FORMATIONS[f].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Passing Style
              </label>
              <div className="mt-1 grid grid-cols-3 border border-[var(--border)]">
                {PASSING_STYLES.map((ps) => {
                  const active = team.tactics.passingStyle === ps;
                  return (
                    <button
                      key={ps}
                      type="button"
                      disabled={isFinished}
                      onClick={() => onApplyTactics({ passingStyle: ps })}
                      className={`min-h-[44px] px-1 text-[11px] font-bold capitalize transition ${
                        active
                          ? "bg-[var(--accent)] text-[#081012]"
                          : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {ps}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mentality */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Mentality
              </span>
              <span className="font-mono text-[10px] text-[var(--accent)]">
                {TACTICAL_TRADE_OFFS.mentality[team.tactics.mentality].label}
              </span>
            </div>
            <div className="mt-1 grid grid-cols-5 border border-[var(--border)]">
              {MENTALITIES.map((m, idx) => {
                const active = team.tactics.mentality === m;
                const shortLabels = ["V.Def", "Def", "Bal", "Atk", "V.Atk"];
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={isFinished}
                    onClick={() => onApplyTactics({ mentality: m })}
                    className={`min-h-[44px] px-1 text-[11px] font-bold transition ${
                      active
                        ? "bg-[var(--accent)] text-[#081012]"
                        : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {shortLabels[idx]}
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-[var(--muted)]">
              <span className="text-[var(--accent)]">+</span>{" "}
              {TACTICAL_TRADE_OFFS.mentality[team.tactics.mentality].upside}.{" "}
              <span className="text-amber-400">−</span>{" "}
              {TACTICAL_TRADE_OFFS.mentality[team.tactics.mentality].downside}.
            </p>
          </div>

          {/* Pressing */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Pressing Intensity
              </span>
              <span className="font-mono text-[10px] text-[var(--accent)]">
                {TACTICAL_TRADE_OFFS.pressing[team.tactics.pressing].label}
              </span>
            </div>
            <div className="mt-1 grid grid-cols-4 border border-[var(--border)]">
              {PRESSING_LEVELS.map((p) => {
                const active = team.tactics.pressing === p;
                return (
                  <button
                    key={p}
                    type="button"
                    disabled={isFinished}
                    onClick={() => onApplyTactics({ pressing: p })}
                    className={`min-h-[44px] px-1 text-[11px] font-bold capitalize transition ${
                      active
                        ? "bg-[var(--accent)] text-[#081012]"
                        : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {p === "gegenpress" ? "Gegen" : p}
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-[var(--muted)]">
              <span className="text-[var(--accent)]">+</span>{" "}
              {TACTICAL_TRADE_OFFS.pressing[team.tactics.pressing].upside}.{" "}
              <span className="text-amber-400">−</span>{" "}
              {TACTICAL_TRADE_OFFS.pressing[team.tactics.pressing].downside}.
            </p>
          </div>

          {/* Tempo, Width, Defensive Line */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Tempo
              </span>
              <div className="mt-1 grid grid-cols-3 border border-[var(--border)]">
                {TEMPO_LEVELS.map((tp) => {
                  const active = team.tactics.tempo === tp;
                  return (
                    <button
                      key={tp}
                      type="button"
                      disabled={isFinished}
                      onClick={() => onApplyTactics({ tempo: tp })}
                      className={`min-h-[44px] px-1 text-[10px] font-bold capitalize ${
                        active
                          ? "bg-[var(--accent)] text-[#081012]"
                          : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {tp}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Width
              </span>
              <div className="mt-1 grid grid-cols-3 border border-[var(--border)]">
                {WIDTH_LEVELS.map((w) => {
                  const active = team.tactics.width === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      disabled={isFinished}
                      onClick={() => onApplyTactics({ width: w })}
                      className={`min-h-[44px] px-1 text-[10px] font-bold capitalize ${
                        active
                          ? "bg-[var(--accent)] text-[#081012]"
                          : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {w === "balanced" ? "Bal" : w}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Def. Line
              </span>
              <div className="mt-1 grid grid-cols-3 border border-[var(--border)]">
                {DEFENSIVE_LINES.map((dl) => {
                  const active = team.tactics.defensiveLine === dl;
                  return (
                    <button
                      key={dl}
                      type="button"
                      disabled={isFinished}
                      onClick={() => onApplyTactics({ defensiveLine: dl })}
                      className={`min-h-[44px] px-1 text-[10px] font-bold capitalize ${
                        active
                          ? "bg-[var(--accent)] text-[#081012]"
                          : "bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {dl === "standard" ? "Std" : dl}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="border-t border-[var(--border)] pt-2 text-[11px] text-[var(--muted)]">
            Line ({TACTICAL_TRADE_OFFS.defensiveLine[team.tactics.defensiveLine].label}):{" "}
            {TACTICAL_TRADE_OFFS.defensiveLine[team.tactics.defensiveLine].upside} —{" "}
            {TACTICAL_TRADE_OFFS.defensiveLine[team.tactics.defensiveLine].downside}.
          </p>
        </div>
      )}

      {/* TAB 2: SUBSTITUTIONS */}
      {tab === "subs" && (
        <div className="space-y-3 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 font-mono text-[11px]">
            <span>
              SUBS:{" "}
              <strong className="text-[var(--accent)]">
                {team.substitutionsUsed}/{team.maxSubstitutions}
              </strong>
            </span>
            <span>
              WINDOWS:{" "}
              <strong className={team.subWindowsUsed >= team.maxSubWindows ? "text-rose-400" : "text-[var(--accent)]"}>
                {team.subWindowsUsed}/{team.maxSubWindows}
              </strong>
              {isFreeWindow && <span className="ml-1.5 text-emerald-400">(HT FREE)</span>}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {/* On Pitch */}
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                1. Coming OFF
              </p>
              <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
                {team.onPitchIds.map((pid, idx) => {
                  const p = playersById.get(pid);
                  const sentOff = team.sentOffIds.includes(pid);
                  const injured = team.injuredIds.includes(pid);
                  const booked = (team.yellowCardsByPlayerId[pid] ?? 0) === 1;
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
                    isDef: getPositionGroup(slots[idx]) === "DEF",
                  });
                  const selected = selectedOutId === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      disabled={isFinished || sentOff}
                      onClick={() => setSelectedOutId(selected ? "" : pid)}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2 border px-2.5 py-1.5 text-left transition ${
                        selected
                          ? "border-rose-500 bg-rose-500/15"
                          : injured
                            ? "border-rose-500/70 bg-rose-500/10"
                            : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--muted)]"
                      } disabled:opacity-40`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          <span className="mr-1 font-mono text-[10px] text-[var(--muted)]">{slots[idx]}</span>
                          {p ? `${p.firstName[0]}. ${p.lastName}` : pid}
                          {booked && (
                            <span className="ml-1 inline-block h-2.5 w-2 bg-amber-400 align-middle" title="Yellow card" />
                          )}
                          {injured && (
                            <span className="ml-1 font-mono text-[9px] font-bold text-rose-400">INJ</span>
                          )}
                          {sentOff && (
                            <span className="ml-1 font-mono text-[9px] font-bold text-rose-500">RED</span>
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                        <span className={fit < 62 ? "text-rose-400" : fit < 75 ? "text-amber-400" : "text-[var(--muted)]"}>
                          {fit}%
                        </span>
                        <span className="w-7 text-right font-bold">{rating.toFixed(1)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bench */}
            <div>
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                2. Coming ON ({team.benchIds.length})
              </p>
              <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
                {team.benchIds.map((pid) => {
                  const p = playersById.get(pid);
                  const fit = Math.round(team.fitnessByPlayerId[pid] ?? 100);
                  const selected = selectedInId === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      disabled={isFinished}
                      onClick={() => setSelectedInId(selected ? "" : pid)}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2 border px-2.5 py-1.5 text-left transition ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent)]/15"
                          : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--muted)]"
                      }`}
                    >
                      <span className="truncate font-semibold">
                        <span className="mr-1 font-mono text-[10px] text-[var(--accent)]">
                          {p?.positions.primary}
                        </span>
                        {p ? `${p.firstName[0]}. ${p.lastName}` : pid}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--muted)]">{fit}%</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isFinished || !selectedOutId || !selectedInId}
            onClick={handleConfirmSub}
            className="min-h-[44px] w-full bg-[var(--accent)] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#081012] transition hover:brightness-110 disabled:opacity-40"
          >
            Confirm Substitution
          </button>
        </div>
      )}

      {/* TAB 3: PLAYER INSTRUCTIONS & TOUCHLINE SHOUTS */}
      {tab === "roles" && (
        <div className="space-y-4 p-3.5 text-xs">
          {/* Touchline Shouts */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
                Touchline Shouts
              </span>
              <span className="font-mono text-[10px] text-[var(--muted)]">
                {shoutCooldown > 0
                  ? `Cooldown ${shoutCooldown}m`
                  : team.activeShout
                    ? `Active: ${SHOUT_DEFINITIONS[team.activeShout.shout].label}`
                    : "Ready"}
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {(Object.keys(SHOUT_DEFINITIONS) as TouchlineShout[]).map((key) => {
                const def = SHOUT_DEFINITIONS[key];
                const isActive = team.activeShout?.shout === key;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={isFinished || session.status === "pre_match" || shoutCooldown > 0}
                    onClick={() => handleShout(key)}
                    title={def.description}
                    className={`min-h-[44px] border px-2.5 py-2 text-left transition ${
                      isActive
                        ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]"
                        : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--accent)]"
                    } disabled:opacity-45`}
                  >
                    <p className="text-[11px] font-bold">{def.label}</p>
                    <p className="line-clamp-1 text-[10px] text-[var(--muted)]">{def.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Individual Player Instructions */}
          <div className="border-t border-[var(--border)] pt-3">
            <label
              htmlFor="player-instr-select"
              className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]"
            >
              Player Instruction
            </label>
            <select
              id="player-instr-select"
              value={effectiveRolePlayerId}
              onChange={(e) => setSelectedRolePlayerId(e.target.value)}
              className="mt-1 min-h-[44px] w-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs font-semibold"
            >
              {team.onPitchIds.map((pid, idx) => {
                const p = playersById.get(pid);
                const curInstr = team.tactics.playerInstructions[pid] ?? "balanced";
                return (
                  <option key={pid} value={pid}>
                    {slots[idx]} — {p ? `${p.firstName[0]}. ${p.lastName}` : pid} (
                    {TACTICAL_TRADE_OFFS.playerInstructions[curInstr].label})
                  </option>
                );
              })}
            </select>

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {PLAYER_INSTRUCTIONS.map((instr) => {
                const currentInstr: PlayerInstruction =
                  team.tactics.playerInstructions[effectiveRolePlayerId] ?? "balanced";
                const active = currentInstr === instr;
                const info = TACTICAL_TRADE_OFFS.playerInstructions[instr];
                return (
                  <button
                    key={instr}
                    type="button"
                    disabled={isFinished || !effectiveRolePlayerId}
                    onClick={() =>
                      onApplyTactics({
                        playerInstruction: { playerId: effectiveRolePlayerId, instruction: instr },
                      })
                    }
                    className={`min-h-[44px] border px-2.5 py-1.5 text-left transition ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[#081012]"
                        : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--muted)]"
                    }`}
                  >
                    <p className="text-[11px] font-bold">{info.label}</p>
                    <p className={`line-clamp-1 text-[10px] ${active ? "text-[#081012]/80" : "text-[var(--muted)]"}`}>
                      {info.upside}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ASSISTANT MANAGER */}
      {tab === "assistant" && (
        <div className="space-y-2.5 p-3.5 text-xs">
          <p className="text-[11px] text-[var(--muted)]">
            Your Assistant Manager tracks xG, stamina, cards, and reports back ~9 minutes after your tactical tweaks.
          </p>
          {activeNotes.length === 0 ? (
            <div className="border border-dashed border-[var(--border)] p-4 text-center text-[var(--muted)]">
              No urgent tactical flags right now. Check back as the match develops.
            </div>
          ) : (
            <ul className="space-y-2">
              {activeNotes.map((note) => (
                <li
                  key={note.id}
                  className={`border p-3 ${
                    note.kind === "verdict"
                      ? "border-[var(--accent)]/50 bg-[var(--accent)]/5"
                      : "border-amber-500/40 bg-amber-500/5"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">
                      {note.minute}&apos; · {note.kind === "verdict" ? "Impact Report" : "Suggestion"}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDismissNote(note.id)}
                      className="px-1.5 py-0.5 text-[10px] text-[var(--muted)] hover:text-[var(--foreground)]"
                    >
                      Dismiss
                    </button>
                  </div>
                  <p className="mt-1 font-bold">{note.headline}</p>
                  <p className="mt-0.5 leading-relaxed text-[var(--muted)]">{note.detail}</p>
                  {note.recommendedPatch && !isFinished && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyTactics(note.recommendedPatch!);
                        onDismissNote(note.id);
                      }}
                      className="mt-2 min-h-[38px] bg-[var(--accent)] px-3 py-1.5 text-[11px] font-bold text-[#081012] hover:brightness-110"
                    >
                      Apply Suggestion
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
