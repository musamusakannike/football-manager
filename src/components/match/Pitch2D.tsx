"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  FORMATIONS,
  type LiveMatchSession,
  type LiveTeamState,
  type MatchEvent,
  type PitchPoint,
  type Player,
} from "@/engine";

export interface PitchOverlayBanner {
  kind: "goal" | "card" | "sub" | "var" | "injury";
  title: string;
  subtitle: string;
  accent?: string;
}

interface Pitch2DProps {
  session: LiveMatchSession;
  playersById: ReadonlyMap<string, Player>;
  activeHighlight: MatchEvent | null;
  highlightStepIndex: number;
  highlightProgress: number; // 0..1 within current step
  overlayBanner?: PitchOverlayBanner | null;
  mode?: "live" | "lineup";
  compact?: boolean;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [120, 120, 120];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function colorDistance(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function contrastText(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma > 155 ? "#0B0E14" : "#F8FAFC";
}

function resolveKitColors(home: LiveTeamState, away: LiveTeamState) {
  const homePrimary = home.colors?.primary ?? "#10B981";
  const homeSecondary = home.colors?.secondary ?? "#FFFFFF";
  let awayPrimary = away.colors?.primary ?? "#3B82F6";
  let awaySecondary = away.colors?.secondary ?? "#FFFFFF";

  // Prevent kit clash on the pitch
  if (colorDistance(homePrimary, awayPrimary) < 110) {
    if (colorDistance(homePrimary, awaySecondary) >= 110) {
      [awayPrimary, awaySecondary] = [awaySecondary, awayPrimary];
    } else {
      awayPrimary = contrastText(homePrimary) === "#0B0E14" ? "#1E293B" : "#F1F5F9";
      awaySecondary = homePrimary;
    }
  }

  return {
    homePrimary,
    homeSecondary,
    awayPrimary,
    awaySecondary,
  };
}

function computeTeamPlayerPositions(
  team: LiveTeamState,
  side: "home" | "away",
  ball: PitchPoint,
  inPossession: boolean,
  mode: "live" | "lineup",
): Array<{ playerId: string; num: number; x: number; y: number; isGk: boolean }> {
  const def = FORMATIONS[team.tactics.formation];
  const coords = def.coords;
  const lineShift =
    team.tactics.defensiveLine === "high" ? 5.5 : team.tactics.defensiveLine === "deep" ? -5.5 : 0;
  const widthScale =
    team.tactics.width === "wide" ? 1.1 : team.tactics.width === "narrow" ? 0.86 : 1.0;
  const mentalityShift =
    team.tactics.mentality === "very_attacking"
      ? 6
      : team.tactics.mentality === "attacking"
        ? 3
        : team.tactics.mentality === "defensive"
          ? -3
          : team.tactics.mentality === "very_defensive"
            ? -6
            : 0;

  const result: Array<{ playerId: string; num: number; x: number; y: number; isGk: boolean }> = [];

  for (let i = 0; i < team.onPitchIds.length; i++) {
    const pid = team.onPitchIds[i];
    if (team.sentOffIds.includes(pid) || team.injuredIds.includes(pid)) continue;
    const base = coords[i] ?? { x: 50, y: 50 };
    const isGk = i === 0;

    if (mode === "lineup") {
      // Static mirrored half-field lineup layout
      const rx = isGk ? 6 : 8 + base.x * 0.44;
      const x = side === "home" ? rx : 100 - rx;
      const y = side === "home" ? base.y : 100 - base.y;
      result.push({ playerId: pid, num: i + 1, x, y, isGk });
      continue;
    }

    // Dynamic formation shift with ball & tactics
    const ballRelX = side === "home" ? ball.x : 100 - ball.x;
    const ballRelY = side === "home" ? ball.y : 100 - ball.y;

    let relX = base.x;
    let relY = 50 + (base.y - 50) * widthScale;

    if (isGk) {
      relX = Math.max(4, Math.min(16, 6 + (ballRelX - 50) * 0.1 + (lineShift > 0 ? 2 : 0)));
      relY = 50 + (ballRelY - 50) * 0.14;
    } else {
      const possPush = inPossession ? 5.5 : -4.5;
      const ballPullX = (ballRelX - 50) * 0.34;
      const ballPullY = (ballRelY - 50) * 0.22;
      relX = Math.max(10, Math.min(93, base.x + ballPullX + lineShift + mentalityShift + possPush));
      relY = Math.max(7, Math.min(93, relY + ballPullY));
    }

    const x = side === "home" ? relX : 100 - relX;
    const y = side === "home" ? relY : 100 - relY;
    result.push({ playerId: pid, num: i + 1, x, y, isGk });
  }

  return result;
}

export function Pitch2D({
  session,
  playersById,
  activeHighlight,
  highlightStepIndex,
  highlightProgress,
  overlayBanner,
  mode = "live",
  compact = false,
}: Pitch2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedPlayersRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const smoothedBallRef = useRef<{ x: number; y: number }>({ x: 50, y: 50 });

  const kits = useMemo(
    () => resolveKitColors(session.home, session.away),
    [session.home, session.away],
  );

  // Compute target ball & actor coordinates from real engine state / active highlight sequence
  const { targetBall, activeActorId, targetActorId, currentStep } = useMemo(() => {
    if (mode === "lineup") {
      return {
        targetBall: { x: 50, y: 50 },
        activeActorId: undefined,
        targetActorId: undefined,
        currentStep: null,
      };
    }

    const seq = activeHighlight?.sequence;
    if (seq && seq.length > 0) {
      const step = seq[Math.min(seq.length - 1, Math.max(0, highlightStepIndex))];
      const t = Math.max(0, Math.min(1, highlightProgress));
      // Ease out cubic for smooth ball motion
      const eased = 1 - Math.pow(1 - t, 2.2);
      const bx = step.from.x + (step.to.x - step.from.x) * eased;
      const by = step.from.y + (step.to.y - step.from.y) * eased;
      return {
        targetBall: { x: bx, y: by },
        activeActorId: step.playerId,
        targetActorId: step.targetPlayerId,
        currentStep: step,
      };
    }

    return {
      targetBall: session.ballCoord,
      activeActorId: undefined,
      targetActorId: undefined,
      currentStep: null,
    };
  }, [activeHighlight, highlightStepIndex, highlightProgress, mode, session.ballCoord]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const logicalW = 760;
    const logicalH = 470;
    if (canvas.width !== logicalW * dpr || canvas.height !== logicalH * dpr) {
      canvas.width = logicalW * dpr;
      canvas.height = logicalH * dpr;
    }

    const padX = 28;
    const padY = 20;
    const pitchW = logicalW - padX * 2;
    const pitchH = logicalH - padY * 2;
    const px = (x: number) => padX + (x / 100) * pitchW;
    const py = (y: number) => padY + (y / 100) * pitchH;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const lerpFactor = reducedMotion || mode === "lineup" ? 1 : 0.34;

    // 1. Background stadium apron & mowed pitch stripes
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#0D1512";
    ctx.fillRect(0, 0, logicalW, logicalH);

    const stripes = 12;
    const stripeW = pitchW / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#185936" : "#1D663E";
      ctx.fillRect(padX + i * stripeW, padY, stripeW + 0.5, pitchH);
    }

    // Subtle rain streaks if rainy/snowy
    if (session.environment.weather === "rain" || session.environment.weather === "snow") {
      ctx.strokeStyle =
        session.environment.weather === "snow"
          ? "rgba(255,255,255,0.16)"
          : "rgba(186,230,253,0.12)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 28; i++) {
        const rx = ((i * 73 + session.minute * 19) % logicalW);
        const ry = ((i * 41 + Math.round(highlightProgress * 60)) % logicalH);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 11);
        ctx.stroke();
      }
    }

