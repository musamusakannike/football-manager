"use client";

import { useMemo, useRef, useState } from "react";
import {
  ATTACK_AREAS,
  ATTACK_CREATIONS,
  BUILD_UP_PLAYS,
  CORNER_ROUTINES,
  DEFENSIVE_LINES,
  FINAL_THIRD_STYLES,
  FORMATION_IDS,
  FORMATIONS,
  MENTALITIES,
  POSITIONS,
  PRESSING_LEVELS,
  SHOOTING_POLICIES,
  TACTICAL_TRADE_OFFS,
  TEMPO_LEVELS,
  VISUAL_TACTICS_META,
  calculatePlayerOverall,
  computeTacticalEffectiveness,
  getDatabaseIndexes,
  getFormationCoords,
  getFormationFamiliarity,
  getFormationSlots,
  getPlayerAvailability,
  getPositionFit,
  normalizeTactics,
  playerName,
  type CornerRoutine,
  type CustomFormation,
  type FormationId,
  type Mentality,
  type PitchCoord,
  type Player,
  type Position,
} from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { POSITION_NAMES, readFitness } from "@/ui/readings";
import { PlayerBust } from "./assets/ModularArt";
import { PlayerJob, TeamStyle } from "./TeamStyle";
import { Choice, HairlineMeter, More, Panel } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { ChevronIcon, ChevronLeftIcon } from "./ui/Icons";

type TacticsTab = "tactics" | "mentality" | "roles" | "creator" | "effectiveness";

const CORNER_LABELS: Record<CornerRoutine, string> = {
  mixed: "Mixed delivery",
  near_post: "Near-post flick",
  far_post: "Far-post overload",
  short: "Short routine",
};

const OUTFIELD_POSITIONS: readonly Position[] = POSITIONS.filter((p) => p !== "GK");

