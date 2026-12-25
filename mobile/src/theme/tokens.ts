import { useColorScheme } from 'react-native';
import { clubColors } from '@shared-ui/color';
import type { Tone } from '@shared-ui/readings';
import { useGameStore } from '@/store/gameStore';

export interface AppPalette {
  mode: 'light' | 'dark';
  background: string;
  surface: string;
  surface2: string;
  surfaceHover: string;
  foreground: string;
  muted: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentContrast: string;
  accentLip: string;
  secondary: string;
  secondaryContrast: string;
  secondaryLip: string;
  breakingRed: string;
  good: string;
  warning: string;
  danger: string;
  onStatus: string;
  club: string;
  clubInk: string;
}

export const LIGHT_PALETTE: Omit<AppPalette, 'club' | 'clubInk'> = {
  mode: 'light',
  background: '#EAF0F8',
  surface: '#FFFFFF',
  surface2: '#DCE6F5',
  surfaceHover: '#CFDDF1',
  foreground: '#0B162C',
  muted: '#475C7A',
  border: '#C5D4EA',
  borderStrong: '#93AED4',
  accent: '#FACC15',
  accentContrast: '#091326',
  accentLip: '#CA8A04',
  secondary: '#2563EB',
  secondaryContrast: '#FFFFFF',
  secondaryLip: '#1D4ED8',
  breakingRed: '#DC2626',
  good: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',
  onStatus: '#FFFFFF',
};

export const DARK_PALETTE: Omit<AppPalette, 'club' | 'clubInk'> = {
  mode: 'dark',
  background: '#071021',
  surface: '#0F1D36',
  surface2: '#162849',
  surfaceHover: '#1D3560',
  foreground: '#F8FAFC',
  muted: '#94A8C7',
  border: '#21375E',
  borderStrong: '#345388',
  accent: '#FACC15',
  accentContrast: '#091326',
  accentLip: '#CA8A04',
  secondary: '#2563EB',
  secondaryContrast: '#FFFFFF',
  secondaryLip: '#1D4ED8',
  breakingRed: '#DC2626',
  good: '#22C55E',
  warning: '#F59E0B',
  danger: '#EF4444',
  onStatus: '#FFFFFF',
};

import { getDatabaseIndexes } from '@/engine';

export function useAppTheme(): AppPalette {
  const systemScheme = useColorScheme();
  const pref = useGameStore((s) => s.themePreference);
  const clubColorsData = useGameStore((s) =>
    s.career ? getDatabaseIndexes(s.career.database).clubsById.get(s.career.userClubId)?.colors : undefined
  );

  const isDark = pref === 'dark' || (pref === 'system' && systemScheme !== 'light');
  const base = isDark ? DARK_PALETTE : LIGHT_PALETTE;
  const cc = clubColors(clubColorsData);

  return {
    ...base,
    club: cc.bg,
    clubInk: cc.ink,
  };
}

export function toneColor(tone: Tone | 'plain', theme: AppPalette): string {
  if (tone === 'good') return theme.good;
  if (tone === 'ok') return theme.warning;
  if (tone === 'bad') return theme.danger;
  return theme.foreground;
}
