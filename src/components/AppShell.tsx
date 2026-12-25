"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ComponentType, type CSSProperties } from "react";
import { getNextActionSummary, isSeasonComplete, needsAnswer } from "@/engine";
import { useGameStore } from "@/store/gameStore";
import { clubColors } from "@/ui/color";
import { parsePlace, SECTIONS, type MainTab, type SubTab } from "@/ui/nav";
import { formatDate } from "@/ui/readings";
import { ClubCrest } from "./assets/ProceduralAssets";
import { ManagerBust } from "./assets/ModularArt";
import { BreakingNewsModal } from "./BreakingNewsModal";
import { CelebrationOverlay } from "./CelebrationOverlay";
import { GuideBar } from "./Guide";
import { HomeScreen } from "./HomeScreen";
import { InboxScreen } from "./InboxScreen";
import { MenuSheet } from "./MenuSheet";
import { QuickFind } from "./QuickFind";
import { ScreenTip } from "./ScreenTip";
import { StartScreen } from "./StartScreen";
import { SegmentedTabs } from "./ui/BroadcastPrimitives";
import { Button } from "./ui/Buttons";
import { HomeIcon, MenuIcon, SearchIcon, ShieldIcon, SquadIcon, TransfersIcon, TrophyIcon } from "./ui/Icons";

function ScreenLoading() {
  return (
    <p role="status" className="p-6 text-sm font-semibold text-[var(--muted)]">
      Opening…
    </p>
  );
}

// Only the start screen and the Hub ship with the first load. The rest arrive on demand, and are
// fetched ahead of time once the career is open (see the idle preload below).
const loadPress = () => import("./NewspapersScreen").then((m) => m.NewspapersScreen);
const loadSquad = () => import("./SquadScreen").then((m) => m.SquadScreen);
const loadTactics = () => import("./TacticsScreen").then((m) => m.TacticsScreen);
const loadTraining = () => import("./TrainingScreen").then((m) => m.TrainingScreen);
const loadYouth = () => import("./YouthScreen").then((m) => m.YouthScreen);
const loadTransfers = () => import("./TransfersScreen").then((m) => m.TransfersScreen);
const loadLeague = () => import("./LeagueScreen").then((m) => m.LeagueScreen);
const loadFixtures = () => import("./FixturesScreen").then((m) => m.FixturesScreen);
const loadCups = () => import("./CupsScreen").then((m) => m.CupsScreen);
const loadSaves = () => import("./SavesSheet").then((m) => m.SavesSheet);
const loadSponsors = () => import("./SponsorsScreen").then((m) => m.SponsorsScreen);
const loadFacilities = () => import("./FacilitiesScreen").then((m) => m.FacilitiesScreen);
const loadFinances = () => import("./FinancesScreen").then((m) => m.FinancesScreen);
const loadStaff = () => import("./StaffScreen").then((m) => m.StaffScreen);
const loadBoard = () => import("./BoardHistoryScreen").then((m) => m.BoardHistoryScreen);
const loadLive = () => import("./LiveMatchScreen").then((m) => m.LiveMatchScreen);
const loadProfile = () => import("./PlayerProfileModal").then((m) => m.PlayerProfileModal);

const NewspapersScreen = dynamic(loadPress, { loading: ScreenLoading });
const SquadScreen = dynamic(loadSquad, { loading: ScreenLoading });
const TacticsScreen = dynamic(loadTactics, { loading: ScreenLoading });
const TrainingScreen = dynamic(loadTraining, { loading: ScreenLoading });
const YouthScreen = dynamic(loadYouth, { loading: ScreenLoading });
const TransfersScreen = dynamic(loadTransfers, { loading: ScreenLoading });
const LeagueScreen = dynamic(loadLeague, { loading: ScreenLoading });
const FixturesScreen = dynamic(loadFixtures, { loading: ScreenLoading });
const CupsScreen = dynamic(loadCups, { loading: ScreenLoading });
const SavesSheet = dynamic(loadSaves);
const SponsorsScreen = dynamic(loadSponsors, { loading: ScreenLoading });
const FacilitiesScreen = dynamic(loadFacilities, { loading: ScreenLoading });
const FinancesScreen = dynamic(loadFinances, { loading: ScreenLoading });
const StaffScreen = dynamic(loadStaff, { loading: ScreenLoading });
const BoardHistoryScreen = dynamic(loadBoard, { loading: ScreenLoading });
const LiveMatchScreen = dynamic(loadLive, { loading: ScreenLoading });
const PlayerProfileModal = dynamic(loadProfile);
const DatabaseEditorScreen = dynamic(
  () => import("./DatabaseEditorScreen").then((m) => m.DatabaseEditorScreen),
  { loading: ScreenLoading },
);
const HelpScreen = dynamic(() => import("./HelpScreen").then((m) => m.HelpScreen), {
  loading: ScreenLoading,
});