function StepperRow<T extends string>({
  title,
  options,
  value,
  meta,
  onChange,
}: {
  title: string;
  options: readonly T[];
  value: T;
  meta: Record<T, { label: string; upside: string; downside: string }>;
  onChange: (next: T) => void;
}) {
  const idx = Math.max(0, options.indexOf(value));
  const prev = () => onChange(options[(idx - 1 + options.length) % options.length]);
  const next = () => onChange(options[(idx + 1) % options.length]);
  const info = meta[value];

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--muted)]">
          {title}
        </span>
        <span className="text-[11px] font-bold tabular-nums text-[var(--muted)]">
          {idx + 1}/{options.length}
        </span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <button
          type="button"
          onClick={prev}
          aria-label={`Previous ${title}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[#FACC15] hover:bg-[var(--surface-hover)] active:translate-y-0.5"
        >
          <ChevronLeftIcon size={18} />
        </button>
        <div className="min-w-0 flex-1 rounded-lg bg-[var(--surface)] px-3 py-2 text-center border border-[var(--border)]">
          <p className="display truncate text-base tracking-wide text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#0B1D3A]">
            {info.label}
          </p>
        </div>
        <button
          type="button"
          onClick={next}
          aria-label={`Next ${title}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[#FACC15] hover:bg-[var(--surface-hover)] active:translate-y-0.5"
        >
          <ChevronIcon size={18} />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold leading-snug">
        <span className="inline-flex items-center gap-1 rounded-md bg-[#16A34A]/15 px-2 py-0.5 text-[var(--good)]">
          <strong className="font-black">+</strong> {info.upside}
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-[#F59E0B]/15 px-2 py-0.5 text-[var(--warning)]">
          <strong className="font-black">−</strong> {info.downside}
        </span>
      </div>
    </div>
  );
}

/** Live Dynamic SVG Directional Arrows driven by all 5 visual tactics phases. */
function VisualTacticsArrows({
  tactics,
}: {
  tactics: ReturnType<typeof normalizeTactics>;
}) {
  const { buildUpPlay, attackCreation, attackArea, finalThird, shootingPolicy, defensiveLine } = tactics;

  const lineY = defensiveLine === "high" ? 56 : defensiveLine === "deep" ? 74 : 65;

  return (
    <svg
      viewBox="0 0 80 100"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <marker id="arrow-yellow" markerWidth="6" markerHeight="6" refX="4.2" refY="3" orient="auto">
          <path d="M0,0.6 L5.2,3 L0,5.4 Z" fill="#FACC15" />
        </marker>
        <marker id="arrow-cyan" markerWidth="6" markerHeight="6" refX="4.2" refY="3" orient="auto">
          <path d="M0,0.6 L5.2,3 L0,5.4 Z" fill="#38BDF8" />
        </marker>
        <marker id="arrow-green" markerWidth="6" markerHeight="6" refX="4.2" refY="3" orient="auto">
          <path d="M0,0.6 L5.2,3 L0,5.4 Z" fill="#4ADE80" />
        </marker>
        <marker id="arrow-orange" markerWidth="6" markerHeight="6" refX="4.2" refY="3" orient="auto">
          <path d="M0,0.6 L5.2,3 L0,5.4 Z" fill="#FB923C" />
        </marker>
        <linearGradient id="laneGlow" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#FACC15" stopOpacity="0.03" />
          <stop offset="50%" stopColor="#FACC15" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#FACC15" stopOpacity="0.28" />
        </linearGradient>
      </defs>

      {/* Defensive line indicator */}
      <line
        x1="5"
        y1={lineY}
        x2="75"
        y2={lineY}
        stroke="#38BDF8"
        strokeOpacity="0.45"
        strokeWidth="0.6"
        strokeDasharray="2.5 2"
      />

      {/* PHASE 3: Area to Exploit illuminated lanes */}
      {attackArea === "left_flank" && (
        <rect x="4" y="10" width="22" height="72" rx="4" fill="url(#laneGlow)" />
      )}
      {attackArea === "right_flank" && (
        <rect x="54" y="10" width="22" height="72" rx="4" fill="url(#laneGlow)" />
      )}
      {attackArea === "wings" && (
        <>
          <rect x="4" y="12" width="19" height="70" rx="4" fill="url(#laneGlow)" />
          <rect x="57" y="12" width="19" height="70" rx="4" fill="url(#laneGlow)" />
        </>
      )}
      {attackArea === "middle" && (
        <rect x="26" y="10" width="28" height="72" rx="5" fill="url(#laneGlow)" />
      )}
      {attackArea === "mixed" && (
        <rect x="12" y="14" width="56" height="66" rx="8" fill="url(#laneGlow)" opacity="0.55" />
      )}

      {/* PHASE 1: Building Play arrows from GK / Back line */}
      {buildUpPlay === "play_out_back" && (
        <g fill="none" stroke="#4ADE80" strokeWidth="1.25" strokeDasharray="3 2" className="animate-arrow-flow">
          <path d="M 40 86 Q 28 82 22 72" markerEnd="url(#arrow-green)" />
          <path d="M 40 86 Q 52 82 58 72" markerEnd="url(#arrow-green)" />
          <path d="M 24 70 Q 33 62 38 56" markerEnd="url(#arrow-green)" />
          <path d="M 56 70 Q 47 62 42 56" markerEnd="url(#arrow-green)" />
        </g>
      )}
      {buildUpPlay === "mixed" && (
        <g fill="none" stroke="#38BDF8" strokeWidth="1.15" strokeDasharray="3 2.5" className="animate-arrow-flow">
          <path d="M 40 86 L 26 68" markerEnd="url(#arrow-cyan)" />
          <path d="M 40 86 L 54 68" markerEnd="url(#arrow-cyan)" />
          <path d="M 40 84 L 40 54" markerEnd="url(#arrow-cyan)" />
        </g>
      )}
      {buildUpPlay === "long_ball" && (
        <g fill="none" stroke="#FB923C" strokeWidth="1.45" strokeDasharray="4 2.5" className="animate-arrow-flow">
          <path d="M 40 86 Q 22 56 32 28" markerEnd="url(#arrow-orange)" />
          <path d="M 40 86 Q 58 56 48 28" markerEnd="url(#arrow-orange)" />
        </g>
      )}

      {/* PHASE 2 & 3: Attack Creation + Area to Exploit progression paths */}
      {attackCreation === "patient_build" && (
        <g fill="none" stroke="#38BDF8" strokeWidth="1.2" strokeDasharray="2.5 2" className="animate-arrow-flow">
          <path d="M 24 54 Q 40 48 56 54" markerEnd="url(#arrow-cyan)" />
          <path d="M 56 50 Q 40 42 24 46" markerEnd="url(#arrow-cyan)" />
          <path d="M 40 48 L 40 31" markerEnd="url(#arrow-cyan)" />
        </g>
      )}
      {attackCreation === "early_crosses" && (
        <g fill="none" stroke="#FACC15" strokeWidth="1.4" strokeDasharray="3.5 2" className="animate-arrow-flow">
          <path d="M 14 54 Q 12 36 35 20" markerEnd="url(#arrow-yellow)" />
          <path d="M 66 54 Q 68 36 45 20" markerEnd="url(#arrow-yellow)" />
        </g>
      )}
      {attackCreation === "through_balls" && (
        <g fill="none" stroke="#FACC15" strokeWidth="1.5" strokeDasharray="4 2" className="animate-arrow-flow">
          <path d="M 34 52 L 37 19" markerEnd="url(#arrow-yellow)" />
          <path d="M 46 52 L 43 19" markerEnd="url(#arrow-yellow)" />
          <path d="M 26 48 Q 36 34 42 20" markerEnd="url(#arrow-yellow)" opacity="0.85" />
        </g>
      )}
      {attackCreation === "balanced" && (
        <g fill="none" stroke="#FACC15" strokeWidth="1.25" strokeDasharray="3.5 2.5" className="animate-arrow-flow">
          <path d="M 22 52 Q 20 38 30 24" markerEnd="url(#arrow-yellow)" />
          <path d="M 40 52 L 40 24" markerEnd="url(#arrow-yellow)" />
          <path d="M 58 52 Q 60 38 50 24" markerEnd="url(#arrow-yellow)" />
        </g>
      )}

      {/* Strong directional lane emphasis for Area to Exploit */}
      {(attackArea === "left_flank" || attackArea === "wings") && (
        <path
          d="M 12 68 Q 9 46 13 24"
          fill="none"
          stroke="#FACC15"
          strokeWidth="1.8"
          strokeDasharray="4 2"
          className="animate-arrow-flow"
          markerEnd="url(#arrow-yellow)"
        />
      )}
      {(attackArea === "right_flank" || attackArea === "wings") && (
        <path
          d="M 68 68 Q 71 46 67 24"
          fill="none"
          stroke="#FACC15"
          strokeWidth="1.8"
          strokeDasharray="4 2"
          className="animate-arrow-flow"
          markerEnd="url(#arrow-yellow)"
        />
      )}
      {attackArea === "middle" && (
        <path
          d="M 40 64 L 40 23"
          fill="none"
          stroke="#FACC15"
          strokeWidth="1.9"
          strokeDasharray="4 2"
          className="animate-arrow-flow"
          markerEnd="url(#arrow-yellow)"
        />
      )}

      {/* PHASE 4: Final Third overlays */}
      {finalThird === "overlap" && (
        <g fill="none" stroke="#4ADE80" strokeWidth="1.45" strokeDasharray="3 2" className="animate-arrow-flow">
          <path d="M 12 72 C 4 50 5 30 16 16" markerEnd="url(#arrow-green)" />
          <path d="M 68 72 C 76 50 75 30 64 16" markerEnd="url(#arrow-green)" />
        </g>
      )}
      {finalThird === "work_into_box" && (
        <g fill="none" stroke="#4ADE80" strokeWidth="1.2">
          <path d="M 27 22 Q 34 15 38 14" markerEnd="url(#arrow-green)" />
          <path d="M 53 22 Q 46 15 42 14" markerEnd="url(#arrow-green)" />
          <circle cx="40" cy="13" r="4.5" stroke="#FACC15" strokeWidth="0.9" strokeDasharray="2 1.5" />
        </g>
      )}
      {finalThird === "hit_early" && (
        <g fill="none" stroke="#FB923C" strokeWidth="1.35">
          <path d="M 28 28 L 38 11" markerEnd="url(#arrow-orange)" />
          <path d="M 52 28 L 42 11" markerEnd="url(#arrow-orange)" />
        </g>
      )}

      {/* PHASE 5: Shooting Policy target zone */}
      {shootingPolicy === "shoot_on_sight" && (
        <g fill="none" stroke="#FB923C" strokeWidth="1.3">
          <path d="M 22 33 L 38 8" markerEnd="url(#arrow-orange)" opacity="0.9" />
          <path d="M 40 31 L 40 8" markerEnd="url(#arrow-orange)" />
          <path d="M 58 33 L 42 8" markerEnd="url(#arrow-orange)" opacity="0.9" />
        </g>
      )}
      {shootingPolicy === "selective" && (
        <g>
          <circle cx="40" cy="12" r="6" fill="#FACC15" fillOpacity="0.16" stroke="#FACC15" strokeWidth="1" />
          <circle cx="40" cy="12" r="1.5" fill="#FACC15" />
        </g>
      )}
    </svg>
  );
}

function ScoreRing({ score }: { score: number }) {
  const r = 42;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.max(0, Math.min(100, score)) / 100) * circ;
  const stroke = score >= 76 ? "#22C55E" : score >= 58 ? "#FACC15" : "#EF4444";

  return (
    <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--surface-hover)" strokeWidth="10" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="display text-4xl leading-none tabular-nums" style={{ color: stroke }}>
          {score}
        </span>
        <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--muted)]">
          / 100
        </span>
      </div>
    </div>
  );
}

