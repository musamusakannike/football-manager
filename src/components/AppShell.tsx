"use client";

import { useEffect, type CSSProperties } from "react";
import { useGameStore, type MainTab } from "@/store/gameStore";
import { ClubCrest } from "./assets/ProceduralAssets";
import {
  HelpIcon,
  HomeIcon,
  MoonIcon,
  ShieldIcon,
  SoundOffIcon,
  SoundOnIcon,
  SquadIcon,
  SunIcon,
  TransfersIcon,
  TrophyIcon,
} from "./ui/Icons";
import { SegmentedTabs } from "./ui/BroadcastPrimitives";
import { StartScreen } from "./StartScreen";
import { HomeScreen } from "./HomeScreen";
import { SquadScreen } from "./SquadScreen";
import { TacticsScreen } from "./TacticsScreen";
import { TrainingYouthScreen } from "./TrainingYouthScreen";
import { TransfersScreen } from "./TransfersScreen";
import { LeagueScreen } from "./LeagueScreen";
import { CupsScreen } from "./CupsScreen";
import { ClubScreen } from "./ClubScreen";
import { FinancesScreen } from "./FinancesScreen";
import { StaffScreen } from "./StaffScreen";
import { BoardHistoryScreen } from "./BoardHistoryScreen";
import { LiveMatchScreen } from "./LiveMatchScreen";
import { PlayerProfileModal } from "./PlayerProfileModal";
import { DatabaseEditorScreen } from "./DatabaseEditorScreen";
import { HelpScreen } from "./HelpScreen";
import { ScreenTipBanner } from "./ScreenTipBanner";

const NAV_ITEMS: ReadonlyArray<{ id: MainTab; label: string; Icon: typeof HomeIcon }> = [
  { id: "home", label: "Hub", Icon: HomeIcon },
  { id: "squad", label: "Squad", Icon: SquadIcon },
  { id: "transfers", label: "Market", Icon: TransfersIcon },
  { id: "league", label: "League", Icon: TrophyIcon },
  { id: "club", label: "Club", Icon: ShieldIcon },
];