    // 2. Crisp pitch lines
    ctx.strokeStyle = "rgba(241, 245, 249, 0.72)";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(padX, padY, pitchW, pitchH);

    // Halfway line & center circle
    ctx.beginPath();
    ctx.moveTo(px(50), padY);
    ctx.lineTo(px(50), padY + pitchH);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px(50), py(50), pitchH * 0.145, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(241, 245, 249, 0.85)";
    ctx.beginPath();
    ctx.arc(px(50), py(50), 3, 0, Math.PI * 2);
    ctx.fill();

    // Penalty boxes & 6-yard boxes & goals
    const penW = pitchW * 0.16;
    const penH = pitchH * 0.56;
    const sixW = pitchW * 0.055;
    const sixH = pitchH * 0.26;
    const goalW = 11;
    const goalH = pitchH * 0.14;

    // Left (Home)
    ctx.strokeRect(padX, py(50) - penH / 2, penW, penH);
    ctx.strokeRect(padX, py(50) - sixH / 2, sixW, sixH);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(padX - goalW, py(50) - goalH / 2, goalW, goalH);
    ctx.strokeRect(padX - goalW, py(50) - goalH / 2, goalW, goalH);
    ctx.beginPath();
    ctx.arc(px(11), py(50), 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px(11), py(50), pitchH * 0.12, -0.66, 0.66);
    ctx.stroke();

