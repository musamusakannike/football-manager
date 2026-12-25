import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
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
 * Web fallback for Pitch2D using react-native-svg so static web builds need no CanvasKit WASM.
 * iOS & Android automatically resolve Pitch2D.native.tsx (@shopify/react-native-skia).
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

  const px = (x: number) => 6 + (x / 100) * 188;
  const py = (y: number) => 6 + (y / 100) * 112;

  return (
    <View style={styles.wrap}>
      <Svg width="100%" height="100%" viewBox="0 0 200 124">
        <Rect x={0} y={0} width={200} height={124} fill="#0D1612" />
        <Rect x={6} y={6} width={188} height={112} fill="#1E5636" />
        <Rect x={6} y={6} width={188} height={112} fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth={0.9} />
        <Line x1={100} y1={6} x2={100} y2={118} stroke="rgba(255,255,255,0.5)" strokeWidth={0.8} />
        <Circle cx={100} cy={62} r={16} fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth={0.8} />
        <Rect x={6} y={29.5} width={30} height={65} fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth={0.8} />
        <Rect x={164} y={29.5} width={30} height={65} fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth={0.8} />

        {frame.homeTokens.map((t) => (
          <Circle
            key={t.playerId}
            cx={px(t.x)}
            cy={py(t.y)}
            r={4.2}
            fill={t.isGk ? GK_HOME : frame.kits.homePrimary}
            stroke={t.isGk ? '#0B0E14' : frame.kits.homeSecondary}
            strokeWidth={0.9}
          />
        ))}
        {frame.awayTokens.map((t) => (
          <Circle
            key={t.playerId}
            cx={px(t.x)}
            cy={py(t.y)}
            r={4.2}
            fill={t.isGk ? GK_AWAY : frame.kits.awayPrimary}
            stroke={t.isGk ? '#0B0E14' : frame.kits.awaySecondary}
            strokeWidth={0.9}
          />
        ))}
        {mode === 'live' ? (
          <Circle
            cx={px(frame.ball.x)}
            cy={py(frame.ball.y)}
            r={2.4}
            fill="#FFFFFF"
            stroke="#0B0E14"
            strokeWidth={0.6}
          />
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
