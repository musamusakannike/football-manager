import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import { hashString } from '@/engine';

const PLAYER_PORTRAITS = [
  require('../../assets/art/players/player_01.webp'),
  require('../../assets/art/players/player_02.webp'),
  require('../../assets/art/players/player_03.webp'),
  require('../../assets/art/players/player_04.webp'),
  require('../../assets/art/players/player_05.webp'),
  require('../../assets/art/players/player_06.webp'),
  require('../../assets/art/players/player_07.webp'),
  require('../../assets/art/players/player_08.webp'),
] as const;

const MANAGER_PORTRAITS = [
  require('../../assets/art/managers/manager_01.webp'),
  require('../../assets/art/managers/manager_02.webp'),
  require('../../assets/art/managers/manager_03.webp'),
  require('../../assets/art/managers/manager_04.webp'),
] as const;

const BACKDROPS = {
  night: require('../../assets/art/backdrops/stadium_night.webp'),
  tunnel: require('../../assets/art/backdrops/stadium_tunnel.webp'),
} as const;

const NEWS_ART = {
  trophy: require('../../assets/art/news/news_trophy.webp'),
  transfer: require('../../assets/art/news/news_transfer.webp'),
  stadium: require('../../assets/art/backdrops/stadium_night.webp'),
} as const;

export function getPlayerPortraitSource(playerId: string) {
  return PLAYER_PORTRAITS[hashString(`p_art:${playerId}`) % PLAYER_PORTRAITS.length];
}

export function getManagerPortraitSource(seedId: string) {
  return MANAGER_PORTRAITS[hashString(`m_art:${seedId}`) % MANAGER_PORTRAITS.length];
}

/**
 * Modular semi-3D player bust for mobile: renders cached WebP head portrait via expo-image
 * with a live SVG club-tinted jersey shoulder & collar trim layer and optional shirt number.
 */
export function PlayerBust({
  playerId,
  primary = '#1D4ED8',
  secondary = '#FACC15',
  size = 54,
  shirtNumber,
  style,
}: {
  playerId: string;
  primary?: string;
  secondary?: string;
  size?: number;
  shirtNumber?: number;
  style?: ViewStyle;
}) {
  const source = getPlayerPortraitSource(playerId);
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.22),
          overflow: 'hidden',
          backgroundColor: '#0B1528',
          borderWidth: 2,
          borderColor: '#294473',
        },
        style,
      ]}
    >
      <Image
        source={source}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
        cachePolicy="memory-disk"
        transition={120}
      />
      <Svg viewBox="0 0 100 100" style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path
          d="M 2 100 L 12 72 Q 30 63 39 67 Q 50 76 61 67 Q 70 63 88 72 L 98 100 Z"
          fill={primary}
          fillOpacity={0.74}
        />
        <Path
          d="M 38 66 Q 50 78 62 66"
          fill="none"
          stroke={secondary}
          strokeWidth={4.5}
          strokeLinecap="round"
        />
        <Path
          d="M 14 73 L 26 67 M 86 73 L 74 67"
          fill="none"
          stroke={secondary}
          strokeWidth={3.5}
          strokeLinecap="round"
        />
      </Svg>
      {shirtNumber !== undefined ? (
        <View
          style={[
            styles.numBadge,
            { backgroundColor: primary, borderColor: secondary },
          ]}
        >
          <Text style={styles.numText}>{shirtNumber}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function ManagerBust({
  seedId,
  accent = '#FACC15',
  size = 76,
  style,
}: {
  seedId: string;
  accent?: string;
  size?: number;
  style?: ViewStyle;
}) {
  const source = getManagerPortraitSource(seedId);
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.22),
          overflow: 'hidden',
          backgroundColor: '#0B1528',
          borderWidth: 2.5,
          borderColor: accent,
        },
        style,
      ]}
    >
      <Image
        source={source}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top"
        cachePolicy="memory-disk"
        transition={150}
      />
    </View>
  );
}

export function StadiumBackdropImage({
  variant = 'night',
  opacity = 0.45,
}: {
  variant?: 'night' | 'tunnel';
  opacity?: number;
}) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#071021' }]} pointerEvents="none">
      <Image
        source={BACKDROPS[variant]}
        style={[StyleSheet.absoluteFill, { opacity }]}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={180}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: 'rgba(7, 16, 33, 0.56)' },
        ]}
      />
    </View>
  );
}

export function EditorialArtImage({
  kind,
  height = 148,
  style,
}: {
  kind: 'trophy' | 'transfer' | 'stadium';
  height?: number;
  style?: ViewStyle;
}) {
  return (
    <View
      style={[
        {
          height,
          width: '100%',
          overflow: 'hidden',
          backgroundColor: '#0B1528',
        },
        style,
      ]}
    >
      <Image
        source={NEWS_ART[kind]}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={150}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  numBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  numText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
});
