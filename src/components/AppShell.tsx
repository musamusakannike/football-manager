"use client";

import { useEffect } from "react";
import { useGameStore, type MainTab } from "@/store/gameStore";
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

const NAV_ITEMS: ReadonlyArray<{ id: MainTab; label: string }> = [
  { id: "home", label: "Home" },
  { id: "squad", label: "Squad" },
  { id: "transfers", label: "Transfers" },
  { id: "league", label: "League" },
  { id: "club", label: "Club" },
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
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-slate-700 dark:bg-[#090d16] dark:text-slate-200">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
        <p className="mt-4 text-sm font-medium">Loading football world database...</p>
      </div>
    );
  }

  if (dbError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-6 text-center dark:bg-[#090d16]">
        <p className="text-base font-bold text-rose-600">Failed to load database</p>
        <p className="mt-2 max-w-md text-xs text-slate-500">{dbError}</p>
      </div>
    );
  }

  if (showDbEditor) {
    return <DatabaseEditorScreen />;
  }

  if (showHelp) {
    return <HelpScreen />;
  }

  if (!career) {
    return <StartScreen />;
  }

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

  return (
    <div className="min-h-screen bg-slate-50 pb-20 text-slate-900 dark:bg-[#090d16] dark:text-slate-100 md:pb-8">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-emerald-600 focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {userClub && (
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold shadow-xs"
                style={{
                  backgroundColor: userClub.colors.primary,
                  color: userClub.colors.secondary,
                }}
              >
                {userClub.shortName}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">{userClub?.name}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {career.currentDate}
              </p>
            </div>
          </div>

          {/* Desktop Nav (5 items max) */}
          {!inLiveMatch && (
            <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
              {NAV_ITEMS.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => setActiveTab(item.id)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      active
                        ? "bg-emerald-600 text-white"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowHelp(true)}
              aria-label="Open Help and Glossary"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Help
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? "Light" : "Dark"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="mx-auto max-w-6xl space-y-4 px-4 py-5">
        {inLiveMatch ? (
          <LiveMatchScreen />
        ) : (
          <>
            <ScreenTipBanner tipKey={currentTipKey} />
            {activeTab === "home" && <HomeScreen />}
            {activeTab === "squad" && (
              <div className="space-y-4">
                <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
                  {(
                    [
                      { id: "roster", label: "Squad Roster" },
                      { id: "tactics", label: "Tactics & Lineup" },
                      { id: "training", label: "Training & Youth" },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSquadSubTab(sub.id)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                        squadSubTab === sub.id
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
                {squadSubTab === "roster" && <SquadScreen />}
                {squadSubTab === "tactics" && <TacticsScreen />}
                {squadSubTab === "training" && <TrainingYouthScreen />}
              </div>
            )}
            {activeTab === "transfers" && <TransfersScreen />}
            {activeTab === "league" && (
              <div className="space-y-4">
                <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
                  {(
                    [
                      { id: "table", label: "Standings & Fixtures" },
                      { id: "cups", label: "Cups" },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setLeagueSubTab(sub.id)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                        leagueSubTab === sub.id
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
                {leagueSubTab === "table" ? <LeagueScreen /> : <CupsScreen />}
              </div>
            )}
            {activeTab === "club" && (
              <div className="space-y-4">
                <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
                  {(
                    [
                      { id: "finances", label: "Finances & Facilities" },
                      { id: "staff", label: "Staff" },
                      { id: "board", label: "Board & History" },
                      { id: "saves", label: "Saves & Settings" },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setClubSubTab(sub.id)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                        clubSubTab === sub.id
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
                {clubSubTab === "finances" && <FinancesScreen />}
                {clubSubTab === "staff" && <StaffScreen />}
                {clubSubTab === "board" && <BoardHistoryScreen />}
                {clubSubTab === "saves" && <ClubScreen />}
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation (5 items max) */}
      {!inLiveMatch && (
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95 md:hidden"
        >
          <div className="grid grid-cols-5">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`py-3 text-center text-xs font-semibold transition ${
                    active
                      ? "border-t-2 border-emerald-500 text-emerald-600 dark:text-emerald-400"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Player Profile Modal */}
      <PlayerProfileModal />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-4 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg dark:bg-emerald-600 md:bottom-5"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
