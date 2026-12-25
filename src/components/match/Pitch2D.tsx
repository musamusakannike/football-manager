"use client";

import { useEffect, useRef, type ReactNode } from "react";
import {
  FORMATIONS,
  PLAYER_ROLES,
  hashString,
  type HighlightStep,
  type LiveMatchSession,
  type LiveTeamState,
  type MatchEvent,
  type PitchPoint,
  type Player,
} from "@/engine";

interface Pitch2DProps {
  session: LiveMatchSession;
  playersById: ReadonlyMap<string, Player>;
  /** The move being shown. Null means open play. */
  highlight?: MatchEvent | null;
  /** Playback speed of the highlight. */
  rate?: number;
  onHighlightEnd?: () => void;
  mode?: "live" | "lineup";
  /** Banners shown over the pitch. */
  children?: ReactNode;
}

interface Token {
  playerId: string;
  num: number;
  x: number;
  y: number;
  isGk: boolean;
  pinned?: boolean;
}

const GK_HOME = "#FACC15";
const GK_AWAY = "#38BDF8";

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
  return 0.299 * r + 0.587 * g + 0.114 * b > 155 ? "#0B0E14" : "#F8FAFC";
}

/** The away side changes shirts when both would look the same. */
function resolveKitColors(home: LiveTeamState, away: LiveTeamState) {
  const homePrimary = home.colors?.primary ?? "#10B981";
  const homeSecondary = home.colors?.secondary ?? "#FFFFFF";
  let awayPrimary = away.colors?.primary ?? "#3B82F6";
  let awaySecondary = away.colors?.secondary ?? "#FFFFFF";
  if (colorDistance(homePrimary, awayPrimary) < 110) {
    if (colorDistance(homePrimary, awaySecondary) >= 110) {
      [awayPrimary, awaySecondary] = [awaySecondary, awayPrimary];
    } else {
      awayPrimary = contrastText(homePrimary) === "#0B0E14" ? "#1E293B" : "#F1F5F9";
      awaySecondary = homePrimary;
    }
  }
  return { homePrimary, homeSecondary, awayPrimary, awaySecondary };
}

const MENTALITY_SHIFT = {
  very_attacking: 6,
  attacking: 3,
  balanced: 0,
  defensive: -3,
  very_defensive: -6,
} as const;

/** Where each player stands for the current shape, tactics, and ball position. */
function teamTokens(
  team: LiveTeamState,
  side: "home" | "away",
  ball: PitchPoint,
  inPossession: boolean,
  mode: "live" | "lineup",
  shootout: boolean,
): Token[] {
  const coords = FORMATIONS[team.tactics.formation].coords;
  const lineShift =
    team.tactics.defensiveLine === "high" ? 5.5 : team.tactics.defensiveLine === "deep" ? -5.5 : 0;
  const widthScale = team.tactics.width === "wide" ? 1.1 : team.tactics.width === "narrow" ? 0.86 : 1;
  const push = MENTALITY_SHIFT[team.tactics.mentality] + (inPossession ? 5.5 : -4.5);
  const tokens: Token[] = [];

  team.onPitchIds.forEach((playerId, i) => {
    if (team.sentOffIds.includes(playerId) || team.injuredIds.includes(playerId)) return;
    const base = coords[i] ?? { x: 50, y: 50 };
    const isGk = i === 0;
    const num = i + 1;

    if (shootout) {
      // Everyone waits on halfway. All kicks are taken at the right-hand goal.
      const x = isGk ? (side === "home" ? 80 : 97.5) : side === "home" ? 46 : 52;
      const y = isGk ? (side === "home" ? 14 : 50) : 14 + i * 6.6;
      tokens.push({ playerId, num, x, y, isGk });
      return;
    }

    if (mode === "lineup") {
      const rx = isGk ? 5 : 7 + base.x * 0.45;
      tokens.push({
        playerId,
        num,
        x: side === "home" ? rx : 100 - rx,
        y: side === "home" ? base.y : 100 - base.y,
        isGk,
      });
      return;
    }

    const ballX = side === "home" ? ball.x : 100 - ball.x;
    const ballY = side === "home" ? ball.y : 100 - ball.y;
    const roleDef = PLAYER_ROLES[team.tactics.playerRoles?.[playerId] ?? "default"];
    const inwardDir = base.y < 50 ? 1 : base.y > 50 ? -1 : 0;
    let x = base.x;
    let y = 50 + (base.y - 50) * widthScale;
    if (isGk) {
      x = Math.max(3.5, Math.min(16, 6 + (ballX - 50) * 0.1 + (lineShift > 0 ? 2 : 0) + (roleDef?.dx ?? 0) * 0.5));
      y = 50 + (ballY - 50) * 0.14;
    } else {
      x = Math.max(9, Math.min(94, base.x + (ballX - 50) * 0.34 + lineShift + push + (roleDef?.dx ?? 0) * 0.65));
      y = Math.max(6, Math.min(94, y + (ballY - 50) * 0.22 + inwardDir * (roleDef?.inward ?? 0) * 0.65));
    }
    tokens.push({
      playerId,
      num,
      x: side === "home" ? x : 100 - x,
      y: side === "home" ? y : 100 - y,
      isGk,
    });
  });
  return tokens;
}