export function AppShell() {
  const initApp = useGameStore((s) => s.initApp);
  const isLoadingDb = useGameStore((s) => s.isLoadingDb);
  const dbError = useGameStore((s) => s.dbError);
  const career = useGameStore((s) => s.career);
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const squadSubTab = useGameStore((s) => s.squadSubTab);
  const setSquadSubTab = useGameStore((s) => s.setSquadSubTab);
  const leagueSubTab = useGameStore((s) => s.leagueSubTab);
  const setLeagueSubTab = useGameStore((s) => s.setLeagueSubTab);
  const clubSubTab = useGameStore((s) => s.clubSubTab);
  const setClubSubTab = useGameStore((s) => s.setClubSubTab);
  const showDbEditor = useGameStore((s) => s.showDbEditor);
  const showHelp = useGameStore((s) => s.showHelp);
  const setShowHelp = useGameStore((s) => s.setShowHelp);
  const theme = useGameStore((s) => s.theme);
  const toggleTheme = useGameStore((s) => s.toggleTheme);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const toast = useGameStore((s) => s.toast);
  const setToast = useGameStore((s) => s.setToast);

  useEffect(() => {
    initApp();
  }, [initApp]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast, setToast]);

  if (isLoadingDb) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--background)] p-6 text-[var(--foreground)]">
        <div className="h-9 w-9 animate-spin border-2 border-[var(--accent)] border-t-transparent" />
        <p className="mt-4 font-mono text-xs uppercase tracking-widest text-[var(--muted)]">
          Initializing Touchline World Database...
        </p>
      </div>
    );
  }

  if (dbError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--background)] p-6 text-center">
        <p className="text-base font-extrabold text-rose-500">Database Initialization Failed</p>
        <p className="mt-2 max-w-md text-xs text-[var(--muted)]">{dbError}</p>
      </div>
    );
  }

  if (showDbEditor) return <DatabaseEditorScreen />;
  if (showHelp) return <HelpScreen />;
  if (!career) return <StartScreen />;

  const userClub = career.database.clubs.find((c) => c.id === career.userClubId);
  const inLiveMatch = Boolean(career.liveMatch);

  const currentTipKey =
    activeTab === "home"
      ? "home"
      : activeTab === "transfers"
        ? "transfers"
        : activeTab === "squad"
          ? `squad_${squadSubTab}`
          : activeTab === "league"
            ? `league_${leagueSubTab}`
            : `club_${clubSubTab}`;

  const clubVars = {
    "--club-primary": userClub?.colors.primary ?? "#00E5A0",
    "--club-secondary": userClub?.colors.secondary ?? "#FFFFFF",
  } as CSSProperties;

  return (
    <div
      style={clubVars}
      className="min-h-screen bg-[var(--background)] pb-20 text-[var(--foreground)] md:pb-8"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:text-xs focus:font-extrabold focus:text-[var(--accent-contrast)]"
      >
        Skip to main content
      </a>

      {/* Club color identity top rail */}
      <div className="h-1 w-full" style={{ backgroundColor: userClub?.colors.primary ?? "#00E5A0" }} />

      {/* Broadcast Control Room Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {userClub && (
              <ClubCrest
                clubId={userClub.id}
                shortName={userClub.shortName}
                primary={userClub.colors.primary}
                secondary={userClub.colors.secondary}
                reputation={userClub.reputation}
                size={34}
              />
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight leading-tight">
                {userClub?.name}
              </p>
              <p className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
                {career.currentDate} · S{career.season}/{String(career.season + 1).slice(-2)}
              </p>
            </div>
          </div>

          {/* Desktop Primary Navigation */}
          {!inLiveMatch && (
            <nav aria-label="Main navigation" className="hidden items-center md:flex">
              {NAV_ITEMS.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => setActiveTab(id)}
                    className={`flex min-h-[44px] items-center gap-1.5 border-b-2 px-3.5 text-xs font-bold uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      active
                        ? "border-[var(--accent)] text-[var(--accent)]"
                        : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <Icon size={14} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Utility Controls */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? "Mute matchday audio" : "Enable matchday audio"}
              title={soundEnabled ? "Audio On" : "Audio Off"}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {soundEnabled ? <SoundOnIcon size={15} /> : <SoundOffIcon size={15} />}
            </button>
            <button
              type="button"
              onClick={() => setShowHelp(true)}
              aria-label="Open Help and Glossary"
              title="Help & Glossary"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <HelpIcon size={15} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              title={theme === "dark" ? "Light Theme" : "Dark Theme"}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {theme === "dark" ? <SunIcon size={15} /> : <MoonIcon size={15} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-4 animate-broadcast-in">
        {inLiveMatch ? (
          <LiveMatchScreen />
        ) : (
          <>
            <ScreenTipBanner tipKey={currentTipKey} />
            {activeTab === "home" && <HomeScreen />}
            {activeTab === "squad" && (
              <div className="space-y-4">
                <SegmentedTabs
                  ariaLabel="Squad sections"
                  value={squadSubTab}
                  onChange={setSquadSubTab}
                  items={[
                    { id: "roster", label: "Roster" },
                    { id: "tactics", label: "Tactics Board" },
                    { id: "training", label: "Training & Youth" },
                  ]}
                />
                {squadSubTab === "roster" && <SquadScreen />}
                {squadSubTab === "tactics" && <TacticsScreen />}
                {squadSubTab === "training" && <TrainingYouthScreen />}
              </div>
            )}
            {activeTab === "transfers" && <TransfersScreen />}
            {activeTab === "league" && (
              <div className="space-y-4">
                <SegmentedTabs
                  ariaLabel="Competition sections"
                  value={leagueSubTab}
                  onChange={setLeagueSubTab}
                  items={[
                    { id: "table", label: "Standings & Schedule" },
                    { id: "cups", label: "Knockout Cups" },
                  ]}
                />
                {leagueSubTab === "table" ? <LeagueScreen /> : <CupsScreen />}
              </div>
            )}
            {activeTab === "club" && (
              <div className="space-y-4">
                <SegmentedTabs
                  ariaLabel="Club operations sections"
                  value={clubSubTab}
                  onChange={setClubSubTab}
                  items={[
                    { id: "finances", label: "Finances" },
                    { id: "staff", label: "Staff" },
                    { id: "board", label: "Board & History" },
                    { id: "saves", label: "Saves" },
                  ]}
                />
                {clubSubTab === "finances" && <FinancesScreen />}
                {clubSubTab === "staff" && <StaffScreen />}
                {clubSubTab === "board" && <BoardHistoryScreen />}
                {clubSubTab === "saves" && <ClubScreen />}
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation (44px+ touch targets) */}
      {!inLiveMatch && (
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] md:hidden"
        >
          <div className="grid grid-cols-5">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setActiveTab(id)}
                  className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 border-t-2 text-[10px] font-bold uppercase tracking-wider transition ${
                    active
                      ? "border-[var(--accent)] text-[var(--accent)]"
                      : "border-transparent text-[var(--muted)]"
                  }`}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <PlayerProfileModal />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-3 z-50 border-l-4 border-[var(--accent)] bg-[var(--surface)] px-4 py-2.5 text-xs font-bold text-[var(--foreground)] shadow-lg ring-1 ring-[var(--border)] md:bottom-5 md:right-5"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
