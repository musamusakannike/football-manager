import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import type { HighlightStep, LiveMatchSession, MatchEvent } from '@/engine';
import { computePitchFrame, GK_AWAY, GK_HOME } from '@/components/match/pitchMath';

export interface Pitch2DProps {
  session: LiveMatchSession;
  highlight?: MatchEvent | null;
  rate?: number;
  onHighlightEnd?: () => void;
  mode?: 'live' | 'lineup';
  children?: ReactNode;
}

/**
 * Lightweight, cross-platform 2D match pitch powered by react-native-svg.
 * Renders mowed turf stripes, pitch markings, goals, kit-clash-resolved tokens,
 * pass/shot trajectory trails, and highlight animations across iOS, Android, and Web.
 */
export function Pitch2D({
  session,
  highlight,
  rate = 1,
  onHighlightEnd,
  mode = 'live',
  children,
}: Pitch2DProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const steps: readonly HighlightStep[] = highlight?.sequence ?? [];

  useEffect(() => {
    if (!highlight || steps.length === 0) {
      setStepIdx(0);
      setProgress(0);
      return;
    }

    let cancelled = false;
    let idx = 0;
    let startTime = Date.now();
    setStepIdx(0);
    setProgress(0);

    const interval = setInterval(() => {
      if (cancelled) return;
      const cur = steps[idx];
      if (!cur) {
        clearInterval(interval);
        onHighlightEnd?.();
        return;
      }
      const dur = Math.max(240, (cur.durationMs ?? 720) / rate);
      const elapsed = Date.now() - startTime;
      const p = Math.min(1, elapsed / dur);
      setStepIdx(idx);
      setProgress(p);
      if (p >= 1) {
        idx += 1;
        startTime = Date.now();
        if (idx >= steps.length) {
          clearInterval(interval);
          onHighlightEnd?.();
        }
      }
    }, 32);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [highlight?.id, rate, onHighlightEnd, steps.length]);

  const activeStep = steps.length > 0 ? (steps[Math.min(stepIdx, steps.length - 1)] ?? null) : null;
  const frame = useMemo(
    () => computePitchFrame(session, mode, activeStep, progress),
    [session, mode, activeStep, progress]
  );

  const padX = 8;
  const padY = 6;
  const pw = 184;
  const ph = 112;
  const px = (x: number) => padX + (x / 100) * pw;
  const py = (y: number) => padY + (y / 100) * ph;
  const stripes = 10;
  const stripeW = pw / stripes;

  return (
    <View style={styles.wrap}>
      <Svg width="100%" height="100%" viewBox="0 0 200 124">
        {/* Stadium surround */}
        <Rect x={0} y={0} width={200} height={124} fill="#0D1612" />

        {/* Turf & alternating mowed stripes */}
        <Rect x={padX} y={padY} width={pw} height={ph} fill="#1E5636" />
        {Array.from({ length: stripes }).map((_, i) =>
          i % 2 === 0 ? (
            <Rect
              key={i}
              x={padX + i * stripeW}
              y={padY}
              width={stripeW}
              height={ph}
              fill="#FFFFFF"
              fillOpacity={0.045}
            />
          ) : null
        )}

        {/* Pitch boundary & halfway line */}
        <Rect
          x={padX}
          y={padY}
          width={pw}
          height={ph}
          fill="none"
          stroke="rgba(255,255,255,0.6)"
          strokeWidth={0.9}
        />
        <Line
          x1={px(50)}
          y1={py(0)}
          x2={px(50)}
          y2={py(100)}
          stroke="rgba(255,255,255,0.52)"
          strokeWidth={0.8}
        />
        <Circle
          cx={px(50)}
          cy={py(50)}
          r={ph * 0.16}
          fill="none"
          stroke="rgba(255,255,255,0.52)"
          strokeWidth={0.8}
        />
        <Circle cx={px(50)} cy={py(50)} r={1.3} fill="rgba(255,255,255,0.8)" />

        {/* Penalty boxes */}
        <Rect
          x={px(0)}
          y={py(21)}
          width={pw * 0.16}
          height={ph * 0.58}
          fill="none"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth={0.8}
        />
        <Rect
          x={px(84)}
          y={py(21)}
          width={pw * 0.16}
          height={ph * 0.58}
          fill="none"
          stroke="rgba(255,255,255,0.5)"
          strokeWidth={0.8}
        />

        {/* 6-yard boxes */}
        <Rect
          x={px(0)}
          y={py(36)}
          width={pw * 0.055}
          height={ph * 0.28}
          fill="none"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth={0.7}
        />
        <Rect
          x={px(94.5)}
          y={py(36)}
          width={pw * 0.055}
          height={ph * 0.28}
          fill="none"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth={0.7}
        />

        {/* Goals */}
        <Rect
          x={padX - 4}
          y={py(42)}
          width={4}
          height={ph * 0.16}
          fill="none"
          stroke="rgba(255,255,255,0.82)"
          strokeWidth={0.9}
        />
        <Rect
          x={padX + pw}
          y={py(42)}
          width={4}
          height={ph * 0.16}
          fill="none"
          stroke="rgba(255,255,255,0.82)"
          strokeWidth={0.9}
        />

        {/* Pass / shot trajectory trail (curved for crosses/shots/set pieces) */}
        {activeStep ? (
          (() => {
            const sx = px(activeStep.from.x);
            const sy = py(activeStep.from.y);
            const ex = px(frame.ball.x);
            const ey = py(frame.ball.y);
            const curved = ['cross', 'corner', 'free_kick', 'shot', 'through_ball'].includes(activeStep.action);
            if (curved) {
              const mx = (sx + ex) / 2;
              const my = (sy + ey) / 2 + (activeStep.from.y < 50 ? 9 : -9);
              return (
                <Path
                  d={`M${sx.toFixed(1)},${sy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`}
                  fill="none"
                  stroke="rgba(255,255,255,0.68)"
                  strokeWidth={1.3}
                />
              );
            }
            return (
              <Line
                x1={sx}
                y1={sy}
                x2={ex}
                y2={ey}
                stroke="rgba(255,255,255,0.48)"
                strokeWidth={1.1}
              />
            );
          })()
        ) : null}

        {/* Home team tokens */}
        {frame.homeTokens.map((t) => (
          <React.Fragment key={t.playerId}>
            <Circle cx={px(t.x)} cy={py(t.y) + 1} r={4.4} fill="rgba(0,0,0,0.34)" />
            <Circle
              cx={px(t.x)}
              cy={py(t.y)}
              r={4.4}
              fill={t.isGk ? GK_HOME : frame.kits.homePrimary}
              stroke={t.isGk ? '#0B0E14' : frame.kits.homeSecondary}
              strokeWidth={1}
            />
          </React.Fragment>
        ))}

        {/* Away team tokens */}
        {frame.awayTokens.map((t) => (
          <React.Fragment key={t.playerId}>
            <Circle cx={px(t.x)} cy={py(t.y) + 1} r={4.4} fill="rgba(0,0,0,0.34)" />
            <Circle
              cx={px(t.x)}
              cy={py(t.y)}
              r={4.4}
              fill={t.isGk ? GK_AWAY : frame.kits.awayPrimary}
              stroke={t.isGk ? '#0B0E14' : frame.kits.awaySecondary}
              strokeWidth={1}
            />
          </React.Fragment>
        ))}

        {/* Match ball & goal ripple */}
        {mode === 'live' ? (
          <>
            {activeStep && (activeStep.action === 'goal' || activeStep.action === 'own_goal') ? (
              <Circle
                cx={px(frame.ball.x)}
                cy={py(frame.ball.y)}
                r={5 + progress * 16}
                fill="none"
                stroke="#FACC15"
                strokeOpacity={Math.max(0.1, 1 - progress)}
                strokeWidth={1.8}
              />
            ) : null}
            <Circle cx={px(frame.ball.x) + 0.7} cy={py(frame.ball.y) + 1.1} r={2.5} fill="rgba(0,0,0,0.45)" />
            <Circle
              cx={px(frame.ball.x)}
              cy={py(frame.ball.y)}
              r={2.5}
              fill="#FFFFFF"
              stroke="#0B0E14"
              strokeWidth={0.7}
            />
          </>
        ) : null}

        {/* Floodlit night-match corner glow */}
        {session.environment.nightMatch ? (
          <>
            <Circle cx={0} cy={0} r={42} fill="#E0F2FE" fillOpacity={0.07} />
            <Circle cx={200} cy={0} r={42} fill="#E0F2FE" fillOpacity={0.07} />
            <Circle cx={0} cy={124} r={42} fill="#E0F2FE" fillOpacity={0.07} />
            <Circle cx={200} cy={124} r={42} fill="#E0F2FE" fillOpacity={0.07} />
          </>
        ) : null}
      </Svg>

      {activeStep?.label ? (
        <View pointerEvents="none" style={styles.stepPillWrap}>
          <View style={styles.stepPill}>
            <Text style={styles.stepPillText} numberOfLines={1}>
              {activeStep.label}
            </Text>
          </View>
        </View>
      ) : null}

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    aspectRatio: 100 / 62,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0D1612',
    position: 'relative',
  },
  stepPillWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 8,
    alignItems: 'center',
  },
  stepPill: {
    backgroundColor: 'rgba(11,14,20,0.9)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  stepPillText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
  },
});
