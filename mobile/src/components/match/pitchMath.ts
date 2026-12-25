import {
  FORMATIONS,
  PLAYER_ROLES,
  type HighlightStep,
  type LiveMatchSession,
  type LiveTeamState,
  type MatchEvent,
  type PitchPoint,
} from '@/engine';

export interface Token {
  playerId: string;
  num: number;
  x: number;
  y: number;
  isGk: boolean;
  pinned?: boolean;
}

export const GK_HOME = '#FACC15';
export const GK_AWAY = '#38BDF8';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [120, 120, 120];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function colorDistance(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

export function contrastText(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 155 ? '#0B0E14' : '#F8FAFC';
}

export function resolveKitColors(home: LiveTeamState, away: LiveTeamState) {
  const homePrimary = home.colors?.primary ?? '#10B981';
  const homeSecondary = home.colors?.secondary ?? '#FFFFFF';
  let awayPrimary = away.colors?.primary ?? '#3B82F6';
  let awaySecondary = away.colors?.secondary ?? '#FFFFFF';
  if (colorDistance(homePrimary, awayPrimary) < 110) {
    if (colorDistance(homePrimary, awaySecondary) >= 110) {
      [awayPrimary, awaySecondary] = [awaySecondary, awayPrimary];
    } else {
      awayPrimary = contrastText(homePrimary) === '#0B0E14' ? '#1E293B' : '#F1F5F9';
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

export function teamTokens(
  team: LiveTeamState,
  side: 'home' | 'away',
  ball: PitchPoint,
  inPossession: boolean,
  mode: 'live' | 'lineup',
  shootout: boolean
): Token[] {
  const coords = FORMATIONS[team.tactics.formation].coords;
  const lineShift =
    team.tactics.defensiveLine === 'high' ? 5.5 : team.tactics.defensiveLine === 'deep' ? -5.5 : 0;
  const widthScale =
    team.tactics.width === 'wide' ? 1.1 : team.tactics.width === 'narrow' ? 0.86 : 1;
  const push = MENTALITY_SHIFT[team.tactics.mentality] + (inPossession ? 5.5 : -4.5);
  const tokens: Token[] = [];

  team.onPitchIds.forEach((playerId, i) => {
    if (team.sentOffIds.includes(playerId) || team.injuredIds.includes(playerId)) return;
    const base = coords[i] ?? { x: 50, y: 50 };
    const isGk = i === 0;
    const num = i + 1;

    if (shootout) {
      const x = isGk ? (side === 'home' ? 80 : 97.5) : side === 'home' ? 46 : 52;
      const y = isGk ? (side === 'home' ? 14 : 50) : 14 + i * 6.6;
      tokens.push({ playerId, num, x, y, isGk });
      return;
    }

    if (mode === 'lineup') {
      const rx = isGk ? 5 : 7 + base.x * 0.45;
      tokens.push({
        playerId,
        num,
        x: side === 'home' ? rx : 100 - rx,
        y: side === 'home' ? base.y : 100 - base.y,
        isGk,
      });
      return;
    }

    const ballX = side === 'home' ? ball.x : 100 - ball.x;
    const ballY = side === 'home' ? ball.y : 100 - ball.y;
    const roleDef = PLAYER_ROLES[team.tactics.playerRoles?.[playerId] ?? 'default'];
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
      x: side === 'home' ? x : 100 - x,
      y: side === 'home' ? y : 100 - y,
      isGk,
    });
  });
  return tokens;
}

export function separate(tokens: Token[], minX: number, minY: number): void {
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

export function computePitchFrame(
  session: LiveMatchSession,
  mode: 'live' | 'lineup',
  activeStep: HighlightStep | null,
  stepProgress: number
): {
  homeTokens: Token[];
  awayTokens: Token[];
  ball: PitchPoint;
  kits: ReturnType<typeof resolveKitColors>;
} {
  const shootout = session.status === 'penalties';
  const ball: PitchPoint = activeStep
    ? {
        x: activeStep.from.x + (activeStep.to.x - activeStep.from.x) * stepProgress,
        y: activeStep.from.y + (activeStep.to.y - activeStep.from.y) * stepProgress,
      }
    : session.ballCoord;

  const homeInPoss = session.possessionSide === 'home';
  const homeTokens = teamTokens(session.home, 'home', ball, homeInPoss, mode, shootout);
  const awayTokens = teamTokens(session.away, 'away', ball, !homeInPoss, mode, shootout);

  if (activeStep?.playerId) {
    const actor = [...homeTokens, ...awayTokens].find((t) => t.playerId === activeStep.playerId);
    if (actor) {
      actor.x = activeStep.from.x;
      actor.y = activeStep.from.y;
      actor.pinned = true;
    }
  }

  separate([...homeTokens, ...awayTokens], 4.2, 6.2);
  const kits = resolveKitColors(session.home, session.away);
  return { homeTokens, awayTokens, ball, kits };
}

export function useHighlightStep(
  highlight: MatchEvent | null | undefined,
  rate: number,
  onHighlightEnd?: () => void
): { step: HighlightStep | null; progress: number } {
  // Handled cleanly inside component hook
  void highlight;
  void rate;
  void onHighlightEnd;
  return { step: null, progress: 0 };
}
