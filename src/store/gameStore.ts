"use client";

import { create } from "zustand";
import {
  BundledSource,
  IndexedDbSaveStorage,
  acceptJobOffer,
  advanceDay,
  advanceToNextBeat,
  calculatePlayerOverall,
  getPlayerAvailability,
  markNewsRead,
  playerName,
  resolveStoryChoice,
  advanceMatchToMinute,
  answerPressQuestion,
  applyMatchMentality,
  applyMatchSubstitution,
  applyPatchToTactics,
  applyTacticalChange,
  applyTeamTalk,
  applyTouchlineShout,
  commitLiveMatchResult,
  commitPendingRoundResults,
  createNewCareer,
  createSaveEnvelope,
  getDatabaseIndexes,
  simulatePendingRoundChunk,
  exerciseLoanOption,
  exportDatabase,
  exportSaveToJson,
  fireStaff,
  hireStaff,
  importSaveFromJson,
  loadDatabases,
  loadDatabasesSafe,
  migrateGameState,
  normalizeTactics,
  pickBestUserXI,
  promoteYouthProspect,
  releasePlayer,
  removeMentoringPair,
  renewPlayerContract,
  respondToIncomingOffer,
  rolloverSeason,
  scoutPlayer,
  setMentoringPair,
  setTrainingPlan,
  setUserTactics,
  signBosmanPreContract,
  signSponsorDeal,
  startScoutAssignment,
  startTransferNegotiation,
  stepMatchMinute,
  submitNegotiationCounter,
  submitTransferOffer,
  toggleFogOfWar,
  toggleShortlist,
  upgradeFacility,
  walkAwayNegotiation,
  type DatabaseFile,
  type DealClauses,
  type FacilityKey,
  type FormationId,
  type StoryTarget,
  type GameDatabase,
  type GameState,
  type Mentality,
  type NegotiationThread,
  type PressTone,
  type SaveSlotMetadata,
  type ScoutFocus,
  type SquadRole,
  type TacticalChangePatch,
  type TeamTalkTone,
  type TouchlineShout,
  type TrainingFocus,
  type TrainingIntensity,
  type TransferDealType,
} from "@/engine";
import { FIRST_SUBS, type MainTab, type SubTab, type SubTabs } from "@/ui/nav";

export type ThemeMode = "light" | "dark";

export interface TutorialSteps {
  pickTeam: boolean;
  setTactic: boolean;
  decide: boolean;
  playMatch: boolean;
  /** Made a substitution or a touchline shout during a match. */
  coach: boolean;
}

const TARGETS: Record<StoryTarget, [MainTab, SubTab]> = {
  squad: ["squad", "roster"],
  tactics: ["squad", "tactics"],
  training: ["squad", "training"],
  market: ["transfers", "market"],
  offers: ["transfers", "offers"],
  table: ["league", "table"],
  cups: ["league", "cups"],
  board: ["club", "board"],
  finances: ["club", "finances"],
};

const FRESH_TUTORIAL: TutorialSteps = {
  pickTeam: false,
  setTactic: false,
  decide: false,
  playMatch: false,
  coach: false,
};

const storage = new IndexedDbSaveStorage();
const TUTORIAL_STORAGE_KEY = "fm-tutorial-state-v2";
const TIPS_STORAGE_KEY = "fm-seen-tips-v1";
const BREAKING_STORAGE_KEY = "fm-dismissed-breaking-v1";
const ACTIVE_SLOT_STORAGE_KEY = "fm-active-slot-v1";
const SOUND_STORAGE_KEY = "fm-sound-enabled-v1";