export function TacticsScreen() {
  const career = useGameStore((s) => s.career);
  const setFormation = useGameStore((s) => s.setFormation);
  const updateClubTacticsPatch = useGameStore((s) => s.updateClubTacticsPatch);
  const pickBestXI = useGameStore((s) => s.pickBestXI);
  const swapSquadPlayers = useGameStore((s) => s.swapSquadPlayers);
  const setSelectedPlayerId = useGameStore((s) => s.setSelectedPlayerId);
  const setToast = useGameStore((s) => s.setToast);

  const [tab, setTab] = useState<TacticsTab>("tactics");
  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [roleTargetId, setRoleTargetId] = useState<string>("");

  // Formation Creator state
  const [draftCustom, setDraftCustom] = useState<CustomFormation | null>(null);
  const [activeCreatorSlot, setActiveCreatorSlot] = useState<number>(9);
  const [draggingSlotIdx, setDraggingSlotIdx] = useState<number | null>(null);
  const pitchRef = useRef<HTMLDivElement>(null);

  const indexes = career ? getDatabaseIndexes(career.database) : null;
  const playersById = indexes?.playersById ?? new Map<string, Player>();

  const rawTactics = career ? career.tacticsByClubId[career.userClubId] : undefined;
  const tactics = useMemo(() => (rawTactics ? normalizeTactics(rawTactics) : null), [rawTactics]);

  const squad = useMemo(
    () => (career ? career.database.players.filter((p) => p.clubId === career.userClubId) : []),
    [career],
  );

  const effectiveness = useMemo(
    () => (tactics ? computeTacticalEffectiveness(tactics, squad) : null),
    [tactics, squad],
  );

  if (!career || !tactics || !effectiveness) return null;

  const familiarity = getFormationFamiliarity(tactics);
  const userClub = indexes?.clubsById.get(career.userClubId);
  const clubPrimary = userClub?.colors.primary ?? "#1D4ED8";
  const clubSecondary = userClub?.colors.secondary ?? "#FACC15";

  const isCreatorEditing = tab === "creator" && draftCustom !== null;
  const slots = isCreatorEditing ? draftCustom.slots : getFormationSlots(tactics);
  const coords = isCreatorEditing ? draftCustom.coords : getFormationCoords(tactics);

  const inMatchday = new Set([...tactics.lineup, ...tactics.bench]);
  const reserves = squad
    .filter((p) => !inMatchday.has(p.id))
    .sort((a, b) => calculatePlayerOverall(b) - calculatePlayerOverall(a));

  const startEditingCustom = () => {
    const baseSlots = [...getFormationSlots(tactics)];
    const baseCoords = getFormationCoords(tactics).map((c) => ({ x: c.x, y: c.y }));
    setDraftCustom({
      name: tactics.customFormation?.name ?? `${tactics.formation} Custom`,
      slots: baseSlots,
      coords: baseCoords,
    });
    setSwapSourceId(null);
  };

  const updateDraftCoord = (idx: number, nextX: number, nextY: number) => {
    setDraftCustom((prev) => {
      if (!prev) return prev;
      const clampedX = idx === 0 ? Math.max(6, Math.min(14, Math.round(nextX))) : Math.max(16, Math.min(88, Math.round(nextX)));
      const clampedY = idx === 0 ? 50 : Math.max(12, Math.min(88, Math.round(nextY)));
      const nextCoords = prev.coords.map((c, i) => (i === idx ? { x: clampedX, y: clampedY } : c));
      return { ...prev, coords: nextCoords };
    });
  };

  const updateDraftSlotPos = (idx: number, pos: Position) => {
    if (idx === 0) return;
    setDraftCustom((prev) => {
      if (!prev) return prev;
      const nextSlots = prev.slots.map((s, i) => (i === idx ? pos : s));
      return { ...prev, slots: nextSlots };
    });
  };

  const handlePitchPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isCreatorEditing || draggingSlotIdx === null || !pitchRef.current) return;
    const rect = pitchRef.current.getBoundingClientRect();
    const leftPct = ((e.clientX - rect.left) / rect.width) * 100;
    const topPct = ((e.clientY - rect.top) / rect.height) * 100;
    const engY = Math.max(12, Math.min(88, leftPct));
    const engX = Math.max(16, Math.min(88, 93 - (topPct - 7) / 0.88));
    updateDraftCoord(draggingSlotIdx, engX, engY);
  };

  const handlePlayerTap = (playerId: string, slotIdx?: number) => {
    if (isCreatorEditing && slotIdx !== undefined) {
      setActiveCreatorSlot(slotIdx);
      return;
    }
    if (!swapSourceId) {
      setSwapSourceId(playerId);
      if (tactics.lineup.includes(playerId)) setRoleTargetId(playerId);
      return;
    }
    if (swapSourceId === playerId) {
      setSwapSourceId(null);
      return;
    }
    swapSquadPlayers(swapSourceId, playerId);
    setSwapSourceId(null);
  };

  const handleDropOnPlayer = (targetPlayerId: string) => {
    if (draggingId && draggingId !== targetPlayerId) {
      swapSquadPlayers(draggingId, targetPlayerId);
    }
    setDraggingId(null);
    setDragOverId(null);
  };

  const activeRolePlayerId =
    roleTargetId && tactics.lineup.includes(roleTargetId)
      ? roleTargetId
      : tactics.lineup[1] ?? tactics.lineup[0] ?? "";
  const activeRolePlayer = playersById.get(activeRolePlayerId);
  const selected = swapSourceId ? playersById.get(swapSourceId) : undefined;

  const missing = tactics.lineup
    .map((id) => ({ p: playersById.get(id), a: getPlayerAvailability(career.playerStateById[id], career.currentDate) }))
    .filter((x) => x.p && !x.a.available);
  const stretched = tactics.lineup.filter((id, i) => {
    const p = playersById.get(id);
    return p && getPositionFit(p, slots[i]) < 0.84;
  }).length;

  const starterOpts = tactics.lineup.map((id, i) => ({
    id,
    label: `${playerName(playersById.get(id))} (${slots[i]})`,
  }));
  const fieldCls =
    "mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 text-sm font-semibold text-[var(--foreground)]";

  const benchRow = (player: Player) => {
    const pid = player.id;
    const out = getPlayerAvailability(career.playerStateById[pid], career.currentDate);
    const fit = readFitness(career.playerStateById[pid]?.fitness ?? 100);
    const isSelected = pid === swapSourceId;
    return (
      <li
        key={pid}
        draggable={!isCreatorEditing}
        onDragStart={() => setDraggingId(pid)}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOverId(pid);
        }}
        onDrop={(e) => {
          e.preventDefault();
          handleDropOnPlayer(pid);
        }}
        className={`flex items-center rounded-xl transition-colors ${
          isSelected || dragOverId === pid
            ? "bg-[#FACC15] text-[#091326] shadow-sm"
            : "hover:bg-[var(--surface-2)]"
        }`}
      >
        <button
          type="button"
          aria-pressed={isSelected}
          onClick={() => handlePlayerTap(pid)}
          className="flex min-h-[54px] min-w-0 flex-1 items-center gap-2.5 px-2.5 text-left"
        >
          <PlayerBust
            playerId={pid}
            primary={clubPrimary}
            secondary={clubSecondary}
            size={36}
            className="rounded-lg"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">{playerName(player)}</span>
            <span
              className={`block text-xs ${
                isSelected
                  ? "font-semibold text-[#091326]/80"
                  : out.available
                    ? "text-[var(--muted)]"
                    : "font-semibold text-[var(--danger)]"
              }`}
            >
              {out.available
                ? `${POSITION_NAMES[player.positions.primary]}${fit.tone === "good" ? "" : `, ${fit.label.toLowerCase()}`}`
                : out.detail}
            </span>
          </span>
          <span
            className={`display flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-base tabular-nums ${
              isSelected
                ? "bg-[#091326] text-[#FACC15]"
                : "bg-[var(--surface-2)] text-[var(--foreground)]"
            }`}
          >
            {calculatePlayerOverall(player)}
          </span>
        </button>
      </li>
    );
  };

  const activeFormationLabel = tactics.customFormation
    ? `${tactics.customFormation.name} (Custom)`
    : FORMATIONS[tactics.formation].label;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
      {/* LEFT COLUMN: Interactive Tactical Pitch + Live Arrows + Bench/Reserves */}
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Formation"
            value={tactics.formation}
            onChange={(e) => {
              setDraftCustom(null);
              setFormation(e.target.value as FormationId);
            }}
            className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-bold"
          >
            {FORMATION_IDS.map((fId) => (
              <option key={fId} value={fId}>
                {FORMATIONS[fId].label}
              </option>
            ))}
          </select>
          <Button
            kind="primary"
            onClick={() => {
              setSwapSourceId(null);
              pickBestXI();
            }}
          >
            BEST XI
          </Button>
        </div>

        {/* Familiarity + Overall Effectiveness Strip */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs">
          <span className="display rounded-md bg-[#2563EB] px-2 py-0.5 text-xs text-white">
            {activeFormationLabel}
          </span>
          <div className="flex min-w-[140px] flex-1 items-center gap-2">
            <span className="shrink-0 font-bold text-[var(--muted)]">Familiarity</span>
            <HairlineMeter value={familiarity} tone="auto" />
            <span className="shrink-0 font-black tabular-nums">{familiarity}%</span>
          </div>
          <button
            type="button"
            onClick={() => setTab("effectiveness")}
            className="display shrink-0 rounded-md bg-[#FACC15] px-2.5 py-1 text-xs text-[#091326] hover:brightness-105"
          >
            EFF {effectiveness.overall}/100
          </button>
        </div>

        {/* Interactive Vertical Stadium Pitch with Live Dynamic SVG Directional Arrows */}
        <div
          ref={pitchRef}
          onPointerMove={handlePitchPointerMove}
          onPointerUp={() => setDraggingSlotIdx(null)}
          onPointerCancel={() => setDraggingSlotIdx(null)}
          className="relative aspect-[4/5] w-full touch-manipulation select-none overflow-hidden rounded-2xl border-2 border-[#2A5C3B] bg-[#1D5B34] shadow-[0_14px_36px_rgba(2,8,23,0.45)]"
          aria-label="Your team on the pitch"
          role="group"
        >
          {/* Pitch Grass Stripes & Crisp Lines */}
          <svg viewBox="0 0 80 100" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <rect key={i} x={0} y={i * 16.66} width={80} height={8.33} fill="#ffffff" fillOpacity="0.045" />
            ))}
            <g fill="none" stroke="#ffffff" strokeOpacity="0.42" strokeWidth="0.4">
              <rect x="3" y="3" width="74" height="94" />
              <path d="M3 50H77M20 3V18H60V3M20 97V82H60V97M31 3V8.5H49V3M31 97V91.5H49V97" />
              <circle cx="40" cy="50" r="9" />
              <path d="M33 18a9 9 0 0014 0M33 82a9 9 0 0114 0" />
            </g>
          </svg>

          {/* LIVE DYNAMIC SVG DIRECTIONAL ARROWS */}
          <VisualTacticsArrows tactics={tactics} />

          {/* Creator mode helper badge */}
          {isCreatorEditing && (
            <div className="pointer-events-none absolute left-2.5 top-2.5 z-30 rounded-lg border border-[#FACC15] bg-[#071021]/90 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#FACC15] shadow">
              DRAG PLAYERS TO REPOSITION
            </div>
          )}

          {/* 11 Interactive Player Bust Nodes */}
          {slots.map((slotPos, idx) => {
            const pid = tactics.lineup[idx];
            const player = pid ? playersById.get(pid) : undefined;
            const coord: PitchCoord = coords[idx] ?? { x: 50, y: 50 };
            const leftPct = Math.max(10, Math.min(90, coord.y));
            const topPct = idx === 0 ? 86 : Math.max(9, 7 + (93 - coord.x) * 0.85);
            const fit = player ? getPositionFit(player, slotPos) : 0;
            const roleOvr = player ? calculatePlayerOverall(player, slotPos) : 0;
            const ps = pid ? career.playerStateById[pid] : undefined;
            const fitness = Math.round(ps?.fitness ?? 100);
            const out = getPlayerAvailability(ps, career.currentDate);
            const trouble = !out.available ? out.short : fitness < 80 ? "Tired" : fit < 0.84 ? `Out: ${slotPos}` : null;
            const isSelected = isCreatorEditing ? idx === activeCreatorSlot : pid === swapSourceId;
            const isDragOver = !isCreatorEditing && pid === dragOverId;
            const isCaptain = pid === tactics.captainId;

            return (
              <button
                key={`${slotPos}-${idx}`}
                type="button"
                draggable={Boolean(pid) && !isCreatorEditing}
                onPointerDown={(e) => {
                  if (isCreatorEditing) {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    setActiveCreatorSlot(idx);
                    if (idx !== 0) setDraggingSlotIdx(idx);
                  }
                }}
                onDragStart={() => !isCreatorEditing && pid && setDraggingId(pid)}
                onDragOver={(e) => {
                  if (isCreatorEditing) return;
                  e.preventDefault();
                  if (pid) setDragOverId(pid);
                }}
                onDragLeave={() => setDragOverId(null)}
                onDrop={(e) => {
                  if (isCreatorEditing) return;
                  e.preventDefault();
                  if (pid) handleDropOnPlayer(pid);
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                onClick={() => pid && handlePlayerTap(pid, idx)}
                aria-pressed={isSelected}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  transform: "translate(-50%, -50%)",
                }}
                aria-label={
                  player
                    ? `${playerName(player)}, ${slotPos}, ability ${roleOvr}${out.available ? "" : `. ${out.detail}`}`
                    : slotPos
                }
                className={`absolute flex w-[22%] min-w-[54px] flex-col items-center focus-visible:!outline-[#FACC15] ${
                  isSelected || isDragOver ? "z-20 scale-105" : "z-10"
                } ${isCreatorEditing && idx !== 0 ? "cursor-grab active:cursor-grabbing" : ""}`}
              >
                <div className="relative">
                  {pid ? (
                    <PlayerBust
                      playerId={pid}
                      primary={idx === 0 ? "#FACC15" : clubPrimary}
                      secondary={idx === 0 ? "#091326" : clubSecondary}
                      size={44}
                      className={`rounded-xl shadow-lg ${
                        isSelected || isDragOver
                          ? "border-[#FACC15] ring-2 ring-[#FACC15]"
                          : "border-white/85"
                      }`}
                    />
                  ) : (
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-white bg-[#0B162C] text-xs font-black text-white">
                      {slotPos}
                    </div>
                  )}
                  <span className="absolute -bottom-1 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-md border border-[#091326] bg-[#FACC15] px-1 text-[10px] font-black tabular-nums text-[#091326] shadow">
                    {roleOvr}
                  </span>
                  {isCaptain && (
                    <span className="absolute -left-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#091326] bg-[#FACC15] text-[9px] font-black text-[#091326]">
                      C
                    </span>
                  )}
                </div>
                <span className="mt-1 max-w-full truncate rounded bg-[#071021]/90 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-tight text-white shadow sm:text-[11px]">
                  {player ? player.lastName : slotPos}
                </span>
                {(trouble || selected || isCreatorEditing) && (
                  <span
                    className={`mt-0.5 rounded px-1.5 text-[10px] font-black uppercase ${
                      trouble
                        ? "bg-[#DC2626] text-white"
                        : "bg-[#2563EB] text-white"
                    }`}
                  >
                    {trouble ?? slotPos}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Status / Swap Bar */}
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-sm" aria-live="polite">
          {selected ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                <strong className="text-[#FACC15] dark:text-[#FACC15] [html:not(.dark)_&]:text-[#0B1D3A]">
                  {playerName(selected)}
                </strong>{" "}
                selected — tap any player on the pitch or bench to swap.
              </p>
              <div className="flex gap-2">
                <Button kind="ghost" onClick={() => setSwapSourceId(null)} className="min-h-[38px] px-3 text-xs">
                  Cancel
                </Button>
                <Button kind="secondary" onClick={() => setSelectedPlayerId(selected.id)} className="min-h-[38px] px-3 text-xs">
                  Profile
                </Button>
              </div>
            </div>
          ) : missing.length > 0 ? (
            <p className="font-semibold text-[var(--danger)]">
              {missing.map(({ p, a }) => `${p!.lastName} cannot play (${a.detail}).`).join(" ")}
            </p>
          ) : stretched > 0 ? (
            <p className="text-[var(--warning)] font-semibold">
              {stretched} {stretched === 1 ? "player is" : "players are"} playing out of natural position.
            </p>
          ) : (
            <p className="text-[var(--muted)]">
              Drag &amp; drop or tap any two players to swap. All 11 starters fit cleanly.
            </p>
          )}
        </div>

        {/* Bench & Reserves Swap Panel */}
        <Panel className="px-4 py-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="display text-lg tracking-wide">SUBSTITUTES BENCH ({tactics.bench.length})</h2>
            <span className="text-xs font-semibold text-[var(--muted)]">Tap or drag to swap</span>
          </div>
          <ul className="grid gap-1 sm:grid-cols-2">
            {tactics.bench.map((id) => {
              const p = playersById.get(id);
              return p ? benchRow(p) : null;
            })}
          </ul>
          <More label="Reserves" note={`${reserves.length} players`} className="mt-2 border-t border-[var(--border)] pt-1">
            <ul className="grid gap-1 pb-1 sm:grid-cols-2">{reserves.map(benchRow)}</ul>
          </More>
        </Panel>
      </div>

      {/* RIGHT COLUMN: 5-Tab Tactical Command Center */}
      <Panel className="min-w-0 px-4 pb-5 pt-3 sm:px-5">
        <div
          role="tablist"
          aria-label="Tactical settings"
          className="flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-2.5"
        >
          {(
            [
              { id: "tactics", label: "Tactics" },
              { id: "mentality", label: "Mentality" },
              { id: "roles", label: "Roles" },
              { id: "creator", label: "Creator" },
              { id: "effectiveness", label: "Effect" },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setTab(item.id);
                  if (item.id !== "creator") setDraftCustom(null);
                }}
                className={`display min-h-[38px] flex-1 basis-[calc(20%-0.375rem)] rounded-xl px-2.5 py-2 text-center text-xs tracking-wide transition-colors -outline-offset-2 ${
                  active
                    ? "border-b-2 border-[#CA8A04] bg-[#FACC15] text-[#091326] shadow-sm"
                    : "bg-[var(--surface-2)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="pt-4">
          {/* TAB 1: VISUAL TACTICS 5 PHASE SELECTORS + CORE SHAPE */}
          {tab === "tactics" && (
            <div className="space-y-3">
              <StepperRow
                title="1. Building Play"
                options={BUILD_UP_PLAYS}
                value={tactics.buildUpPlay}
                meta={VISUAL_TACTICS_META.buildUpPlay}
                onChange={(buildUpPlay) => updateClubTacticsPatch({ buildUpPlay })}
              />
              <StepperRow
                title="2. Creating Attacks"
                options={ATTACK_CREATIONS}
                value={tactics.attackCreation}
                meta={VISUAL_TACTICS_META.attackCreation}
                onChange={(attackCreation) => updateClubTacticsPatch({ attackCreation })}
              />
              <StepperRow
                title="3. Area to Exploit"
                options={ATTACK_AREAS}
                value={tactics.attackArea}
                meta={VISUAL_TACTICS_META.attackArea}
                onChange={(attackArea) => updateClubTacticsPatch({ attackArea })}
              />
              <StepperRow
                title="4. Final Third"
                options={FINAL_THIRD_STYLES}
                value={tactics.finalThird}
                meta={VISUAL_TACTICS_META.finalThird}
                onChange={(finalThird) => updateClubTacticsPatch({ finalThird })}
              />
              <StepperRow
                title="5. Shooting"
                options={SHOOTING_POLICIES}
                value={tactics.shootingPolicy}
                meta={VISUAL_TACTICS_META.shootingPolicy}
                onChange={(shootingPolicy) => updateClubTacticsPatch({ shootingPolicy })}
              />

              <div className="space-y-3 border-t border-[var(--border)] pt-3">
                <div>
                  <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                    Pressing Intensity
                  </p>
                  <Choice
                    label="Pressing intensity"
                    value={tactics.pressing}
                    onChange={(pressing) => updateClubTacticsPatch({ pressing })}
                    options={PRESSING_LEVELS.map((p) => ({
                      id: p,
                      label: TACTICAL_TRADE_OFFS.pressing[p].label,
                    }))}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                      Tempo
                    </p>
                    <Choice
                      label="Tempo"
                      value={tactics.tempo}
                      onChange={(tempo) => updateClubTacticsPatch({ tempo })}
                      options={TEMPO_LEVELS.map((t) => ({
                        id: t,
                        label: TACTICAL_TRADE_OFFS.tempo[t].label.replace(" Tempo", ""),
                      }))}
                    />
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                      Defensive Line
                    </p>
                    <Choice
                      label="Defensive line"
                      value={tactics.defensiveLine}
                      onChange={(defensiveLine) => updateClubTacticsPatch({ defensiveLine })}
                      options={DEFENSIVE_LINES.map((d) => ({
                        id: d,
                        label: TACTICAL_TRADE_OFFS.defensiveLine[d].label.replace(" Line", ""),
                      }))}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MENTALITY CARDS + TEAM STYLE */}
          {tab === "mentality" && (
            <div className="space-y-5">
              <div className="space-y-2">
                {MENTALITIES.map((m: Mentality) => {
                  const info = TACTICAL_TRADE_OFFS.mentality[m];
                  const active = tactics.mentality === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateClubTacticsPatch({ mentality: m })}
                      className={`w-full rounded-xl border-2 px-4 py-3 text-left transition-all ${
                        active
                          ? "border-[#FACC15] bg-[#FACC15]/15 shadow-sm"
                          : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="display text-lg tracking-wide">{info.label}</span>
                        {active && (
                          <span className="display rounded-md bg-[#FACC15] px-2 py-0.5 text-[11px] text-[#091326]">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        <span className="font-semibold text-[var(--good)]">+ {info.upside}</span>
                        <span className="text-[var(--muted)]">− {info.downside}</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-[var(--border)] pt-4">
                <TeamStyle tactics={tactics} onPatch={updateClubTacticsPatch} />
              </div>
            </div>
          )}

          {/* TAB 3: PLAYER ROLES & SET PIECES */}
          {tab === "roles" && (
            <div className="space-y-5">
              {activeRolePlayer && (
                <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
                  <PlayerBust
                    playerId={activeRolePlayer.id}
                    primary={clubPrimary}
                    secondary={clubSecondary}
                    size={54}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="display truncate text-xl">{playerName(activeRolePlayer)}</p>
                    <p className="text-xs font-semibold text-[var(--muted)]">
                      {POSITION_NAMES[activeRolePlayer.positions.primary]} · OVR{" "}
                      {calculatePlayerOverall(activeRolePlayer)}
                    </p>
                  </div>
                </div>
              )}

              <PlayerJob
                players={tactics.lineup.map((id, i) => ({
                  id,
                  slot: slots[i],
                  label: `${playerName(playersById.get(id))}, ${POSITION_NAMES[slots[i]].toLowerCase()}`,
                }))}
                playerId={activeRolePlayerId}
                onPick={setRoleTargetId}
                tactics={tactics}
                onPatch={updateClubTacticsPatch}
              />

              <More
                label="Captain & Set Pieces"
                note={CORNER_LABELS[tactics.cornerRoutine ?? "mixed"]}
                className="border-t border-[var(--border)] pt-2"
              >
                <div className="space-y-3 pt-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                    Club Captain
                    <select
                      value={tactics.captainId ?? ""}
                      onChange={(e) => updateClubTacticsPatch({ captainId: e.target.value })}
                      className={fieldCls}
                    >
                      {starterOpts.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                    Penalty Taker
                    <select
                      value={tactics.setPieceTakers?.penalty ?? ""}
                      onChange={(e) => updateClubTacticsPatch({ setPieceTakers: { penalty: e.target.value } })}
                      className={fieldCls}
                    >
                      {starterOpts.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                    Free Kick Taker
                    <select
                      value={tactics.setPieceTakers?.freeKick ?? ""}
                      onChange={(e) => updateClubTacticsPatch({ setPieceTakers: { freeKick: e.target.value } })}
                      className={fieldCls}
                    >
                      {starterOpts.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                    Corner Taker
                    <select
                      value={tactics.setPieceTakers?.corners ?? ""}
                      onChange={(e) => updateClubTacticsPatch({ setPieceTakers: { corners: e.target.value } })}
                      className={fieldCls}
                    >
                      {starterOpts.map((o) => (
                        <option key={o.id} value={o.id}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                    Corner Routine
                    <select
                      value={tactics.cornerRoutine ?? "mixed"}
                      onChange={(e) => updateClubTacticsPatch({ cornerRoutine: e.target.value as CornerRoutine })}
                      className={fieldCls}
                    >
                      {CORNER_ROUTINES.map((r) => (
                        <option key={r} value={r}>{CORNER_LABELS[r]}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </More>
            </div>
          )}

          {/* TAB 4: FORMATION CREATOR */}
          {tab === "creator" && (
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[var(--muted)]">
                  Preset Formations
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {FORMATION_IDS.map((fId) => {
                    const active = !tactics.customFormation && !draftCustom && tactics.formation === fId;
                    return (
                      <button
                        key={fId}
                        type="button"
                        onClick={() => {
                          setDraftCustom(null);
                          setFormation(fId);
                        }}
                        className={`display min-h-[46px] rounded-xl border-2 px-3 text-base transition-colors ${
                          active
                            ? "border-[#FACC15] bg-[#FACC15] text-[#091326]"
                            : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--foreground)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        {fId}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="display text-lg">CUSTOM SHAPE EDITOR</h3>
                    <p className="text-xs text-[var(--muted)]">
                      Drag players on the pitch or nudge coordinates &amp; role slots to build your own shape.
                    </p>
                  </div>
                  {!draftCustom && (
                    <Button kind="secondary" onClick={startEditingCustom}>
                      EDIT CUSTOM SHAPE
                    </Button>
                  )}
                </div>

                {draftCustom && (
                  <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-3">
                    <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                      Formation Name
                      <input
                        type="text"
                        value={draftCustom.name}
                        onChange={(e) => setDraftCustom({ ...draftCustom, name: e.target.value })}
                        placeholder="e.g. 3-2-4-1 Box"
                        className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-bold text-[var(--foreground)]"
                      />
                    </label>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                        Selected Player Slot
                        <select
                          value={activeCreatorSlot}
                          onChange={(e) => setActiveCreatorSlot(Number(e.target.value))}
                          className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-bold text-[var(--foreground)]"
                        >
                          {draftCustom.slots.map((sl, i) => {
                            const p = playersById.get(tactics.lineup[i]);
                            return (
                              <option key={i} value={i}>
                                #{i + 1} {p ? p.lastName : "Slot"} ({sl})
                              </option>
                            );
                          })}
                        </select>
                      </label>

                      <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                        Slot Position
                        <select
                          disabled={activeCreatorSlot === 0}
                          value={draftCustom.slots[activeCreatorSlot] ?? "CM"}
                          onChange={(e) => updateDraftSlotPos(activeCreatorSlot, e.target.value as Position)}
                          className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-bold text-[var(--foreground)] disabled:opacity-50"
                        >
                          {activeCreatorSlot === 0 ? (
                            <option value="GK">GK</option>
                          ) : (
                            OUTFIELD_POSITIONS.map((pos) => (
                              <option key={pos} value={pos}>
                                {pos} — {POSITION_NAMES[pos]}
                              </option>
                            ))
                          )}
                        </select>
                      </label>
                    </div>

                    {/* Nudge Controls */}
                    {activeCreatorSlot !== 0 && (
                      <div>
                        <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                          Nudge Position (Depth {draftCustom.coords[activeCreatorSlot]?.x ?? 50} · Width{" "}
                          {draftCustom.coords[activeCreatorSlot]?.y ?? 50})
                        </p>
                        <div className="grid grid-cols-4 gap-2">
                          <Button
                            kind="ghost"
                            onClick={() => {
                              const c = draftCustom.coords[activeCreatorSlot];
                              if (c) updateDraftCoord(activeCreatorSlot, c.x + 4, c.y);
                            }}
                            className="min-h-[40px] px-2 text-xs"
                          >
                            ▲ FWD
                          </Button>
                          <Button
                            kind="ghost"
                            onClick={() => {
                              const c = draftCustom.coords[activeCreatorSlot];
                              if (c) updateDraftCoord(activeCreatorSlot, c.x - 4, c.y);
                            }}
                            className="min-h-[40px] px-2 text-xs"
                          >
                            ▼ BACK
                          </Button>
                          <Button
                            kind="ghost"
                            onClick={() => {
                              const c = draftCustom.coords[activeCreatorSlot];
                              if (c) updateDraftCoord(activeCreatorSlot, c.x, c.y - 5);
                            }}
                            className="min-h-[40px] px-2 text-xs"
                          >
                            ◀ LEFT
                          </Button>
                          <Button
                            kind="ghost"
                            onClick={() => {
                              const c = draftCustom.coords[activeCreatorSlot];
                              if (c) updateDraftCoord(activeCreatorSlot, c.x, c.y + 5);
                            }}
                            className="min-h-[40px] px-2 text-xs"
                          >
                            ▶ RIGHT
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        kind="primary"
                        className="flex-1"
                        onClick={() => {
                          const saved: CustomFormation = {
                            name: draftCustom.name.trim() || `${tactics.formation} Custom`,
                            slots: [...draftCustom.slots],
                            coords: draftCustom.coords.map((c) => ({ x: c.x, y: c.y })),
                          };
                          updateClubTacticsPatch({ customFormation: saved });
                          setDraftCustom(null);
                          setToast(`Saved custom formation "${saved.name}".`);
                        }}
                      >
                        SAVE CUSTOM FORMATION
                      </Button>
                      <Button
                        kind="ghost"
                        onClick={() => {
                          setDraftCustom(null);
                          updateClubTacticsPatch({ customFormation: null });
                          setToast(`Reset to ${tactics.formation} preset.`);
                        }}
                      >
                        RESET
                      </Button>
                    </div>
                  </div>
                )}

                {!draftCustom && tactics.customFormation && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--surface)] px-3 py-2 text-xs">
                    <span>
                      Active custom shape: <strong>{tactics.customFormation.name}</strong>
                    </span>
                    <Button
                      kind="ghost"
                      className="min-h-[36px] px-3 text-xs"
                      onClick={() => {
                        updateClubTacticsPatch({ customFormation: null });
                        setToast(`Reverted to ${tactics.formation} preset.`);
                      }}
                    >
                      Clear Custom
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: TACTICAL EFFECTIVENESS */}
          {tab === "effectiveness" && (
            <div className="space-y-5">
              <div className="flex flex-col items-center gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 sm:flex-row">
                <ScoreRing score={effectiveness.overall} />
                <div className="min-w-0 flex-1 text-center sm:text-left">
                  <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--muted)]">
                    TACTICAL EFFECTIVENESS
                  </p>
                  <h3 className="display mt-1 text-2xl">
                    {effectiveness.overall >= 78
                      ? "TITLE-CALIBRE SETUP"
                      : effectiveness.overall >= 65
                        ? "SOLID MATCHDAY PLAN"
                        : "NEEDS TACTICAL BALANCE"}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    Calculated live from your 5 tactical phases, mentality, squad fit, and formation familiarity.
                  </p>
                </div>
              </div>

              {/* 5 Axis Bars */}
              <div className="space-y-3">
                {(
                  [
                    ["Build-Up Control", effectiveness.axes.buildUp],
                    ["Chance Creation", effectiveness.axes.creation],
                    ["Defensive Solidity", effectiveness.axes.defense],
                    ["Pressing & Intensity", effectiveness.axes.intensity],
                    ["Squad Fit", effectiveness.axes.squadFit],
                  ] as const
                ).map(([label, val]) => (
                  <div key={label}>
                    <div className="mb-1 flex items-center justify-between text-xs font-bold">
                      <span>{label}</span>
                      <span className="tabular-nums">{val}/100</span>
                    </div>
                    <HairlineMeter value={val} tone="auto" />
                  </div>
                ))}
              </div>

              {/* Strengths & Risks */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 p-3.5">
                  <p className="display text-sm tracking-wider text-[var(--good)]">STRENGTHS</p>
                  <ul className="mt-2 space-y-1.5 text-xs font-semibold">
                    {effectiveness.strengths.map((s) => (
                      <li key={s} className="flex gap-1.5">
                        <span className="text-[var(--good)]">✓</span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3.5">
                  <p className="display text-sm tracking-wider text-[var(--warning)]">RISKS</p>
                  <ul className="mt-2 space-y-1.5 text-xs font-semibold">
                    {effectiveness.risks.map((r) => (
                      <li key={r} className="flex gap-1.5">
                        <span className="text-[var(--warning)]">!</span>
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
