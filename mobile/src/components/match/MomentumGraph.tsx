import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import type { MatchEvent, MomentumPoint } from '@/engine';
import { useAppTheme } from '@/theme/tokens';

export function MomentumGraph({
  history,
  events,
  homeColor,
  awayColor,
  homeShort,
  awayShort,
}: {
  history: readonly MomentumPoint[];
  events: readonly MatchEvent[];
  homeColor: string;
  awayColor: string;
  homeShort: string;
  awayShort: string;
}) {
  const theme = useAppTheme();
  const width = 480;
  const height = 74;
  const midY = height / 2;
  const maxMinute = Math.max(92, history[history.length - 1]?.minute ?? 90);

  const keyMarkers = events.filter(
    (e) => e.type === 'goal' || e.type === 'own_goal' || e.type === 'red_card' || e.type === 'injury'
  );

  return (
    <View>
      <View style={styles.legendRow}>
        <View style={styles.legendSide}>
          <View style={[styles.swatch, { backgroundColor: homeColor }]} />
          <Text style={[styles.legendText, { color: theme.muted }]}>{homeShort}</Text>
        </View>
        <Text style={[styles.legendText, { color: theme.muted }]}>HT</Text>
        <View style={styles.legendSide}>
          <Text style={[styles.legendText, { color: theme.muted }]}>{awayShort}</Text>
          <View style={[styles.swatch, { backgroundColor: awayColor }]} />
        </View>
      </View>

      <Svg width="100%" height={68} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <Line
          x1={0}
          y1={midY}
          x2={width}
          y2={midY}
          stroke={theme.muted}
          strokeOpacity={0.35}
          strokeWidth={1}
        />
        <Line
          x1={(45 / maxMinute) * width}
          y1={2}
          x2={(45 / maxMinute) * width}
          y2={height - 2}
          stroke={theme.muted}
          strokeOpacity={0.35}
          strokeDasharray="3 3"
          strokeWidth={1}
        />

        {history.map((pt, idx) => {
          const x =
            (Math.min(maxMinute, pt.minute + (pt.addedMinute ?? 0) * 0.25) / maxMinute) * width;
          const barW = Math.max(2.5, width / maxMinute - 0.8);
          const barH = (Math.abs(pt.value) / 100) * (midY - 6);
          const isHome = pt.value >= 0;
          return (
            <Rect
              key={`${pt.minute}-${pt.addedMinute ?? 0}-${idx}`}
              x={x}
              y={isHome ? midY - barH : midY}
              width={barW}
              height={Math.max(1, barH)}
              fill={isHome ? homeColor : awayColor}
              fillOpacity={0.85}
            />
          );
        })}

        {keyMarkers.map((ev, idx) => {
          const x = (Math.min(maxMinute, ev.minute) / maxMinute) * width;
          const isHome = ev.side === 'home';
          const y = isHome ? 7 : height - 7;
          const fill =
            ev.type === 'goal' || ev.type === 'own_goal'
              ? theme.foreground
              : ev.type === 'red_card'
                ? '#F43F5E'
                : '#F59E0B';
          return (
            <Circle
              key={ev.id ?? `${ev.minute}-${idx}`}
              cx={x}
              cy={y}
              r={4}
              fill={fill}
              stroke={theme.surface}
              strokeWidth={1.2}
            />
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  legendSide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  swatch: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