function loadPersistedBreakingNews(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(BREAKING_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function savePersistedBreakingNews(ids: Record<string, boolean>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BREAKING_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

function loadPersistedTips(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(TIPS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function savePersistedTips(tips: Record<string, boolean>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TIPS_STORAGE_KEY, JSON.stringify(tips));
  } catch {
    // Ignore storage quota errors
  }
}

function loadPersistedTutorial(): { dismissed: boolean; steps: TutorialSteps } {
  const fallback = {
    dismissed: false,
    steps: FRESH_TUTORIAL,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as { dismissed: boolean; steps: TutorialSteps }) : fallback;
  } catch {
    return fallback;
  }
}

function savePersistedTutorial(data: { dismissed: boolean; steps: TutorialSteps }): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function setPersistedActiveSlot(slotId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (slotId) window.localStorage.setItem(ACTIVE_SLOT_STORAGE_KEY, slotId);
    else window.localStorage.removeItem(ACTIVE_SLOT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function getPersistedActiveSlot(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_SLOT_STORAGE_KEY);
  } catch {
    return null;
  }
}

function loadPersistedSound(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

let pendingPersistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersistCareer(
  get: () => GameStore,
  immediate = false,
): void {
  const doSave = () => {
    const { career, activeSlotId, saveSlots } = get();
    if (!career || !activeSlotId) return;
    const existing = saveSlots.find((s) => s.slotId === activeSlotId);
    const club = career.database.clubs.find((c) => c.id === career.userClubId);
    const saveName = existing?.saveName ?? `${club?.name ?? "Career"} (${career.managerName})`;
    storage
      .save(createSaveEnvelope({ slotId: activeSlotId, saveName, state: career }))
      .then(() => get().refreshSaveSlots())
      .catch(() => {});
  };

  if (pendingPersistTimer) {
    clearTimeout(pendingPersistTimer);
    pendingPersistTimer = null;
  }

  if (immediate) {
    doSave();
  } else {
    pendingPersistTimer = setTimeout(() => {
      pendingPersistTimer = null;
      doSave();
    }, 220);
  }
}

let simWorker: Worker | null = null;
let simWorkerReqId = 0;

function getSimWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") return null;
  if (!simWorker) {
    try {
      simWorker = new Worker(new URL("../workers/simWorker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      simWorker = null;
    }
  }
  return simWorker;
}

function scheduleBackgroundPendingRound(
  set: (partial: Partial<GameStore>) => void,
  get: () => GameStore,
): void {
  const snapshot = get().career;
  const pending = snapshot?.pendingRound;
  if (!snapshot || !pending || pending.fixtureIds.length === 0) return;

  const batchDate = pending.date;
  const worker = getSimWorker();

  const runChunkedFallback = () => {
    const tick = () => {
      const cur = get().career;
      if (!cur?.pendingRound || cur.pendingRound.date !== batchDate) return;
      const next = simulatePendingRoundChunk(cur, 14);
      set({ career: next });
      if (next.pendingRound) {
        setTimeout(tick, 4);
      } else {
        schedulePersistCareer(get, false);
      }
    };
    setTimeout(tick, 16);
  };

  if (!worker) {
    runChunkedFallback();
    return;
  }

  const reqId = ++simWorkerReqId;
  const handleMessage = (ev: MessageEvent) => {
    if (ev.data?.requestId !== reqId) return;
    worker.removeEventListener("message", handleMessage);
    worker.removeEventListener("error", handleError);
    const latest = get().career;
    if (!latest?.pendingRound || latest.pendingRound.date !== batchDate) return;
    const committed = commitPendingRoundResults(
      latest,
      ev.data.completedResults,
      ev.data.updatedTactics,
    );
    set({ career: committed });
    schedulePersistCareer(get, false);
  };

  const handleError = () => {
    worker.removeEventListener("message", handleMessage);
    worker.removeEventListener("error", handleError);
    runChunkedFallback();
  };

  worker.addEventListener("message", handleMessage);
  worker.addEventListener("error", handleError);
  try {
    worker.postMessage({
      requestId: reqId,
      state: snapshot,
      fixtureIds: pending.fixtureIds,
    });
  } catch {
    worker.removeEventListener("message", handleMessage);
    worker.removeEventListener("error", handleError);
    runChunkedFallback();
  }
}

/** Opens the user's matchday immediately and runs other fixtures off the UI thread. */
async function runCalendar(
  set: (partial: Partial<GameStore>) => void,
  get: () => GameStore,
  advance: (state: GameState) => GameState,
): Promise<void> {
  const career = get().career;
  if (!career || get().isAdvancing) return;
  set({ isAdvancing: true });
  await new Promise((resolve) => setTimeout(resolve, 16));
  let hasPending = false;
  try {
    // Answers given while waiting for the paint must not be lost.
    const current = get().career;
    if (current) {
      const next = advance(current);
      hasPending = Boolean(next.pendingRound);
      set({ career: next });
    }
  } finally {
    set({ isAdvancing: false });
  }
  if (hasPending) {
    scheduleBackgroundPendingRound(set, get);
  }
  // Persist immediately (including when opening a live match so refresh works from minute 0!)
  schedulePersistCareer(get, true);
}

interface GameStore {
  baseDatabase: GameDatabase | null;
  isLoadingDb: boolean;
  dbError: string | null;

  career: GameState | null;
  activeSlotId: string | null;
  saveSlots: SaveSlotMetadata[];

  activeTab: MainTab;
  /** Which part of each section is open. Sections remember where you were. */
  subTabs: SubTabs;
  showDbEditor: boolean;
  showHelp: boolean;
  showSaves: boolean;
  /** True while the calendar is being simulated. */
  isAdvancing: boolean;
  theme: ThemeMode;
  soundEnabled: boolean;
  selectedPlayerId: string | null;
  toast: string | null;

  tutorialDismissed: boolean;
  tutorialSteps: TutorialSteps;
  seenScreenTips: Record<string, boolean>;
  dismissedBreakingNewsIds: Record<string, boolean>;
  seenLineupRevealIds: Record<string, boolean>;

  initApp: () => Promise<void>;
  refreshSaveSlots: () => Promise<void>;
  startNewCareer: (
    managerName: string,
    clubId: string,
    options?: { fogOfWar?: boolean; includeSecondTiers?: boolean },
  ) => Promise<void>;
  saveCareer: (slotId: string, saveName: string) => Promise<void>;
  loadCareer: (slotId: string) => Promise<void>;
  deleteCareer: (slotId: string) => Promise<void>;
  exportActiveCareerJson: () => string | null;
  importCareerJson: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  exitToMenu: () => void;

  continueDay: () => Promise<void>;
  continueOneDay: () => Promise<void>;
  answerStory: (newsId: string, choiceId: string) => void;
  readStory: (newsId: string) => void;
  openTarget: (target: StoryTarget) => void;
  dismissCelebration: () => void;
  stepMatch: (minutes: number) => void;
  simMatchToEnd: () => void;
  setLiveMentality: (mentality: Mentality) => void;
  applyLiveTactics: (patch: TacticalChangePatch) => void;
  sendLiveTeamTalk: (tone: TeamTalkTone, phase: "pre_match" | "halftime") => void;
  sendLiveShout: (shout: TouchlineShout) => { ok: boolean; reason?: string };
  answerLivePress: (questionId: string, tone: PressTone) => void;
  dismissAssistantNote: (noteId: string) => void;
  makeLiveSubstitution: (outPlayerId: string, inPlayerId: string) => { ok: boolean; reason?: string };
  finishLiveMatch: () => Promise<void>;

  setFormation: (formation: FormationId) => void;
  setMentality: (mentality: Mentality) => void;
  updateClubTacticsPatch: (patch: TacticalChangePatch) => void;
  pickBestXI: () => void;
  swapSquadPlayers: (playerAId: string, playerBId: string) => void;

  scoutPlayerAction: (playerId: string) => void;
  toggleShortlistAction: (playerId: string) => void;
  submitBidAction: (params: {
    playerId: string;
    type: TransferDealType;
    feeEur: number;
    proposedWageEur: number;
    proposedYears: number;
    loanWageSharePct?: number;
  }) => { ok: boolean; message: string };
  startNegotiationAction: (params: {
    playerId: string;
    type: TransferDealType;
    feeEur: number;
    proposedWageEur: number;
    proposedYears: number;
    loanWageSharePct?: number;
    squadRole?: SquadRole;
    clauses?: DealClauses;
  }) => { ok: boolean; message: string; thread?: NegotiationThread };
  counterNegotiationAction: (
    threadId: string,
    patch: {
      feeEur?: number;
      wageEur?: number;
      years?: number;
      loanWageSharePct?: number;
      squadRole?: SquadRole;
      clauses?: DealClauses;
    },
  ) => { ok: boolean; message: string };
  walkAwayNegotiationAction: (threadId: string) => void;
  signBosmanAction: (params: {
    playerId: string;
    proposedWageEur: number;
    years: number;
    squadRole?: SquadRole;
  }) => { ok: boolean; message: string };
  exerciseLoanOptionAction: (playerId: string) => { ok: boolean; message: string };
  startScoutAssignmentAction: (params: {
    leagueId?: string;
    positionGroup?: "GK" | "DEF" | "MID" | "FWD";
    focus: ScoutFocus;
  }) => { ok: boolean; message: string };
  toggleFogOfWarAction: (enabled: boolean) => void;
  setMentoringPairAction: (mentorId: string, menteeId: string) => { ok: boolean; message: string };
  removeMentoringPairAction: (menteeId: string) => void;
  renewContractAction: (playerId: string, proposedWageEur: number, years: number) => { ok: boolean; message: string };
  releasePlayerAction: (playerId: string) => { ok: boolean; message: string };
  respondOfferAction: (offerId: string, accept: boolean) => { ok: boolean; message: string };

  upgradeFacilityAction: (facility: FacilityKey) => { ok: boolean; message: string };
  signSponsorAction: (offerId: string) => { ok: boolean; message: string };
  hireStaffAction: (staffId: string) => { ok: boolean; message: string };
  fireStaffAction: (staffId: string) => { ok: boolean; message: string };
  setTrainingPlanAction: (focus: TrainingFocus, intensity: TrainingIntensity) => void;
  promoteYouthAction: (prospectId: string) => { ok: boolean; message: string };

  rolloverSeasonAction: () => Promise<void>;
  acceptJobOfferAction: (offerId: string) => { ok: boolean; message: string };

  setShowDbEditor: (open: boolean) => void;
  setShowHelp: (open: boolean) => void;
  applyCustomDatabase: (dbFile: DatabaseFile) => Promise<{ ok: boolean; error?: string }>;
  resetBaseDatabase: () => Promise<void>;

  completeTutorialStep: (step: keyof TutorialSteps) => void;
  skipTutorial: () => void;
  replayTutorial: () => void;
  dismissScreenTip: (tipKey: string) => void;
  resetScreenTips: () => void;
  dismissBreakingNews: (breakingNewsId: string) => void;
  markLineupRevealSeen: (fixtureId: string) => void;

  /** Opens a place in the game. Without `sub`, the section opens where it was left. */
  go: (tab: MainTab, sub?: SubTab) => void;
  setShowSaves: (open: boolean) => void;
  setSelectedPlayerId: (playerId: string | null) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleSound: () => void;
  setToast: (msg: string | null) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  baseDatabase: null,
  isLoadingDb: false,
  dbError: null,

  career: null,
  activeSlotId: null,
  saveSlots: [],

  activeTab: "home",
  subTabs: FIRST_SUBS,
  showDbEditor: false,
  showHelp: false,
  showSaves: false,
  isAdvancing: false,
  theme: "dark",
  soundEnabled: false,
  selectedPlayerId: null,
  toast: null,

  tutorialDismissed: false,
  tutorialSteps: FRESH_TUTORIAL,
  seenScreenTips: {},
  dismissedBreakingNewsIds: {},
  seenLineupRevealIds: {},

  initApp: async () => {
    if (get().baseDatabase || get().isLoadingDb) return;
    set({ isLoadingDb: true, dbError: null });

    try {
      const savedTheme =
        typeof window !== "undefined"
          ? (window.localStorage.getItem("fm-theme") as ThemeMode | null)
          : null;
      const persistedTut = loadPersistedTutorial();
      const persistedTips = loadPersistedTips();
      const persistedBreaking = loadPersistedBreakingNews();
      const persistedSound = loadPersistedSound();
      set({
        ...(savedTheme === "light" || savedTheme === "dark" ? { theme: savedTheme } : { theme: "dark" }),
        soundEnabled: persistedSound,
        tutorialDismissed: persistedTut.dismissed,
        tutorialSteps: persistedTut.steps,
        seenScreenTips: persistedTips,
        dismissedBreakingNewsIds: persistedBreaking,
      });

      const [db, slots] = await Promise.all([
        loadDatabases([new BundledSource()]),
        storage.listSlots().catch(() => [] as SaveSlotMetadata[]),
      ]);

      // Pick up exactly where the manager left off, including in the middle of a match
      let restoredCareer: GameState | null = null;
      let restoredSlotId: string | null = null;
      const persistedSlotId = getPersistedActiveSlot();
      if (persistedSlotId) {
        const envelope = await storage.load(persistedSlotId).catch(() => null);
        if (envelope?.state) {
          restoredCareer = migrateGameState(envelope.state, envelope.saveSchemaVersion);
          restoredSlotId = persistedSlotId;
        }
      }

      set({
        baseDatabase: db,
        saveSlots: slots,
        isLoadingDb: false,
        ...(restoredCareer
          ? {
              career: restoredCareer,
              activeSlotId: restoredSlotId,
              toast: restoredCareer.liveMatch ? "Back to the match." : null,
            }
          : {}),
      });
    } catch (err) {
      set({
        dbError: err instanceof Error ? err.message : "Failed to load game database.",
        isLoadingDb: false,
      });
    }
  },

  refreshSaveSlots: async () => {
    try {
      const slots = await storage.listSlots();
      set({ saveSlots: slots });
    } catch {
      // Ignore storage errors when unavailable
    }
  },

  startNewCareer: async (managerName, clubId, options) => {
    const db = get().baseDatabase;
    if (!db) return;

    const career = createNewCareer({
      database: db,
      managerName,
      userClubId: clubId,
      seed: `${managerName}-${clubId}-${Date.now()}`,
      fogOfWar: options?.fogOfWar,
      includeSecondTiers: options?.includeSecondTiers,
    });

    const slotId = `career_${Date.now()}`;
    const club = career.database.clubs.find((c) => c.id === clubId);
    const saveName = `${club?.name ?? "Career"} (${managerName.trim() || "Manager"})`;

    setPersistedActiveSlot(slotId);
    set({
      career,
      activeSlotId: slotId,
      activeTab: "home",
      subTabs: FIRST_SUBS,
      selectedPlayerId: null,
      toast: null,
    });

    try {
      await storage.save(createSaveEnvelope({ slotId, saveName, state: career }));
      await get().refreshSaveSlots();
    } catch {
      // Non-fatal if IndexedDB is restricted
    }
  },

  saveCareer: async (slotId, saveName) => {
    const career = get().career;
    if (!career) return;
    const envelope = createSaveEnvelope({ slotId, saveName, state: career });
    await storage.save(envelope);
    await get().refreshSaveSlots();
    setPersistedActiveSlot(slotId);
    set({ activeSlotId: slotId, toast: `Saved "${envelope.metadata.saveName}".` });
  },

  loadCareer: async (slotId) => {
    const envelope = await storage.load(slotId);
    if (!envelope) {
      set({ toast: "Save slot could not be found." });
      return;
    }
    const hydrated = migrateGameState(envelope.state, envelope.saveSchemaVersion);
    setPersistedActiveSlot(slotId);
    set({
      career: hydrated,
      activeSlotId: slotId,
      activeTab: "home",
      subTabs: FIRST_SUBS,
      selectedPlayerId: null,
      toast: `Loaded "${envelope.metadata.saveName}".`,
    });
  },

  deleteCareer: async (slotId) => {
    await storage.delete(slotId);
    await get().refreshSaveSlots();
    if (get().activeSlotId === slotId) {
      setPersistedActiveSlot(null);
    }
    set((s) => ({
      activeSlotId: s.activeSlotId === slotId ? null : s.activeSlotId,
      toast: "Career deleted.",
    }));
  },

  exportActiveCareerJson: () => {
    const { career, activeSlotId } = get();
    if (!career) return null;
    const club = career.database.clubs.find((c) => c.id === career.userClubId);
    const envelope = createSaveEnvelope({
      slotId: activeSlotId ?? `export_${Date.now()}`,
      saveName: `${club?.name ?? "Career"} — ${career.currentDate}`,
      state: career,
    });
    return exportSaveToJson(envelope);
  },

  importCareerJson: async (jsonText) => {
    const res = importSaveFromJson(jsonText);
    if (!res.ok) return { ok: false, error: res.error };

    const slotId = `import_${Date.now()}`;
    const envelope = createSaveEnvelope({
      slotId,
      saveName: res.envelope.metadata.saveName,
      state: res.envelope.state,
    });
    try {
      await storage.save(envelope);
      await get().refreshSaveSlots();
    } catch {
      // Continue in memory even if IndexedDB unavailable
    }

    setPersistedActiveSlot(slotId);
    set({
      career: envelope.state,
      activeSlotId: slotId,
      activeTab: "home",
      subTabs: FIRST_SUBS,
      selectedPlayerId: null,
      toast: `Imported "${envelope.metadata.saveName}".`,
    });
    return { ok: true };
  },

  exitToMenu: () => {
    setPersistedActiveSlot(null);
    set({ career: null, activeSlotId: null, selectedPlayerId: null, activeTab: "home", subTabs: FIRST_SUBS, showSaves: false });
  },

  continueDay: () =>
    runCalendar(set, get, (s) => advanceToNextBeat(s, { deferOtherFixtures: true })),
  continueOneDay: () =>
    runCalendar(set, get, (s) => advanceDay(s, { deferOtherFixtures: true })),

  answerStory: (newsId, choiceId) => {
    const career = get().career;
    if (!career) return;
    const kind = career.news.find((n) => n.id === newsId)?.kind;
    const res = resolveStoryChoice(career, newsId, choiceId);
    set({ career: res.state, toast: res.message });
    if (res.ok && kind === "welcome") get().completeTutorialStep("decide");
    schedulePersistCareer(get, true);
  },

  readStory: (newsId) => {
    const career = get().career;
    if (!career) return;
    const next = markNewsRead(career, newsId);
    if (next === career) return;
    set({ career: next });
    schedulePersistCareer(get);
  },

  openTarget: (target) => {
    const [tab, sub] = TARGETS[target];
    get().go(tab, sub);
  },

  dismissCelebration: () => {
    const career = get().career;
    if (!career?.pulse.celebration) return;
    set({ career: { ...career, pulse: { ...career.pulse, celebration: null } } });
    schedulePersistCareer(get);
  },

  stepMatch: (minutes) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const { playersById } = getDatabaseIndexes(career.database);
    const target = career.liveMatch.minute + minutes;
    const nextLive =
      minutes === 1
        ? stepMatchMinute(career.liveMatch, playersById)
        : advanceMatchToMinute(career.liveMatch, target, playersById);
    set({ career: { ...career, liveMatch: nextLive } });
    schedulePersistCareer(get, ["halftime", "extra_time_break", "penalties", "finished"].includes(nextLive.status));
  },

  simMatchToEnd: () => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const { playersById } = getDatabaseIndexes(career.database);
    let session = career.liveMatch;
    while (session.status !== "finished") {
      session = stepMatchMinute(session, playersById);
    }
    set({ career: { ...career, liveMatch: session } });
    schedulePersistCareer(get, true);
  },

  setLiveMentality: (mentality) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const side = career.liveMatch.home.clubId === career.userClubId ? "home" : "away";
    const nextLive = applyMatchMentality(career.liveMatch, side, mentality);
    set({ career: { ...career, liveMatch: nextLive } });
    schedulePersistCareer(get, true);
  },

  applyLiveTactics: (patch) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const side = career.liveMatch.home.clubId === career.userClubId ? "home" : "away";
    const nextLive = applyTacticalChange(career.liveMatch, side, patch);
    set({ career: { ...career, liveMatch: nextLive } });
    schedulePersistCareer(get, true);
  },

  sendLiveTeamTalk: (tone, phase) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const side = career.liveMatch.home.clubId === career.userClubId ? "home" : "away";
    const nextLive = applyTeamTalk(career.liveMatch, side, tone, phase);
    set({ career: { ...career, liveMatch: nextLive } });
    schedulePersistCareer(get, true);
  },

  sendLiveShout: (shout) => {
    const career = get().career;
    if (!career?.liveMatch) return { ok: false, reason: "No live match in progress." };
    const side = career.liveMatch.home.clubId === career.userClubId ? "home" : "away";
    const res = applyTouchlineShout(career.liveMatch, side, shout);
    if (!res.ok) return res;
    set({ career: { ...career, liveMatch: res.session } });
    get().completeTutorialStep("coach");
    schedulePersistCareer(get, true);
    return { ok: true };
  },

  answerLivePress: (questionId, tone) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const nextLive = answerPressQuestion(career.liveMatch, questionId, tone);
    set({ career: { ...career, liveMatch: nextLive } });
    schedulePersistCareer(get, true);
  },

  dismissAssistantNote: (noteId) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const nextNotes = career.liveMatch.assistantNotes.map((n) =>
      n.id === noteId ? { ...n, dismissed: true } : n,
    );
    set({ career: { ...career, liveMatch: { ...career.liveMatch, assistantNotes: nextNotes } } });
  },

  makeLiveSubstitution: (outPlayerId, inPlayerId) => {
    const career = get().career;
    if (!career?.liveMatch) return { ok: false, reason: "No live match in progress." };
    const side = career.liveMatch.home.clubId === career.userClubId ? "home" : "away";
    const playersById = new Map(career.database.players.map((p) => [p.id, p]));
    const res = applyMatchSubstitution(career.liveMatch, side, outPlayerId, inPlayerId, playersById);
    if (!res.ok) return res;
    set({ career: { ...career, liveMatch: res.session } });
    get().completeTutorialStep("coach");
    schedulePersistCareer(get, true);
    return { ok: true };
  },

  finishLiveMatch: async () => {
    const career = get().career;
    if (!career?.liveMatch || career.liveMatch.status !== "finished") return;
    const next = commitLiveMatchResult(career);
    set({ career: next });
    get().go("home", "today");
    // Whatever was skipped on the way here, the first match is the end of the guide.
    for (const step of ["pickTeam", "setTactic", "decide", "playMatch"] as const) get().completeTutorialStep(step);
    schedulePersistCareer(get, true);
  },

  setFormation: (formation) => {
    const career = get().career;
    if (!career) return;
    const current = career.tacticsByClubId[career.userClubId];
    if (!current) return;
    set({ career: setUserTactics(career, normalizeTactics({ ...current, formation, customFormation: null })) });
    schedulePersistCareer(get);
  },

  setMentality: (mentality) => {
    const career = get().career;
    if (!career) return;
    const current = career.tacticsByClubId[career.userClubId];
    if (!current) return;
    set({ career: setUserTactics(career, normalizeTactics({ ...current, mentality })) });
    get().completeTutorialStep("setTactic");
    schedulePersistCareer(get);
  },

  updateClubTacticsPatch: (patch) => {
    const career = get().career;
    if (!career) return;
    const current = career.tacticsByClubId[career.userClubId];
    if (!current) return;
    const updated = normalizeTactics(applyPatchToTactics(current, patch));
    set({ career: setUserTactics(career, updated) });
    if (patch.mentality) get().completeTutorialStep("setTactic");
    schedulePersistCareer(get);
  },

  pickBestXI: () => {
    const career = get().career;
    if (!career) return;
    set({ career: pickBestUserXI(career), toast: "Your strongest available team is picked." });
    get().completeTutorialStep("pickTeam");
    schedulePersistCareer(get);
  },

  swapSquadPlayers: (playerAId, playerBId) => {
    const career = get().career;
    if (!career || playerAId === playerBId) return;
    const current = career.tacticsByClubId[career.userClubId];
    if (!current) return;

    const lineup = [...current.lineup];
    const bench = [...current.bench];

    const aLineIdx = lineup.indexOf(playerAId);
    const bLineIdx = lineup.indexOf(playerBId);
    const aBenchIdx = bench.indexOf(playerAId);
    const bBenchIdx = bench.indexOf(playerBId);

    // Nobody injured or suspended can be brought into the matchday squad. (Taking one out is fine.)
    const comingIn = [
      ...(aLineIdx !== -1 || aBenchIdx !== -1 ? [] : [playerAId]),
      ...(bLineIdx !== -1 || bBenchIdx !== -1 ? [] : [playerBId]),
      ...(aBenchIdx !== -1 && bLineIdx !== -1 ? [playerAId] : []),
      ...(bBenchIdx !== -1 && aLineIdx !== -1 ? [playerBId] : []),
    ];
    for (const id of comingIn) {
      const a = getPlayerAvailability(career.playerStateById[id], career.currentDate);
      if (!a.available) {
        const player = career.database.players.find((p) => p.id === id);
        set({ toast: `${playerName(player)} cannot play. ${a.detail}` });
        return;
      }
    }

    if (aLineIdx !== -1 && bLineIdx !== -1) {
      [lineup[aLineIdx], lineup[bLineIdx]] = [lineup[bLineIdx], lineup[aLineIdx]];
    } else if (aLineIdx !== -1 && bBenchIdx !== -1) {
      lineup[aLineIdx] = playerBId;
      bench[bBenchIdx] = playerAId;
    } else if (bLineIdx !== -1 && aBenchIdx !== -1) {
      lineup[bLineIdx] = playerAId;
      bench[aBenchIdx] = playerBId;
    } else if (aLineIdx !== -1 && bBenchIdx === -1) {
      lineup[aLineIdx] = playerBId;
    } else if (bLineIdx !== -1 && aBenchIdx === -1) {
      lineup[bLineIdx] = playerAId;
    } else if (aBenchIdx !== -1 && bBenchIdx !== -1) {
      [bench[aBenchIdx], bench[bBenchIdx]] = [bench[bBenchIdx], bench[aBenchIdx]];
    } else if (aBenchIdx !== -1) {
      bench[aBenchIdx] = playerBId;
    } else if (bBenchIdx !== -1) {
      bench[bBenchIdx] = playerAId;
    }

    set({ career: setUserTactics(career, normalizeTactics({ ...current, lineup, bench })) });
    schedulePersistCareer(get);
  },

  scoutPlayerAction: (playerId) => {
    const career = get().career;
    if (!career) return;
    set({ career: scoutPlayer(career, playerId), toast: "Scout report completed." });
    schedulePersistCareer(get);
  },

  toggleShortlistAction: (playerId) => {
    const career = get().career;
    if (!career) return;
    const wasListed = career.transfers.shortlistPlayerIds.includes(playerId);
    set({
      career: toggleShortlist(career, playerId),
      toast: wasListed ? "Removed from shortlist." : "Added to shortlist.",
    });
    schedulePersistCareer(get);
  },

  submitBidAction: (params) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = submitTransferOffer(career, params);
    const signed = res.ok && res.state.database.players.find((p) => p.id === params.playerId);
    const isBigSigning =
      signed &&
      signed.clubId === career.userClubId &&
      career.database.players.filter(
        (p) =>
          p.clubId === career.userClubId && calculatePlayerOverall(p) >= calculatePlayerOverall(signed),
      ).length < 5;
    set({
      career: isBigSigning
        ? {
            ...res.state,
            pulse: {
              ...res.state.pulse,
              celebration: {
                id: `signing_${params.playerId}`,
                kind: "signing",
                title: `${playerName(signed)} signs!`,
                detail: "Straight into your five best players. The shirts are already selling.",
              },
            },
          }
        : res.state,
      toast: res.message,
    });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  startNegotiationAction: (params) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = startTransferNegotiation(career, params);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message, thread: res.thread };
  },

  counterNegotiationAction: (threadId, patch) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = submitNegotiationCounter(career, threadId, patch);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  walkAwayNegotiationAction: (threadId) => {
    const career = get().career;
    if (!career) return;
    set({ career: walkAwayNegotiation(career, threadId), toast: "Walked away from talks." });
    schedulePersistCareer(get);
  },

  signBosmanAction: (params) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = signBosmanPreContract(career, params);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  exerciseLoanOptionAction: (playerId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = exerciseLoanOption(career, playerId);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  startScoutAssignmentAction: (params) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = startScoutAssignment(career, params);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get);
    return { ok: res.ok, message: res.message };
  },

  toggleFogOfWarAction: (enabled) => {
    const career = get().career;
    if (!career) return;
    set({
      career: toggleFogOfWar(career, enabled),
      toast: enabled ? "Fog-of-War scouting enabled." : "All player attributes visible.",
    });
    schedulePersistCareer(get);
  },

  setMentoringPairAction: (mentorId, menteeId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = setMentoringPair(career, mentorId, menteeId);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get);
    return { ok: res.ok, message: res.message };
  },

  removeMentoringPairAction: (menteeId) => {
    const career = get().career;
    if (!career) return;
    set({ career: removeMentoringPair(career, menteeId), toast: "Mentoring pair ended." });
    schedulePersistCareer(get);
  },

  renewContractAction: (playerId, proposedWageEur, years) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = renewPlayerContract(career, playerId, proposedWageEur, years);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get);
    return { ok: res.ok, message: res.message };
  },

  releasePlayerAction: (playerId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = releasePlayer(career, playerId);
    set({
      career: res.state,
      selectedPlayerId: res.ok ? null : get().selectedPlayerId,
      toast: res.message,
    });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  respondOfferAction: (offerId, accept) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = respondToIncomingOffer(career, offerId, accept);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  upgradeFacilityAction: (facility) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = upgradeFacility(career, facility);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  signSponsorAction: (offerId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = signSponsorDeal(career, offerId);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  hireStaffAction: (staffId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = hireStaff(career, staffId);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get);
    return { ok: res.ok, message: res.message };
  },

  fireStaffAction: (staffId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = fireStaff(career, staffId);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get);
    return { ok: res.ok, message: res.message };
  },

  setTrainingPlanAction: (focus, intensity) => {
    const career = get().career;
    if (!career) return;
    set({
      career: setTrainingPlan(career, focus, intensity),
      toast: `Training set to ${focus} (${intensity} intensity).`,
    });
    schedulePersistCareer(get);
  },

  promoteYouthAction: (prospectId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = promoteYouthProspect(career, prospectId);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  rolloverSeasonAction: async () => {
    const career = get().career;
    if (!career) return;
    const next = rolloverSeason(career);
    set({
      career: next,
      activeTab: "home",
      subTabs: FIRST_SUBS,
      toast: `Season ${next.season}/${next.season + 1} begins.`,
    });
    schedulePersistCareer(get, true);
  },

  acceptJobOfferAction: (offerId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = acceptJobOffer(career, offerId);
    set({ career: res.state, activeTab: "home", subTabs: FIRST_SUBS, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  setShowDbEditor: (showDbEditor) => set({ showDbEditor, showHelp: false, showSaves: false }),
  setShowHelp: (showHelp) => set({ showHelp, showDbEditor: false, showSaves: false }),

  applyCustomDatabase: async (dbFile) => {
    const source = {
      label: "Database Editor",
      readText: async () => [{ name: "custom-db.json", text: JSON.stringify(dbFile) }],
    };
    const res = await loadDatabasesSafe([source]);
    if (!res.ok) {
      const firstErr = res.report.issues.find((i) => i.severity === "error");
      return {
        ok: false,
        error: firstErr ? `${firstErr.path}: ${firstErr.message}` : "Database validation failed.",
      };
    }
    set({
      baseDatabase: res.database,
      toast: `Applied "${dbFile.manifest.name}" for new careers.`,
    });
    return { ok: true };
  },

  resetBaseDatabase: async () => {
    const db = await loadDatabases([new BundledSource()]);
    exportDatabase(db);
    set({
      baseDatabase: db,
      toast: "Reset to default shipped parody database.",
    });
  },

  completeTutorialStep: (step) => {
    const cur = get().tutorialSteps;
    if (cur[step]) return;
    const nextSteps = { ...cur, [step]: true };
    savePersistedTutorial({ dismissed: get().tutorialDismissed, steps: nextSteps });
    set({ tutorialSteps: nextSteps });
  },

  skipTutorial: () => {
    savePersistedTutorial({ dismissed: true, steps: get().tutorialSteps });
    set({ tutorialDismissed: true });
  },

  replayTutorial: () => {
    const fresh = FRESH_TUTORIAL;
    savePersistedTutorial({ dismissed: false, steps: fresh });
    set({
      tutorialDismissed: false,
      tutorialSteps: fresh,
      showHelp: false,
      activeTab: "home",
      subTabs: FIRST_SUBS,
      toast: "First week guide restarted.",
    });
  },

  dismissScreenTip: (tipKey) => {
    const next = { ...get().seenScreenTips, [tipKey]: true };
    savePersistedTips(next);
    set({ seenScreenTips: next });
  },

  resetScreenTips: () => {
    savePersistedTips({});
    set({ seenScreenTips: {}, toast: "First-visit screen tips restored." });
  },

  dismissBreakingNews: (breakingNewsId) => {
    const next = { ...get().dismissedBreakingNewsIds, [breakingNewsId]: true };
    savePersistedBreakingNews(next);
    set({ dismissedBreakingNewsIds: next });
  },

  markLineupRevealSeen: (fixtureId) => {
    if (get().seenLineupRevealIds[fixtureId]) return;
    set({ seenLineupRevealIds: { ...get().seenLineupRevealIds, [fixtureId]: true } });
  },

  go: (activeTab, sub) => {
    set((s) => ({
      activeTab,
      subTabs: sub ? { ...s.subTabs, [activeTab]: sub } : s.subTabs,
      showHelp: false,
      showDbEditor: false,
      showSaves: false,
    }));
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  },
  setShowSaves: (showSaves) => set({ showSaves }),
  setSelectedPlayerId: (selectedPlayerId) => set({ selectedPlayerId }),

  toggleTheme: () => {
    const next: ThemeMode = get().theme === "dark" ? "light" : "dark";
    if (typeof window !== "undefined") {
      window.localStorage.setItem("fm-theme", next);
    }
    set({ theme: next });
  },

  setTheme: (theme) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("fm-theme", theme);
    }
    set({ theme });
  },

  toggleSound: () => {
    const next = !get().soundEnabled;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SOUND_STORAGE_KEY, String(next));
    }
    set({ soundEnabled: next });
  },

  setToast: (toast) => set({ toast }),
}));
