"use client";

import { useState } from "react";
import {
  FORMATION_IDS,
  FORMATIONS,
  SHOUT_COOLDOWN_MINUTES,
  SHOUT_DEFINITIONS,
  computePlayerMatchRating,
  createEmptyPlayerActions,
  getPositionGroup,
  playerName,
  type LiveMatchSession,
  type MatchSide,
  type Player,
  type TacticalChangePatch,
  type TouchlineShout,
} from "@/engine";
import { PlayerJob, TeamStyle } from "../TeamStyle";
import { More, SegmentedTabs } from "../ui/BroadcastPrimitives";
import { Button } from "../ui/Buttons";

type PanelTab = "shout" | "subs" | "tactics" | "assistant";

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
  const [tab, setTab] = useState<PanelTab>("shout");
  const [selectedOutId, setSelectedOutId] = useState<string>("");
  const [selectedInId, setSelectedInId] = useState<string>("");
  const [selectedRolePlayerId, setSelectedRolePlayerId] = useState<string>("");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const team = session[userSide];
  const isFinished = session.status === "finished";
  const isFreeWindow = ["halftime", "pre_match", "extra_time_break"].includes(session.status);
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

  const handleConfirmSub = () => {
    if (!selectedOutId || !selectedInId) return;
    const res = onMakeSub(selectedOutId, selectedInId);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.reason ?? "Substitution not allowed." });
    } else {
      setFeedback({ ok: true, text: "Done. They are on." });
      setSelectedOutId("");
      setSelectedInId("");
    }
  };

  const handleShout = (shout: TouchlineShout) => {
    const res = onSendShout(shout);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.reason ?? "Cannot send shout now." });
    } else {
      setFeedback({ ok: true, text: `They heard you: ${SHOUT_DEFINITIONS[shout].label.toLowerCase()}.` });
    }
  };

  const effectiveRolePlayerId =
    selectedRolePlayerId && team.onPitchIds.includes(selectedRolePlayerId)
      ? selectedRolePlayerId
      : team.onPitchIds[1] ?? team.onPitchIds[0] ?? "";

  const shoutsBlocked = isFinished || session.status === "pre_match" || shoutCooldown > 0;
  const row = (selected: boolean) =>
    `flex min-h-[48px] w-full items-center justify-between gap-2 px-3 text-left text-sm disabled:opacity-40 ${
      selected ? "bg-[var(--accent)] text-[var(--accent-contrast)]" : "hover:bg-[var(--surface-2)]"
    }`;
  const fitTone = (fit: number, selected: boolean) =>
    selected ? "" : fit < 62 ? "text-[var(--danger)]" : fit < 75 ? "text-[var(--warning)]" : "text-[var(--muted)]";

  return (
    <section aria-label="Coach your team" className="min-w-0 rounded-xl bg-[var(--surface)] px-4 pb-4 pt-1 sm:px-5">
      <SegmentedTabs
        ariaLabel="Coach your team"
        value={tab}
        onChange={(id) => {
          setTab(id);
          setFeedback(null);
        }}
        items={[
          { id: "shout", label: "Shout" },
          { id: "subs", label: "Subs" },
          { id: "tactics", label: "Tactics" },
          { id: "assistant", label: "Advice", count: activeNotes.length },
        ]}
      />

      <div aria-live="polite">
        {feedback && (
          <p className={`pt-3 text-sm font-semibold ${feedback.ok ? "text-[var(--good)]" : "text-[var(--danger)]"}`}>{feedback.text}</p>
        )}
        {tab === "tactics" && rampRemaining > 0 && team.activeTransition && (
          <p className="pt-3 text-sm text-[var(--muted)]">
            Adjusting for {rampRemaining} more min: {team.activeTransition.summary}
          </p>
        )}
      </div>

      <div className="pt-4">
        {tab === "shout" && (
          <>
            <p className="mb-2 text-sm text-[var(--muted)]">
              {shoutCooldown > 0
                ? `They need a moment. Next shout in ${shoutCooldown} min.`
                : "One shout every few minutes. Pick what they need to hear."}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(SHOUT_DEFINITIONS) as TouchlineShout[]).map((key) => {
                const def = SHOUT_DEFINITIONS[key];
                const isActive = team.activeShout?.shout === key;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={shoutsBlocked}
                    aria-pressed={isActive}
                    onClick={() => handleShout(key)}
                    className={`min-h-[72px] rounded-xl px-3 py-2.5 text-left ${isActive ? "bg-[var(--accent)] text-[var(--accent-contrast)]" : "bg-[var(--surface-2)] hover:bg-[var(--surface-hover)] disabled:opacity-45"}`}
                  >
                    <span className="block text-sm font-semibold">{def.label}</span>
                    <span className={`mt-0.5 block text-xs leading-snug ${isActive ? "" : "text-[var(--muted)]"}`}>{def.description}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {tab === "subs" && (
          <>
            <p className="mb-3 text-sm text-[var(--muted)]">
              {team.maxSubstitutions - team.substitutionsUsed} substitutions left
              {isFreeWindow
                ? ". Changes now do not use up a stoppage."
                : `, in ${Math.max(0, team.maxSubWindows - team.subWindowsUsed)} more stoppages.`}
            </p>
            <h3 className="text-sm font-bold">{selectedOutId ? "Coming off" : "Who comes off?"}</h3>
            <ul className="-mx-3 mt-1 max-h-72 overflow-y-auto">
              {team.onPitchIds
                .filter((pid) => !selectedOutId || pid === selectedOutId)
                .map((pid) => {
                  const idx = team.onPitchIds.indexOf(pid);
                  const sentOff = team.sentOffIds.includes(pid);
                  const injured = team.injuredIds.includes(pid);
                  const booked = (team.yellowCardsByPlayerId[pid] ?? 0) === 1;
                  const fit = Math.round(team.fitnessByPlayerId[pid] ?? 100);
                  const selected = selectedOutId === pid;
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
                  const status = sentOff ? "Sent off" : injured ? "Injured" : booked ? "Booked" : null;
                  return (
                    <li key={pid}>
                      <button
                        type="button"
                        disabled={isFinished || sentOff}
                        aria-pressed={selected}
                        onClick={() => {
                          setSelectedOutId(selected ? "" : pid);
                          setSelectedInId("");
                          setFeedback(null);
                        }}
                        className={row(selected)}
                      >
                        <span className="min-w-0 truncate">
                          <span className="font-semibold">{playerName(playersById.get(pid))}</span>{" "}
                          <span className={`text-xs ${selected ? "" : "text-[var(--muted)]"}`}>{slots[idx]}</span>
                          {status && <span className={`ml-1.5 text-xs font-semibold ${selected ? "" : booked && !injured ? "text-[var(--warning)]" : "text-[var(--danger)]"}`}>{status}</span>}
                        </span>
                        <span className="flex shrink-0 gap-3 text-xs tabular-nums">
                          <span className={fitTone(fit, selected)}>{fit}% fit</span>
                          <span className="w-6 text-right font-semibold" title="Match rating">{rating.toFixed(1)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
            </ul>
            {selectedOutId && (
              <>
                <h3 className="mt-4 text-sm font-bold">Who comes on?</h3>
                <ul className="-mx-3 mt-1">
                  {team.benchIds.map((pid) => {
                    const p = playersById.get(pid);
                    const selected = selectedInId === pid;
                    const fit = Math.round(team.fitnessByPlayerId[pid] ?? 100);
                    return (
                      <li key={pid}>
                        <button type="button" disabled={isFinished} aria-pressed={selected} onClick={() => setSelectedInId(selected ? "" : pid)} className={row(selected)}>
                          <span className="min-w-0 truncate">
                            <span className="font-semibold">{playerName(p)}</span>{" "}
                            <span className={`text-xs ${selected ? "" : "text-[var(--muted)]"}`}>{p?.positions.primary}</span>
                          </span>
                          <span className={`shrink-0 text-xs tabular-nums ${fitTone(fit, selected)}`}>{fit}% fit</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <Button kind="primary" disabled={isFinished || !selectedInId} onClick={handleConfirmSub} className="mt-3 w-full">
                  Make the change
                </Button>
              </>
            )}
          </>
        )}

        {tab === "tactics" && (
          <>
            <label className="mb-5 block text-sm font-semibold">
              Formation
              <select
                disabled={isFinished}
                value={team.tactics.formation}
                onChange={(e) => onApplyTactics({ formation: e.target.value as typeof team.tactics.formation })}
                className="mt-1.5 min-h-[48px] w-full bg-[var(--surface-2)] px-3 text-sm font-normal"
              >
                {FORMATION_IDS.map((f) => (
                  <option key={f} value={f}>
                    {FORMATIONS[f].label}
                  </option>
                ))}
              </select>
            </label>
            <TeamStyle tactics={team.tactics} onPatch={onApplyTactics} disabled={isFinished} />
            <More label="Tell one player" className="border-t border-[var(--border)] pt-1">
              <div className="pt-2">
                <PlayerJob
                  players={team.onPitchIds.map((id, i) => ({ id, label: `${playerName(playersById.get(id))}, ${slots[i]}` }))}
                  playerId={effectiveRolePlayerId}
                  onPick={setSelectedRolePlayerId}
                  tactics={team.tactics}
                  onPatch={onApplyTactics}
                  disabled={isFinished}
                />
              </div>
            </More>
          </>
        )}

        {tab === "assistant" &&
          (activeNotes.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">Nothing to report yet. Advice appears here as the match develops.</p>
          ) : (
            <ul className="space-y-5">
              {activeNotes.map((note) => (
                <li key={note.id}>
                  <p className="text-xs text-[var(--muted)]">
                    {note.minute}&apos;, {note.kind === "verdict" ? "did it work?" : "a suggestion"}
                  </p>
                  <p className="mt-0.5 text-sm font-bold">{note.headline}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-[var(--muted)]">{note.detail}</p>
                  <div className="mt-2 flex gap-2">
                    {note.recommendedPatch && !isFinished && (
                      <Button
                        kind="primary"
                        onClick={() => {
                          onApplyTactics(note.recommendedPatch!);
                          onDismissNote(note.id);
                        }}
                      >
                        Do it
                      </Button>
                    )}
                    <Button onClick={() => onDismissNote(note.id)}>Dismiss</Button>
                  </div>
                </li>
              ))}
            </ul>
          ))}
      </div>
    </section>
  );
}
