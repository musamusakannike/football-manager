import React, { useEffect } from 'react';
import { Redirect, router, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { needsAnswer } from '@/engine';
import { useGameStore } from '@/store/gameStore';
import { useAppTheme } from '@/theme/tokens';

const TAB_ROUTES = {
  home: '/(tabs)',
  squad: '/(tabs)/squad',
  transfers: '/(tabs)/transfers',
  league: '/(tabs)/league',
  club: '/(tabs)/club',
} as const;

export default function CareerTabsLayout() {
  const theme = useAppTheme();
  const hasCareer = useGameStore((s) => s.career !== null);
  const hasLiveMatch = useGameStore((s) => Boolean(s.career?.liveMatch));
  const inboxAlerts = useGameStore((s) =>
    s.career ? s.career.news.filter(needsAnswer).length : 0
  );
  const offerAlerts = useGameStore((s) =>
    s.career
      ? s.career.transfers.offers.filter(
          (o) => o.status === 'pending' && o.fromClubId === s.career!.userClubId
        ).length
      : 0
  );
  const navRequest = useGameStore((s) => s.navRequest);
  const clearNavRequest = useGameStore((s) => s.clearNavRequest);

  useEffect(() => {
    if (!navRequest) return;
    router.navigate(TAB_ROUTES[navRequest.tab]);
    clearNavRequest();
  }, [navRequest, clearNavRequest]);

  if (!hasCareer) {
    return <Redirect href="/" />;
  }
  if (hasLiveMatch) {
    return <Redirect href="/live-match" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.muted,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.borderStrong,
          borderTopWidth: 2,
          height: 70,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '900',
          letterSpacing: 0.6,
          textTransform: 'uppercase',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Hub',
          tabBarBadge: inboxAlerts > 0 ? inboxAlerts : undefined,
          tabBarBadgeStyle: { backgroundColor: theme.breakingRed, color: '#FFFFFF', fontWeight: '900' },
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={24} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="squad"
        options={{
          title: 'Squad',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'people' : 'people-outline'} size={24} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="transfers"
        options={{
          title: 'Market',
          tabBarBadge: offerAlerts > 0 ? offerAlerts : undefined,
          tabBarBadgeStyle: { backgroundColor: theme.breakingRed, color: '#FFFFFF', fontWeight: '900' },
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'swap-horizontal' : 'swap-horizontal-outline'} size={24} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="league"
        options={{
          title: 'League',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'trophy' : 'trophy-outline'} size={24} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="club"
        options={{
          title: 'Club',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'shield' : 'shield-outline'} size={24} color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