const PRELOAD = [
  loadLive, loadPress, loadTactics, loadSquad, loadProfile, loadLeague, loadTransfers,
  loadTraining, loadCups, loadFinances, loadStaff, loadBoard, loadSaves, loadYouth, loadFixtures, loadSponsors, loadFacilities,
];

const ICONS: Record<MainTab, typeof HomeIcon> = {
  home: HomeIcon,
  squad: SquadIcon,
  transfers: TransfersIcon,
  league: TrophyIcon,
  club: ShieldIcon,
};

const SCREENS: Record<SubTab, ComponentType> = {
  today: HomeScreen,
  press: NewspapersScreen,
  inbox: InboxScreen,
  roster: SquadScreen,
  tactics: TacticsScreen,
  training: TrainingScreen,
  youth: YouthScreen,
  market: TransfersScreen,
  shortlist: TransfersScreen,
  offers: TransfersScreen,
  history: TransfersScreen,
  table: LeagueScreen,
  fixtures: FixturesScreen,
  cups: CupsScreen,
  finances: FinancesScreen,
  sponsors: SponsorsScreen,
  facilities: FacilitiesScreen,
  staff: StaffScreen,
  board: BoardHistoryScreen,
};

/** Keeps the address bar and the browser's Back button in step with the open screen. */
function useAddressBar(hasCareer: boolean, tab: MainTab, sub: SubTab) {
  const go = useGameStore((s) => s.go);
  const started = useRef(false);

  useEffect(() => {
    if (!hasCareer) {
      if (started.current) window.history.replaceState(null, "", window.location.pathname);
      started.current = false;
      return;
    }
    const hash = `#${tab}/${sub}`;
    if (!started.current) {
      started.current = true;
      const asked = parsePlace(window.location.hash);
      if (asked) go(asked.tab, asked.sub);
      else window.history.replaceState(null, "", hash);
    } else if (window.location.hash !== hash) {
      window.history.pushState(null, "", hash);
    }
  }, [hasCareer, tab, sub, go]);

  useEffect(() => {
    if (!hasCareer) return;
    const onBack = () => {
      const place = parsePlace(window.location.hash);
      if (place) go(place.tab, place.sub);
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, [hasCareer, go]);
}

/** Sits above everything, open sheets included. */
function Toast({ text }: { text: string }) {
  const setToast = useGameStore((s) => s.setToast);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.showPopover?.();
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [text, setToast]);
  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      className="fixed inset-x-4 bottom-24 top-auto m-0 mx-auto w-auto max-w-md rounded-xl border-2 border-[#CA8A04] bg-[#FACC15] px-4 py-3 text-sm font-extrabold text-[#091326] shadow-2xl lg:bottom-6"
    >
      {text}
    </div>
  );
}