    // Right (Away)
    ctx.strokeRect(padX + pitchW - penW, py(50) - penH / 2, penW, penH);
    ctx.strokeRect(padX + pitchW - sixW, py(50) - sixH / 2, sixW, sixH);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(padX + pitchW, py(50) - goalH / 2, goalW, goalH);
    ctx.strokeRect(padX + pitchW, py(50) - goalH / 2, goalW, goalH);
    ctx.beginPath();
    ctx.arc(px(89), py(50), 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px(89), py(50), pitchH * 0.12, Math.PI - 0.66, Math.PI + 0.66);
    ctx.stroke();

    // Club side watermarks
    ctx.font = "700 10px ui-monospace, SFMono-Regular, monospace";
    ctx.fillStyle = "rgba(255,255,255,0.38)";
    ctx.textAlign = "left";
    ctx.fillText(session.home.shortName ?? session.home.clubName.slice(0, 3).toUpperCase(), padX + 8, padY + 14);
    ctx.textAlign = "right";
    ctx.fillText(session.away.shortName ?? session.away.clubName.slice(0, 3).toUpperCase(), padX + pitchW - 8, padY + 14);

    // 3. Highlight pass/shot trajectory trail
    if (currentStep && mode === "live") {
      ctx.save();
      ctx.setLineDash(
        currentStep.action === "shot" || currentStep.action === "header" || currentStep.action === "penalty"
          ? []
          : [5, 4],
      );
      ctx.strokeStyle =
        currentStep.action === "goal" || currentStep.action === "shot" || currentStep.action === "penalty"
          ? "rgba(0, 229, 160, 0.85)"
          : "rgba(248, 250, 252, 0.55)";
      ctx.lineWidth = currentStep.action === "shot" || currentStep.action === "goal" ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(px(currentStep.from.x), py(currentStep.from.y));
      ctx.lineTo(px(targetBall.x), py(targetBall.y));
      ctx.stroke();
      ctx.restore();
    }

    // 4. Compute & draw 22 players
    const homePoss = session.possessionSide === "home";
    const homePlayers = computeTeamPlayerPositions(session.home, "home", targetBall, homePoss, mode);
    const awayPlayers = computeTeamPlayerPositions(session.away, "away", targetBall, !homePoss, mode);

