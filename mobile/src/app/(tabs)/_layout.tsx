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
        tabBarActiveTintColor: theme.foreground,
        tabBarInactiveTintColor: theme.muted,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Hub',
          tabBarBadge: inboxAlerts > 0 ? inboxAlerts : undefined,
          tabBarBadgeStyle: { backgroundColor: theme.danger, color: theme.onStatus },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="squad"
        options={{
          title: 'Squad',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="people-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="transfers"
        options={{
          title: 'Market',
          tabBarBadge: offerAlerts > 0 ? offerAlerts : undefined,
          tabBarBadgeStyle: { backgroundColor: theme.danger, color: theme.onStatus },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="swap-horizontal-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="league"
        options={{
          title: 'League',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="trophy-outline" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="club"
        options={{
          title: 'Club',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="shield-outline" size={size} color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