export function AppShell() {
  const initApp = useGameStore((s) => s.initApp);
  const ready = useGameStore((s) => s.baseDatabase !== null);
  const dbError = useGameStore((s) => s.dbError);
  const career = useGameStore((s) => s.career);
  const activeTab = useGameStore((s) => s.activeTab);
  const subTabs = useGameStore((s) => s.subTabs);
  const go = useGameStore((s) => s.go);
  const showDbEditor = useGameStore((s) => s.showDbEditor);
  const showHelp = useGameStore((s) => s.showHelp);
  const showSaves = useGameStore((s) => s.showSaves);
  const theme = useGameStore((s) => s.theme);
  const toast = useGameStore((s) => s.toast);
  const isAdvancing = useGameStore((s) => s.isAdvancing);
  const continueDay = useGameStore((s) => s.continueDay);
  const selectedPlayerId = useGameStore((s) => s.selectedPlayerId);

  const [overlay, setOverlay] = useState<"find" | "menu" | null>(null);

  useEffect(() => {
    initApp();
  }, [initApp]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const hasCareer = career !== null;
  const inLiveMatch = Boolean(career?.liveMatch);
  const sub = subTabs[activeTab];
  useAddressBar(hasCareer, activeTab, sub);

  useEffect(() => {
    if (!hasCareer) return;
    const timer = setTimeout(() => PRELOAD.forEach((load) => void load().catch(() => {})), 1200);
    return () => clearTimeout(timer);
  }, [hasCareer]);

  const canSearch = hasCareer && !inLiveMatch && !showHelp && !showDbEditor;
  useEffect(() => {
    if (!canSearch) return;
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, select, textarea");
      const wanted = (e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey));
      if (!wanted || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setOverlay("find");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canSearch]);

  if (dbError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <h1 className="display text-2xl">The game could not load its clubs and players</h1>
        <p className="mt-2 max-w-md text-sm text-[var(--muted)]">
          Check your connection and try again. Your saved careers are safe.
        </p>
        <Button kind="primary" onClick={() => initApp()} className="mt-5">
          Try again
        </Button>
        <p className="mt-5 max-w-md text-xs text-[var(--muted)]">{dbError}</p>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#071021] p-6 text-white">
        <p role="status" className="display text-xl tracking-wider text-[#FACC15]">
          Getting the clubs and players ready…
        </p>
      </div>
    );
  }

  const layers = (
    <>
      {overlay === "find" && <QuickFind onClose={() => setOverlay(null)} />}
      {overlay === "menu" && <MenuSheet onClose={() => setOverlay(null)} />}
      {toast && <Toast key={toast} text={toast} />}
    </>
  );

  if (showDbEditor) return <><DatabaseEditorScreen />{layers}</>;
  if (showHelp) return <><HelpScreen />{layers}</>;
  if (!career) return <><StartScreen onMenu={() => setOverlay("menu")} />{layers}</>;

  const club = career.database.clubs.find((c) => c.id === career.userClubId);
  const colors = clubColors(club?.colors);
  const clubVars = { "--club": colors.bg, "--club-ink": colors.ink } as CSSProperties;
  const section = SECTIONS.find((s) => s.id === activeTab)!;
  const Screen = SCREENS[sub];
  const isToday = sub === "today";
  const waiting = career.news.filter(needsAnswer).length;
  const bids = career.transfers.offers.filter((o) => o.status === "pending" && o.fromClubId === career.userClubId).length;
  const badge = (id: MainTab | SubTab) =>
    id === "home" || id === "inbox" ? waiting : id === "transfers" || id === "offers" ? bids : 0;

  const crest = (size: number) =>
    club && (
      <ClubCrest
        clubId={club.id}
        shortName={club.shortName}
        primary={club.colors.primary}
        secondary={club.colors.secondary}
        reputation={club.reputation}
        size={size}
      />
    );
  const count = (n: number) =>
    n > 0 && (
      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[11px] font-black tabular-nums text-white shadow">
        {n}
        <span className="sr-only"> waiting</span>
      </span>
    );
  const iconButton =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-200 hover:bg-[#162849] hover:text-[#FACC15]";
  const continueButton = !isSeasonComplete(career) && (
    <Button kind="primary" disabled={isAdvancing} onClick={() => continueDay()} className="shrink-0">
      {isAdvancing ? "Moving on…" : getNextActionSummary(career).label}
    </Button>
  );

  return (
    <div style={clubVars} className={inLiveMatch ? "min-h-screen" : "min-h-screen pb-24 lg:pb-0 lg:pl-64"}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#FACC15] focus:px-4 focus:py-3 focus:text-sm focus:font-extrabold focus:text-[#091326]"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar: Bold Deep Navy Rail with Club Crest, Manager Card & Glowing Yellow Active State */}
      {!inLiveMatch && (
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto border-r-2 border-[#21375E] bg-[#0B162C] p-3.5 text-slate-100 shadow-2xl lg:flex">
          <div className="rounded-2xl border border-[#21375E] bg-[#0F1D36] p-3 shadow-inner">
            <div className="flex items-center gap-3">
              {crest(46)}
              <div className="min-w-0">
                <p className="display truncate text-lg leading-tight text-white">{club?.name}</p>
                <p className="mt-0.5 text-xs font-bold text-[#FACC15]">{formatDate(career.currentDate, true)}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2.5 border-t border-[#21375E] pt-2.5">
              <ManagerBust seedId={`mgr_${career.managerName}`} accent="#FACC15" size={36} className="rounded-xl" />
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#94A8C7]">Manager</p>
                <p className="truncate text-xs font-bold text-white">{career.managerName}</p>
              </div>
            </div>
          </div>

          <nav aria-label="Main" className="mt-4 flex-1 space-y-1">
            {SECTIONS.map(({ id, label, subs }) => {
              const Icon = ICONS[id];
              const open = activeTab === id;
              return (
                <div key={id}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => go(id, open ? subs[0].id : undefined)}
                    className={`display flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3 text-left text-base tracking-wide transition-all ${
                      open
                        ? "border-b-2 border-[#CA8A04] bg-[#FACC15] text-[#091326] shadow-[0_0_20px_rgba(250,204,21,0.28)]"
                        : "text-[#94A8C7] hover:bg-[#162849] hover:text-white"
                    }`}
                  >
                    <Icon size={20} strokeWidth={open ? 2.4 : 1.9} />
                    <span className="flex-1">{label}</span>
                    {!open && count(badge(id))}
                  </button>
                  {open && (
                    <ul className="mb-2 mt-1.5 ml-5 space-y-0.5 border-l-2 border-[#345388] pl-3">
                      {subs.map((x) => {
                        const isCur = sub === x.id;
                        return (
                          <li key={x.id}>
                            <button
                              type="button"
                              aria-current={isCur ? "page" : undefined}
                              onClick={() => go(id, x.id)}
                              className={`flex min-h-[38px] w-full items-center justify-between rounded-lg px-3 text-left text-sm transition-colors ${
                                isCur
                                  ? "bg-[#2563EB] font-extrabold text-white shadow-sm"
                                  : "font-semibold text-[#94A8C7] hover:bg-[#162849] hover:text-white"
                              }`}
                            >
                              {x.label}
                              {count(badge(x.id))}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="mt-4 space-y-1 border-t border-[#21375E] pt-3 text-sm font-bold text-[#94A8C7]">
            <button
              type="button"
              onClick={() => setOverlay("find")}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-[#162849] hover:text-white"
            >
              <SearchIcon size={20} />
              <span className="flex-1">Find player / screen</span>
              <kbd className="rounded bg-[#162849] px-1.5 py-0.5 font-sans text-xs text-[#FACC15]">/</kbd>
            </button>
            <button
              type="button"
              onClick={() => setOverlay("menu")}
              className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-left hover:bg-[#162849] hover:text-white"
            >
              <MenuIcon size={20} />
              Menu &amp; Settings
            </button>
          </div>
        </aside>
      )}

      {/* Phones & Tablets Top Header (and all sizes during live match) */}
      <header className={`sticky top-0 z-30 border-b-2 border-[#21375E] bg-[#0B162C] text-white shadow-md ${inLiveMatch ? "" : "lg:hidden"}`}>
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-1.5 pl-3 pr-1.5 sm:pl-4">
          {crest(34)}
          <div className="ml-1.5 min-w-0 flex-1">
            <p className="display truncate text-base leading-tight text-white">{club?.name}</p>
            <p className="truncate text-xs font-bold text-[#FACC15]">{formatDate(career.currentDate)}</p>
          </div>
          {!inLiveMatch && !isToday && continueButton}
          {!inLiveMatch && (
            <button type="button" onClick={() => setOverlay("find")} aria-label="Find a player or screen" className={iconButton}>
              <SearchIcon size={20} />
            </button>
          )}
          <button type="button" onClick={() => setOverlay("menu")} aria-label="Menu" className={iconButton}>
            <MenuIcon size={20} />
          </button>
        </div>
      </header>

      <main id="main-content" className={`mx-auto px-3 py-4 sm:px-6 ${inLiveMatch ? "max-w-6xl" : "max-w-5xl lg:py-7"}`}>
        {inLiveMatch ? (
          <LiveMatchScreen />
        ) : (
          <>
            <SegmentedTabs
              ariaLabel={`${section.label} sections`}
              className="-mx-3 mb-4 px-3 sm:mx-0 sm:px-0 lg:hidden"
              value={sub}
              onChange={(id) => go(activeTab, id)}
              items={section.subs.map((x) => ({ id: x.id as SubTab, label: x.label, count: badge(x.id) }))}
            />
            {!isToday && (
              <>
                <div className="mb-5 hidden items-center justify-between gap-4 lg:flex">
                  <h1 className="display text-4xl tracking-wide">{section.subs.find((x) => x.id === sub)?.label}</h1>
                  {continueButton}
                </div>
                <GuideBar />
                <ScreenTip tipKey={sub} />
              </>
            )}
            <div key={sub} className="animate-broadcast-in">
              <Screen />
            </div>
          </>
        )}
      </main>

      {/* Mobile & Tablet 70px Deep Navy Bottom Dock with Vivid Yellow Active Pill */}
      {!inLiveMatch && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-[#21375E] bg-[#0B162C] pb-[env(safe-area-inset-bottom)] text-white shadow-[0_-10px_30px_rgba(2,8,23,0.6)] lg:hidden"
        >
          <div className="mx-auto grid h-[70px] max-w-xl grid-cols-5 items-center gap-1 px-1.5">
            {SECTIONS.map(({ id, label }) => {
              const Icon = ICONS[id];
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => go(id)}
                  className={`relative flex h-[56px] flex-col items-center justify-center gap-0.5 rounded-xl transition-all -outline-offset-2 ${
                    active
                      ? "border-b-2 border-[#CA8A04] bg-[#FACC15] text-[#091326] shadow-md"
                      : "text-[#94A8C7] hover:bg-[#162849] hover:text-white"
                  }`}
                >
                  <Icon size={23} strokeWidth={active ? 2.4 : 1.9} />
                  <span className="display text-[11px] tracking-wider leading-none">{label}</span>
                  <span className="absolute right-1.5 top-1">{count(badge(id))}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {showSaves && <SavesSheet />}
      {selectedPlayerId && <PlayerProfileModal key={selectedPlayerId} />}
      {!inLiveMatch && <BreakingNewsModal />}
      {!inLiveMatch && <CelebrationOverlay />}
      {layers}
    </div>
  );
}