/** Nudges players apart so two shirts never sit on top of each other. */
function separate(tokens: Token[], minX: number, minY: number): void {
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < tokens.length; i++) {
      for (let j = i + 1; j < tokens.length; j++) {
        const a = tokens[i];
        const b = tokens[j];
        const dx = (b.x - a.x) / minX;
        const dy = (b.y - a.y) / minY;
        const d = Math.hypot(dx, dy);
        if (d >= 1) continue;
        const ux = d > 0.01 ? dx / d : 0;
        const uy = d > 0.01 ? dy / d : 1;
        const gap = (1 - d) / (a.pinned || b.pinned ? 1 : 2);
        if (!a.pinned) {
          a.x -= ux * gap * minX;
          a.y -= uy * gap * minY;
        }
        if (!b.pinned) {
          b.x += ux * gap * minX;
          b.y += uy * gap * minY;
        }
      }
    }
  }
}

const SHOT_ACTIONS = new Set(["shot", "header", "penalty", "goal", "woodwork", "own_goal"]);

interface View {
  w: number;
  h: number;
  padX: number;
  padY: number;
}

/** Turf, lines, goals, and crowd. Drawn once per size and reused every frame. */
function paintStadium(session: LiveMatchSession, view: View, dpr: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = view.w * dpr;
  canvas.height = view.h * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.scale(dpr, dpr);
  const { w, h, padX, padY } = view;
  const pw = w - padX * 2;
  const ph = h - padY * 2;
  const px = (x: number) => padX + (x / 100) * pw;
  const py = (y: number) => padY + (y / 100) * ph;
  const { weather, attendance, capacity } = session.environment;

  ctx.fillStyle = "#0D1218";
  ctx.fillRect(0, 0, w, h);

  // Crowd: fuller stands for bigger gates, mostly in home colours with an away corner.
  const homeCol = session.home.colors?.primary ?? "#10B981";
  const awayCol = session.away.colors?.primary ?? "#3B82F6";
  const full = Math.max(0.25, Math.min(1, attendance / Math.max(1, capacity)));
  const seat = 5;
  for (let y = 2; y < h; y += seat) {
    for (let x = 2; x < w; x += seat) {
      if (x > padX - 9 && x < w - padX + 5 && y > padY - 9 && y < h - padY + 5) continue;
      const n = hashString(`${x}:${y}`);
      if ((n % 100) / 100 > full) continue;
      const awayEnd = x > w * 0.8 && y < padY;
      const pick = (n >>> 7) % 5;
      ctx.globalAlpha = pick < 2 ? 0.8 : 0.3;
      ctx.fillStyle = pick < 2 ? (awayEnd ? awayCol : homeCol) : "#94A3B8";
      ctx.fillRect(x, y, 2.6, 2.6);
    }
  }
  ctx.globalAlpha = 1;

  // Turf
  const [dark, light] =
    weather === "rain" ? ["#124A2D", "#175536"] : weather === "snow" ? ["#4E7A61", "#5B8870"] : ["#17573A", "#1E6645"];
  ctx.fillStyle = dark;
  ctx.fillRect(padX - 6, padY - 6, pw + 12, ph + 12);
  const stripe = pw / 12;
  ctx.fillStyle = light;
  for (let i = 1; i < 12; i += 2) ctx.fillRect(padX + i * stripe, padY - 6, stripe + 0.5, ph + 12);

  // Lines
  ctx.strokeStyle = "rgba(241,245,249,0.78)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(padX, padY, pw, ph);
  ctx.beginPath();
  ctx.moveTo(px(50), padY);
  ctx.lineTo(px(50), padY + ph);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px(50), py(50), ph * 0.145, 0, Math.PI * 2);
  ctx.stroke();

  const penW = pw * 0.16;
  const penH = ph * 0.56;
  const sixW = pw * 0.055;
  const sixH = ph * 0.26;
  const goalH = ph * 0.14;
  for (const left of [true, false]) {
    const edge = left ? padX : padX + pw;
    const dir = left ? 1 : -1;
    ctx.strokeRect(left ? edge : edge - penW, py(50) - penH / 2, penW, penH);
    ctx.strokeRect(left ? edge : edge - sixW, py(50) - sixH / 2, sixW, sixH);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(left ? edge - 9 : edge, py(50) - goalH / 2, 9, goalH);
    ctx.strokeRect(left ? edge - 9 : edge, py(50) - goalH / 2, 9, goalH);
    ctx.fillStyle = "rgba(241,245,249,0.9)";
    ctx.beginPath();
    ctx.arc(edge + dir * pw * 0.11, py(50), 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(edge + dir * pw * 0.11, py(50), ph * 0.12, left ? -0.66 : Math.PI - 0.66, left ? 0.66 : Math.PI + 0.66);
    ctx.stroke();
  }
  return canvas;
}

