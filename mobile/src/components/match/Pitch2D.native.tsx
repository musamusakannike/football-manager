import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Canvas, Circle, Line, Rect, vec } from '@shopify/react-native-skia';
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
 * Hardware-accelerated 2D match pitch powered by @shopify/react-native-skia on iOS & Android.
 */
export function Pitch2D({
  session,
  highlight,
  rate = 1,
  onHighlightEnd,
  mode = 'live',
  children,
}: Pitch2DProps) {
  const [size, setSize] = useState({ width: 340, height: 210 });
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

  const padX = 14;
  const padY = 12;
  const pw = Math.max(1, size.width - padX * 2);
  const ph = Math.max(1, size.height - padY * 2);
  const px = (x: number) => padX + (x / 100) * pw;
  const py = (y: number) => padY + (y / 100) * ph;

  const stripes = 10;
  const stripeW = pw / stripes;
  const tokenR = Math.max(6.5, Math.min(9.5, size.width * 0.023));

  return (
    <View
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0) setSize({ width, height });
      }}
      style={styles.wrap}
    >
      <Canvas style={{ width: size.width, height: size.height }}>
        {/* Stadium surround */}
        <Rect x={0} y={0} width={size.width} height={size.height} color="#0D1612" />

        {/* Turf & alternating mowed stripes */}
        <Rect x={padX} y={padY} width={pw} height={ph} color="#1E5636" />
        {Array.from({ length: stripes }).map((_, i) =>
          i % 2 === 0 ? (
            <Rect
              key={i}
              x={padX + i * stripeW}
              y={padY}
              width={stripeW}
              height={ph}
              color="rgba(255,255,255,0.045)"
            />
          ) : null
        )}

        {/* Outer pitch boundary */}
        <Rect
          x={padX}
          y={padY}
          width={pw}
          height={ph}
          color="rgba(255,255,255,0.58)"
          style="stroke"
          strokeWidth={1.4}
        />

        {/* Halfway line & center circle */}
        <Line
          p1={vec(px(50), py(0))}
          p2={vec(px(50), py(100))}
          color="rgba(255,255,255,0.52)"
          strokeWidth={1.2}
        />
        <Circle
          cx={px(50)}
          cy={py(50)}
          r={ph * 0.16}
          color="rgba(255,255,255,0.52)"
          style="stroke"
          strokeWidth={1.2}
        />
        <Circle cx={px(50)} cy={py(50)} r={2.2} color="rgba(255,255,255,0.75)" />

        {/* Penalty boxes */}
        <Rect
          x={px(0)}
          y={py(21)}
          width={pw * 0.16}
          height={ph * 0.58}
          color="rgba(255,255,255,0.5)"
          style="stroke"
          strokeWidth={1.2}
        />
        <Rect
          x={px(84)}
          y={py(21)}
          width={pw * 0.16}
          height={ph * 0.58}
          color="rgba(255,255,255,0.5)"
          style="stroke"
          strokeWidth={1.2}
        />

        {/* 6-yard boxes */}
        <Rect
          x={px(0)}
          y={py(36)}
          width={pw * 0.055}
          height={ph * 0.28}
          color="rgba(255,255,255,0.45)"
          style="stroke"
          strokeWidth={1}
        />
        <Rect
          x={px(94.5)}
          y={py(36)}
          width={pw * 0.055}
          height={ph * 0.28}
          color="rgba(255,255,255,0.45)"
          style="stroke"
          strokeWidth={1}
        />

        {/* Goals */}
        <Rect
          x={padX - 6}
          y={py(42)}
          width={6}
          height={ph * 0.16}
          color="rgba(255,255,255,0.8)"
          style="stroke"
          strokeWidth={1.4}
        />
        <Rect
          x={padX + pw}
          y={py(42)}
          width={6}
          height={ph * 0.16}
          color="rgba(255,255,255,0.8)"
          style="stroke"
          strokeWidth={1.4}
        />

        {/* Pass / shot trajectory trail during highlight */}
        {activeStep ? (
          <Line
            p1={vec(px(activeStep.from.x), py(activeStep.from.y))}
            p2={vec(px(frame.ball.x), py(frame.ball.y))}
            color="rgba(255,255,255,0.42)"
            strokeWidth={1.6}
          />
        ) : null}

        {/* Home team tokens */}
        {frame.homeTokens.map((t) => (
          <React.Fragment key={t.playerId}>
            <Circle
              cx={px(t.x)}
              cy={py(t.y) + 1.5}
              r={tokenR}
              color="rgba(0,0,0,0.32)"
            />
            <Circle
              cx={px(t.x)}
              cy={py(t.y)}
              r={tokenR}
              color={t.isGk ? GK_HOME : frame.kits.homePrimary}
            />
            <Circle
              cx={px(t.x)}
              cy={py(t.y)}
              r={tokenR}
              color={t.isGk ? '#0B0E14' : frame.kits.homeSecondary}
              style="stroke"
              strokeWidth={1.5}
            />
          </React.Fragment>
        ))}

        {/* Away team tokens */}
        {frame.awayTokens.map((t) => (
          <React.Fragment key={t.playerId}>
            <Circle
              cx={px(t.x)}
              cy={py(t.y) + 1.5}
              r={tokenR}
              color="rgba(0,0,0,0.32)"
            />
            <Circle
              cx={px(t.x)}
              cy={py(t.y)}
              r={tokenR}
              color={t.isGk ? GK_AWAY : frame.kits.awayPrimary}
            />
            <Circle
              cx={px(t.x)}
              cy={py(t.y)}
              r={tokenR}
              color={t.isGk ? '#0B0E14' : frame.kits.awaySecondary}
              style="stroke"
              strokeWidth={1.5}
            />
          </React.Fragment>
        ))}

        {/* Match ball */}
        {mode === 'live' ? (
          <>
            <Circle
              cx={px(frame.ball.x) + 1}
              cy={py(frame.ball.y) + 2}
              r={4.5}
              color="rgba(0,0,0,0.45)"
            />
            <Circle cx={px(frame.ball.x)} cy={py(frame.ball.y)} r={4.5} color="#FFFFFF" />
            <Circle
              cx={px(frame.ball.x)}
              cy={py(frame.ball.y)}
              r={4.5}
              color="#0B0E14"
              style="stroke"
              strokeWidth={1.1}
            />
          </>
        ) : null}
      </Canvas>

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