    const drawTeam = (
      list: ReturnType<typeof computeTeamPlayerPositions>,
      team: LiveTeamState,
      fillHex: string,
      ringHex: string,
      gkHex: string,
    ) => {
      for (const item of list) {
        let tx = item.x;
        let ty = item.y;

        // Pin active highlight actors directly to real engine step coordinates!
        if (currentStep && mode === "live") {
          if (item.playerId === activeActorId) {
            if (currentStep.action === "carry") {
              tx = targetBall.x;
              ty = targetBall.y;
            } else if (currentStep.action === "save") {
              tx = currentStep.from.x;
              ty = currentStep.from.y;
            } else {
              tx = currentStep.from.x;
              ty = currentStep.from.y;
            }
          } else if (item.playerId === targetActorId) {
            tx = currentStep.to.x;
            ty = currentStep.to.y;
          }
        }

        const prev = smoothedPlayersRef.current.get(item.playerId) ?? { x: tx, y: ty };
        const nx = prev.x + (tx - prev.x) * lerpFactor;
        const ny = prev.y + (ty - prev.y) * lerpFactor;
        smoothedPlayersRef.current.set(item.playerId, { x: nx, y: ny });

        const cx = px(nx);
        const cy = py(ny);
        const r = mode === "lineup" ? 12.5 : 11.5;
        const isHighlighted = item.playerId === activeActorId || item.playerId === targetActorId;
        const bodyColor = item.isGk ? gkHex : fillHex;

        // Active actor spotlight ring
        if (isHighlighted && mode === "live") {
          ctx.beginPath();
          ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(0, 229, 160, 0.9)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Subtle drop shadow
        ctx.beginPath();
        ctx.arc(cx, cy + 2.2, r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
        ctx.fill();

        // Player disc
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = bodyColor;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = item.isGk ? "#0B0E14" : ringHex;
        ctx.stroke();

        // Stamina arc (when fitness < 72%)
        const fit = team.fitnessByPlayerId[item.playerId] ?? 100;
        if (mode === "live" && fit < 72) {
          ctx.beginPath();
          ctx.arc(cx, cy, r + 2.2, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * fit) / 100);
          ctx.strokeStyle = fit < 58 ? "#F43F5E" : "#F59E0B";
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        // Yellow card dot
        if ((team.yellowCardsByPlayerId[item.playerId] ?? 0) === 1) {
          ctx.fillStyle = "#FACC15";
          ctx.fillRect(cx + r - 4, cy - r - 2, 5.5, 7.5);
        }

        // Jersey number
        ctx.fillStyle = contrastText(bodyColor);
        ctx.font = "700 10px ui-monospace, SFMono-Regular, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(item.num), cx, cy + 0.5);

        // Nameplate for lineup mode or active highlight actors
        if (mode === "lineup" || isHighlighted) {
          const p = playersById.get(item.playerId);
          const label = p ? p.lastName.slice(0, 11) : "";
          if (label) {
            ctx.font = "600 9.5px system-ui, -apple-system, sans-serif";
            const textW = ctx.measureText(label).width;
            ctx.fillStyle = "rgba(11, 14, 20, 0.82)";
            ctx.fillRect(cx - textW / 2 - 4, cy + r + 3, textW + 8, 13);
            ctx.fillStyle = "#F8FAFC";
            ctx.fillText(label, cx, cy + r + 9.5);
          }
        }
      }
    };

    drawTeam(homePlayers, session.home, kits.homePrimary, kits.homeSecondary, "#FACC15");
    drawTeam(awayPlayers, session.away, kits.awayPrimary, kits.awaySecondary, "#38BDF8");

    // 5. Ball with soft shadow
    const prevBall = smoothedBallRef.current;
    const bx = prevBall.x + (targetBall.x - prevBall.x) * (currentStep ? 0.65 : lerpFactor);
    const by = prevBall.y + (targetBall.y - prevBall.y) * (currentStep ? 0.65 : lerpFactor);
    smoothedBallRef.current = { x: bx, y: by };

    const ballX = px(bx);
    const ballY = py(by);

    // Ball loft effect during passes/crosses/shots
    const loft =
      currentStep &&
      (currentStep.action === "cross" || currentStep.action === "corner" || currentStep.action === "shot")
        ? Math.sin(highlightProgress * Math.PI) * 5
        : 0;

    ctx.beginPath();
    ctx.arc(ballX, ballY + 2.5, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(ballX, ballY - loft, 5.2 + loft * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#0B0E14";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Step caption pill inside bottom of pitch during live highlight
    if (currentStep?.label && mode === "live") {
      ctx.font = "700 11px ui-monospace, SFMono-Regular, monospace";
      const tw = ctx.measureText(currentStep.label).width;
      const boxW = tw + 20;
      ctx.fillStyle = "rgba(11, 14, 20, 0.88)";
      ctx.fillRect(logicalW / 2 - boxW / 2, logicalH - 28, boxW, 22);
      ctx.strokeStyle = "rgba(0, 229, 160, 0.55)";
      ctx.lineWidth = 1;
      ctx.strokeRect(logicalW / 2 - boxW / 2, logicalH - 28, boxW, 22);
      ctx.fillStyle = "#F8FAFC";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(currentStep.label, logicalW / 2, logicalH - 17);
    }

    ctx.restore();
  }, [
    session,
    playersById,
    kits,
    targetBall,
    activeActorId,
    targetActorId,
    currentStep,
    highlightProgress,
    mode,
  ]);

  return (
    <div className="relative w-full max-w-full min-w-0 overflow-hidden border border-[var(--border)] bg-[#0D1512]">
      <canvas
        ref={canvasRef}
        aria-label={`2D football pitch showing ${session.home.clubName} versus ${session.away.clubName}`}
        className={`block h-auto w-full max-w-full ${compact ? "aspect-[16/10]" : "aspect-[760/470]"}`}
      />

      {/* Broadcast Event Overlay (Goal / Card / Sub / VAR / Injury) */}
      {overlayBanner && (
        <div
          role="status"
          aria-live="assertive"
          className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-3 border-l-4 bg-[#0B0E14]/92 px-3.5 py-2.5 text-white shadow-lg sm:inset-x-6 sm:top-4"
          style={{
            borderLeftColor:
              overlayBanner.kind === "goal"
                ? overlayBanner.accent ?? "#00E5A0"
                : overlayBanner.kind === "card"
                  ? "#F43F5E"
                  : overlayBanner.kind === "var"
                    ? "#F59E0B"
                    : overlayBanner.kind === "injury"
                      ? "#FB7185"
                      : "#38BDF8",
          }}
        >
          <div className="min-w-0">
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#00E5A0]">
              {overlayBanner.kind === "goal"
                ? "GOAL SCORED"
                : overlayBanner.kind === "card"
                  ? "DISCIPLINARY"
                  : overlayBanner.kind === "sub"
                    ? "SUBSTITUTION"
                    : overlayBanner.kind === "var"
                      ? "VAR REVIEW"
                      : "MEDICAL ALERT"}
            </p>
            <p className="truncate text-sm font-extrabold tracking-tight sm:text-base">
              {overlayBanner.title}
            </p>
            <p className="truncate text-xs text-slate-300">{overlayBanner.subtitle}</p>
          </div>
        </div>
      )}
    </div>
  );
}
