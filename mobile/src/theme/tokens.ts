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
  good: string;
  warning: string;
  danger: string;
  onStatus: string;
  club: string;
  clubInk: string;
}

export const LIGHT_PALETTE: Omit<AppPalette, 'club' | 'clubInk'> = {
  mode: 'light',
  background: '#eceeeb',
  surface: '#ffffff',
  surface2: '#f2f4f1',
  surfaceHover: '#e9ece8',
  foreground: '#17201b',
  muted: '#59645d',
  border: '#dfe3de',
  borderStrong: '#bcc4bd',
  accent: '#17201b',
  accentContrast: '#ffffff',
  good: '#1a7444',
  warning: '#8f5600',
  danger: '#b4281f',
  onStatus: '#ffffff',
};

export const DARK_PALETTE: Omit<AppPalette, 'club' | 'clubInk'> = {
  mode: 'dark',
  background: '#131614',
  surface: '#1d211e',
  surface2: '#272c28',
  surfaceHover: '#2e342f',
  foreground: '#edf0ec',
  muted: '#a2aca4',
  border: '#30362f',
  borderStrong: '#4d564e',
  accent: '#edf0ec',
  accentContrast: '#171b18',
  good: '#74c794',
  warning: '#e2ab55',
  danger: '#f28b7e',
  onStatus: '#171b18',
};

import { getDatabaseIndexes } from '@/engine';

export function useAppTheme(): AppPalette {
  const systemScheme = useColorScheme();
  const pref = useGameStore((s) => s.themePreference);
  const clubColorsData = useGameStore((s) =>
    s.career ? getDatabaseIndexes(s.career.database).clubsById.get(s.career.userClubId)?.colors : undefined
  );

  const isDark = pref === 'dark' || (pref === 'system' && systemScheme === 'dark');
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