export function Pitch2D(props: Pitch2DProps) {
  const { session, highlight = null, mode = "live", children } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latest = useRef(props);
  const wake = useRef<() => void>(() => {});

  // The canvas animates itself. React only hands it new match state, so the rest of the screen
  // does not re-render sixty times a second.
  useEffect(() => {
    latest.current = props;
    wake.current();
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pos = new Map<string, PitchPoint>();
    let ball: PitchPoint = { x: 50, y: 50 };
    let cam = { x: 50, y: 50, zoom: 1 };
    let view: View = { w: 0, h: 0, padX: 0, padY: 0 };
    let stadium: HTMLCanvasElement | null = null;
    let raf = 0;
    let last = 0;
    let playing: MatchEvent | null = null;
    let stepIndex = 0;
    let stepStart = 0;

    const resize = () => {
      const cssW = canvas.clientWidth;
      if (cssW === 0) return;
      // A smaller logical pitch on phones keeps shirts and numbers readable.
      const w = Math.round(Math.max(430, Math.min(860, cssW * 1.12)));
      const h = Math.round(w * 0.62);
      if (view.w === w) return;
      view = { w, h, padX: 22, padY: 18 };
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      stadium = null;
    };

    const frame = (now: number) => {
      raf = 0;
      const { session: s, playersById, highlight: hl, rate = 1, onHighlightEnd, mode: m = "live" } = latest.current;
      if (view.w === 0) return;
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;

      // 1. Which part of the move are we on?
      if ((hl ?? null) !== playing) {
        playing = hl ?? null;
        stepIndex = 0;
        stepStart = now;
      }
      const sequence = playing?.sequence;
      let step: HighlightStep | null = null;
      let t = 0;
      if (sequence && sequence.length > 0) {
        step = sequence[Math.min(stepIndex, sequence.length - 1)];
        const duration = Math.max(200, step.durationMs / rate);
        t = Math.min(1, (now - stepStart) / duration);
        if (t >= 1) {
          if (stepIndex + 1 < sequence.length) {
            stepIndex += 1;
            stepStart = now;
            step = sequence[stepIndex];
            t = 0;
          } else {
            playing = null;
            step = null;
            // Mark as consumed before React clears the prop.
            latest.current = { ...latest.current, highlight: null };
            onHighlightEnd?.();
          }
        }
        if (reduced && step) t = 1;
      }

      // 2. Targets
      const eased = 1 - Math.pow(1 - t, 2.2);
      const ballTarget = step
        ? {
            x: step.from.x + (step.to.x - step.from.x) * eased,
            y: step.from.y + (step.to.y - step.from.y) * eased,
          }
        : m === "lineup"
          ? { x: 50, y: 50 }
          : s.ballCoord;
      const shootout = m === "live" && s.status === "penalties";
      const inPoss = step?.side ?? s.possessionSide;
      const home = teamTokens(s.home, "home", ballTarget, inPoss === "home", m, shootout);
      const away = teamTokens(s.away, "away", ballTarget, inPoss === "away", m, shootout);
      const all = [...home, ...away];
      if (step) {
        for (const token of all) {
          if (token.playerId === step.playerId) {
            const at = step.action === "carry" ? ballTarget : step.from;
            token.x = at.x;
            token.y = at.y;
            token.pinned = true;
          } else if (token.playerId === step.targetPlayerId) {
            token.x = step.to.x;
            token.y = step.to.y;
            token.pinned = true;
          }
        }
      }
      const { w, h, padX, padY } = view;
      const pw = w - padX * 2;
      const ph = h - padY * 2;
      const r = m === "lineup" ? 11.5 : 11;
      separate(all, ((r * 2 + 3) / pw) * 100, ((r * 2 + 3) / ph) * 100);

      // 3. Glide toward them
      const ease = (tau: number) => (reduced || m === "lineup" ? 1 : 1 - Math.exp(-dt / tau));
      let moving = 0;
      for (const token of all) {
        const cur = pos.get(token.playerId) ?? { x: token.x, y: token.y };
        const k = ease(token.pinned ? 90 : 260);
        const next = { x: cur.x + (token.x - cur.x) * k, y: cur.y + (token.y - cur.y) * k };
        moving = Math.max(moving, Math.abs(token.x - next.x), Math.abs(token.y - next.y));
        pos.set(token.playerId, next);
        token.x = next.x;
        token.y = next.y;
      }
      const kb = step ? ease(40) : ease(180);
      ball = { x: ball.x + (ballTarget.x - ball.x) * kb, y: ball.y + (ballTarget.y - ball.y) * kb };
      moving = Math.max(moving, Math.abs(ballTarget.x - ball.x), Math.abs(ballTarget.y - ball.y));

      const wantZoom = step && !reduced && m === "live" ? 1.42 : 1;
      const kc = ease(320);
      cam = {
        x: cam.x + ((wantZoom > 1 ? ball.x : 50) - cam.x) * kc,
        y: cam.y + ((wantZoom > 1 ? ball.y : 50) - cam.y) * kc,
        zoom: cam.zoom + (wantZoom - cam.zoom) * kc,
      };
      moving = Math.max(moving, Math.abs(wantZoom - cam.zoom) * 10);

      // 4. Draw
      const px = (x: number) => padX + (x / 100) * pw;
      const py = (y: number) => padY + (y / 100) * ph;
      stadium ??= paintStadium(s, view, dpr);
      const viewW = w / cam.zoom;
      const viewH = h / cam.zoom;
      const left = Math.max(0, Math.min(w - viewW, px(cam.x) - viewW / 2));
      const top = Math.max(0, Math.min(h - viewH, py(cam.y) - viewH / 2));
      ctx.setTransform(dpr * cam.zoom, 0, 0, dpr * cam.zoom, -left * dpr * cam.zoom, -top * dpr * cam.zoom);
      ctx.drawImage(stadium, 0, 0, w, h);

      const shotLike = step ? SHOT_ACTIONS.has(step.action) : false;
      const curvedLike = step
        ? ["cross", "corner", "free_kick", "shot", "through_ball"].includes(step.action)
        : false;
      if (step) {
        ctx.save();
        ctx.setLineDash(shotLike ? [] : [5, 4]);
        ctx.strokeStyle = shotLike ? "rgba(255,255,255,0.92)" : "rgba(248,250,252,0.58)";
        ctx.lineWidth = shotLike ? 2.4 : 1.5;
        ctx.beginPath();
        const sx = px(step.from.x);
        const sy = py(step.from.y);
        const ex = px(ball.x);
        const ey = py(ball.y);
        ctx.moveTo(sx, sy);
        if (curvedLike) {
          const mx = (sx + ex) / 2;
          const my = (sy + ey) / 2 + (step.from.y < 50 ? 12 : -12);
          ctx.quadraticCurveTo(mx, my, ex, ey);
        } else {
          ctx.lineTo(ex, ey);
        }
        ctx.stroke();
        ctx.restore();
      }

      const kits = resolveKitColors(s.home, s.away);
      const paint = (tokens: Token[], team: LiveTeamState, body: string, trim: string, gk: string) => {
        for (const token of tokens) {
          const cx = px(token.x);
          const cy = py(token.y);
          const actor = Boolean(token.pinned);
          const fill = token.isGk ? gk : body;
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          ctx.beginPath();
          ctx.ellipse(cx, cy + r * 0.75, r * 0.95, r * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          if (actor) {
            ctx.strokeStyle = "rgba(255,255,255,0.95)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, r + 3.5, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = token.isGk ? "#0B0E14" : trim;
          ctx.stroke();

          const fit = team.fitnessByPlayerId[token.playerId] ?? 100;
          if (m === "live" && fit < 72) {
            ctx.strokeStyle = fit < 58 ? "#F43F5E" : "#F59E0B";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, r + 2.4, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * fit) / 100);
            ctx.stroke();
          }
          if ((team.yellowCardsByPlayerId[token.playerId] ?? 0) === 1) {
            ctx.fillStyle = "#FACC15";
            ctx.fillRect(cx + r - 4, cy - r - 2, 5.5, 7.5);
          }
          ctx.fillStyle = contrastText(fill);
          ctx.font = "800 11.5px ui-sans-serif, system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(token.num), cx, cy + 0.5);
        }
      };
      paint(home, s.home, kits.homePrimary, kits.homeSecondary, GK_HOME);
      paint(away, s.away, kits.awayPrimary, kits.awaySecondary, GK_AWAY);

      // Names go on last so shirts never cover them.
      for (const token of all) {
        if (m !== "lineup" && !token.pinned) continue;
        const name = playersById.get(token.playerId)?.lastName;
        if (!name) continue;
        const label = name.length > 12 ? `${name.slice(0, 11)}…` : name;
        const cx = px(token.x);
        const cy = py(token.y) + r + (token.pinned ? 11 : 9);
        ctx.font = "700 10px ui-sans-serif, system-ui, sans-serif";
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = "rgba(11,14,20,0.85)";
        ctx.fillRect(cx - tw / 2 - 3.5, cy - 6.5, tw + 7, 13);
        ctx.fillStyle = "#F8FAFC";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, cx, cy + 0.5);
      }

      // Ball
      if (m === "live") {
        const lofted = step && ["cross", "corner", "shot", "free_kick", "clearance"].includes(step.action);
        const loft = lofted ? Math.sin(t * Math.PI) * 9 : 0;
        const bx = px(ball.x);
        const by = py(ball.y);
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.beginPath();
        ctx.ellipse(bx, by + 2.5, 4.6, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.strokeStyle = "#0B0E14";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(bx, by - loft, 4.8 + loft * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (step?.action === "goal" || step?.action === "own_goal") {
          const scoring = step.action === "goal" ? step.side : step.side === "home" ? "away" : "home";
          ctx.strokeStyle = scoring === "home" ? kits.homePrimary : kits.awayPrimary;
          ctx.lineWidth = 4 * (1 - t) + 1;
          for (const delay of [0, 0.25]) {
            const p = Math.max(0, t - delay);
            if (p === 0) continue;
            ctx.globalAlpha = 1 - p;
            ctx.beginPath();
            ctx.arc(bx, by, 8 + p * 70, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      }

      // Weather, floodlights, and caption stay fixed to the screen, not the pitch.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (s.environment.nightMatch) {
        for (const [fx, fy] of [[0, 0], [w, 0], [0, h], [w, h]] as const) {
          const grad = ctx.createRadialGradient(fx, fy, 4, fx, fy, w * 0.34);
          grad.addColorStop(0, "rgba(224,242,254,0.16)");
          grad.addColorStop(1, "rgba(224,242,254,0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }
      }
      const weather = s.environment.weather;
      if (weather === "rain" || weather === "snow") {
        const drift = reduced ? 0 : now;
        ctx.strokeStyle = "rgba(186,230,253,0.22)";
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.lineWidth = 1;
        for (let i = 0; i < 42; i++) {
          const x = (i * 73 + drift * (weather === "rain" ? 0.05 : 0.012)) % w;
          const y = (i * 41 + drift * (weather === "rain" ? 0.42 : 0.035)) % h;
          ctx.beginPath();
          if (weather === "rain") {
            ctx.moveTo(x, y);
            ctx.lineTo(x + 2, y + 11);
            ctx.stroke();
          } else {
            ctx.arc(x, y, 1.4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      if (step?.label) {
        ctx.font = "700 12px ui-sans-serif, system-ui, sans-serif";
        const tw = Math.min(w - 40, ctx.measureText(step.label).width);
        ctx.fillStyle = "rgba(11,14,20,0.9)";
        ctx.fillRect(w / 2 - tw / 2 - 10, h - 30, tw + 20, 23);
        ctx.fillStyle = "#F8FAFC";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(step.label, w / 2, h - 18, w - 40);
      }

      // Sleep when nothing moves: an idle pitch costs nothing.
      if (playing || moving > 0.08) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    wake.current = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const observer = new ResizeObserver(() => {
      resize();
      wake.current();
    });
    observer.observe(canvas);
    resize();
    wake.current();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      wake.current = () => {};
    };
  }, []);

  return (
    <div className="relative w-full min-w-0 max-w-full overflow-hidden rounded-xl bg-[#14251b]">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={
          mode === "lineup"
            ? `Line-ups for ${session.home.clubName} and ${session.away.clubName}`
            : highlight
              ? `Highlight: ${highlight.text}`
              : `Live pitch, ${session.home.clubName} against ${session.away.clubName}`
        }
        className="block aspect-[100/62] w-full max-w-full"
      />
      {children}
    </div>
  );
}
