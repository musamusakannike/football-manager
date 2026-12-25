import { create } from 'zustand';
import {
  acceptJobOffer,
  advanceDay,
  advanceMatchToMinute,
  advanceToNextBeat,
  answerPressQuestion,
  applyMatchMentality,
  applyMatchSubstitution,
  applyPatchToTactics,
  applyTacticalChange,
  applyTeamTalk,
  applyTouchlineShout,
  calculatePlayerOverall,
  commitLiveMatchResult,
  createNewCareer,
  createSaveEnvelope,
  exerciseLoanOption,
  exportSaveToJson,
  fireStaff,
  getDatabaseIndexes,
  getPlayerAvailability,
  simulatePendingRoundChunk,
  hireStaff,
  importSaveFromJson,
  markNewsRead,
  migrateGameState,
  normalizeTactics,
  pickBestUserXI,
  playerName,
  promoteYouthProspect,
  releasePlayer,
  removeMentoringPair,
  renewPlayerContract,
  resolveStoryChoice,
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
  type DealClauses,
  type FacilityKey,
  type FormationId,
  type GameDatabase,
  type GameState,
  type Mentality,
  type NegotiationThread,
  type PressTone,
  type SaveSlotMetadata,
  type ScoutFocus,
  type SquadRole,
  type StoryTarget,
  type TacticalChangePatch,
  type TeamTalkTone,
  type TouchlineShout,
  type TrainingFocus,
  type TrainingIntensity,
  type TransferDealType,
} from '@/engine';
import { FIRST_SUBS, type MainTab, type SubTab, type SubTabs } from '@shared-ui/nav';
import { getMobileClubCatalog, loadMobileBundledDatabase, type MobileClubCatalog } from '@/lib/bundledDatabase';
import { getPref, setPref, SqliteSaveStorage } from '@/lib/sqliteStorage';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface TutorialSteps {
  pickTeam: boolean;
  setTactic: boolean;
  decide: boolean;
  playMatch: boolean;
  coach: boolean;
}

const TARGETS: Record<StoryTarget, [MainTab, SubTab]> = {
  squad: ['squad', 'roster'],
  tactics: ['squad', 'tactics'],
  training: ['squad', 'training'],
  market: ['transfers', 'market'],
  offers: ['transfers', 'offers'],
  table: ['league', 'table'],
  cups: ['league', 'cups'],
  board: ['club', 'board'],
  finances: ['club', 'finances'],
};

const FRESH_TUTORIAL: TutorialSteps = {
  pickTeam: false,
  setTactic: false,
  decide: false,
  playMatch: false,
  coach: false,
};

const storage = new SqliteSaveStorage();
const TUTORIAL_KEY = 'fm-tutorial-state-v2';
const ACTIVE_SLOT_KEY = 'fm-active-slot-v1';
const THEME_KEY = 'fm-theme-v1';
const HAPTICS_KEY = 'fm-haptics-enabled-v1';
const DISMISSED_BREAKING_KEY = 'fm-dismissed-breaking-v1';

let pendingPersistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersistCareer(get: () => GameStore, immediate = false): void {
  const doSave = () => {
    const { career, activeSlotId, saveSlots } = get();
    if (!career || !activeSlotId) return;
    const existing = saveSlots.find((s) => s.slotId === activeSlotId);
    const club = career.database.clubs.find((c) => c.id === career.userClubId);
    const saveName = existing?.saveName ?? `${club?.name ?? 'Career'} (${career.managerName})`;
    const envelope = createSaveEnvelope({ slotId: activeSlotId, saveName, state: career });
    // Defer JSON.stringify + SQLite write until after the current frame paints so UI stays 60fps
    const run = () => {
      storage.save(envelope).catch(() => {});
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => setTimeout(run, 0));
    } else {
      setTimeout(run, 0);
    }
  };

  if (pendingPersistTimer) {
    clearTimeout(pendingPersistTimer);
    pendingPersistTimer = null;
  }

  if (immediate) {
    doSave();
  } else {
    // Coalesce rapid match ticks & edits to avoid repeatedly serializing the multi-MB career blob
    pendingPersistTimer = setTimeout(() => {
      pendingPersistTimer = null;
      doSave();
    }, 1100);
  }
}

let pendingRoundTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleMobileBackgroundPendingRound(
  set: (partial: Partial<GameStore>) => void,
  get: () => GameStore
): void {
  const initial = get().career;
  const pending = initial?.pendingRound;
  if (!initial || !pending || pending.fixtureIds.length === 0) return;

  const batchDate = pending.date;
  if (pendingRoundTimer) {
    clearTimeout(pendingRoundTimer);
    pendingRoundTimer = null;
  }

  const scheduleNext = (delayMs: number) => {
    pendingRoundTimer = setTimeout(() => {
      pendingRoundTimer = null;
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => runChunk());
      } else {
        runChunk();
      }
    }, delayMs);
  };

  const runChunk = () => {
    const cur = get().career;
    if (!cur?.pendingRound || cur.pendingRound.date !== batchDate) return;
    // Cost-weighted chunk (maxCost 5 = 1 full-sim user-league match or 5 fast-sim matches) keeps frame time tiny on Hermes
    const next = simulatePendingRoundChunk(cur, 5);
    set({ career: next });
    if (next.pendingRound) {
      scheduleNext(4);
    } else {
      schedulePersistCareer(get, false);
    }
  };

  scheduleNext(16);
}

async function runCalendar(
  set: (partial: Partial<GameStore>) => void,
  get: () => GameStore,
  advance: (state: GameState) => GameState
): Promise<void> {
  const career = get().career;
  if (!career || get().isAdvancing) return;
  set({ isAdvancing: true });
  await new Promise((resolve) => setTimeout(resolve, 16));
  let hasPending = false;
  try {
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
    scheduleMobileBackgroundPendingRound(set, get);
  }
  schedulePersistCareer(get, true);
}

export interface GameStore {
  appReady: boolean;
  clubCatalog: MobileClubCatalog;
  baseDatabase: GameDatabase | null;
  isLoadingDb: boolean;
  dbError: string | null;

  career: GameState | null;
  activeSlotId: string | null;
  saveSlots: SaveSlotMetadata[];

  activeTab: MainTab;
  subTabs: SubTabs;
  navRequest: { tab: MainTab; sub?: SubTab; nonce: number } | null;

  isAdvancing: boolean;
  themePreference: ThemeMode;
  hapticsEnabled: boolean;
  selectedPlayerId: string | null;
  toast: string | null;

  tutorialDismissed: boolean;
  tutorialSteps: TutorialSteps;

  dismissedBreakingNewsIds: string[];
  seenLineupRevealIds: string[];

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
  dismissBreakingNews: (id: string) => void;
  markLineupRevealSeen: (fixtureId: string) => void;

  stepMatch: (minutes: number) => void;
  simMatchToEnd: () => void;
  setLiveMentality: (mentality: Mentality) => void;
  applyLiveTactics: (patch: TacticalChangePatch) => void;
  sendLiveTeamTalk: (tone: TeamTalkTone, phase: 'pre_match' | 'halftime') => void;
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
    positionGroup?: 'GK' | 'DEF' | 'MID' | 'FWD';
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

  completeTutorialStep: (step: keyof TutorialSteps) => void;
  skipTutorial: () => void;
  replayTutorial: () => void;

  go: (tab: MainTab, sub?: SubTab) => void;
  setSubTab: (tab: MainTab, sub: SubTab) => void;
  clearNavRequest: () => void;
  setSelectedPlayerId: (playerId: string | null) => void;
  setThemePreference: (theme: ThemeMode) => void;
  toggleHaptics: () => void;
  setToast: (msg: string | null) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  appReady: false,
  clubCatalog: getMobileClubCatalog(),
  baseDatabase: null,
  isLoadingDb: false,
  dbError: null,

  career: null,
  activeSlotId: null,
  saveSlots: [],

  activeTab: 'home',
  subTabs: FIRST_SUBS,
  navRequest: null,

  isAdvancing: false,
  themePreference: 'dark',
  hapticsEnabled: true,
  selectedPlayerId: null,
  toast: null,

  tutorialDismissed: false,
  tutorialSteps: FRESH_TUTORIAL,

  dismissedBreakingNewsIds: [],
  seenLineupRevealIds: [],

  initApp: async () => {
    if (get().appReady || get().isLoadingDb) return;
    set({ isLoadingDb: true, dbError: null });

    try {
      // Fast cold-boot path: read tiny prefs & save slot index from SQLite FIRST without
      // parsing the 3.5 MB default.json! Returning players skip default.json completely.
      const [savedTheme, rawTut, savedHaptics, persistedSlotId, rawDismissedBreaking, slots] =
        await Promise.all([
          getPref(THEME_KEY),
          getPref(TUTORIAL_KEY),
          getPref(HAPTICS_KEY),
          getPref(ACTIVE_SLOT_KEY),
          getPref(DISMISSED_BREAKING_KEY),
          storage.listSlots().catch(() => [] as SaveSlotMetadata[]),
        ]);

      let parsedTut = { dismissed: false, steps: FRESH_TUTORIAL };
      if (rawTut) {
        try {
          parsedTut = JSON.parse(rawTut) as { dismissed: boolean; steps: TutorialSteps };
        } catch {
          // Ignore malformed pref
        }
      }

      let parsedDismissedBreaking: string[] = [];
      if (rawDismissedBreaking) {
        try {
          const arr = JSON.parse(rawDismissedBreaking);
          if (Array.isArray(arr)) parsedDismissedBreaking = arr.filter((x) => typeof x === 'string');
        } catch {
          // Ignore
        }
      }

      let restoredCareer: GameState | null = null;
      let restoredSlotId: string | null = null;
      if (persistedSlotId) {
        const envelope = await storage.load(persistedSlotId).catch(() => null);
        if (envelope?.state) {
          restoredCareer = migrateGameState(envelope.state, envelope.saveSchemaVersion);
          restoredSlotId = persistedSlotId;
        }
      }

      set({
        appReady: true,
        saveSlots: slots,
        isLoadingDb: false,
        themePreference:
          savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system'
            ? savedTheme
            : 'dark',
        hapticsEnabled: savedHaptics === null ? true : savedHaptics === 'true',
        tutorialDismissed: parsedTut.dismissed,
        tutorialSteps: parsedTut.steps,
        dismissedBreakingNewsIds: parsedDismissedBreaking,
        ...(restoredCareer
          ? {
              career: restoredCareer,
              activeSlotId: restoredSlotId,
              toast: restoredCareer.liveMatch ? 'Back to the match.' : null,
            }
          : {}),
      });
    } catch (err) {
      set({
        dbError: err instanceof Error ? err.message : 'Failed to load game database.',
        isLoadingDb: false,
      });
    }
  },

  refreshSaveSlots: async () => {
    try {
      const slots = await storage.listSlots();
      set({ saveSlots: slots });
    } catch {
      // Ignore
    }
  },

  startNewCareer: async (managerName, clubId, options) => {
    let db = get().baseDatabase;
    if (!db) {
      db = await loadMobileBundledDatabase();
      set({ baseDatabase: db });
    }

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
    const saveName = `${club?.name ?? 'Career'} (${managerName.trim() || 'Manager'})`;

    void setPref(ACTIVE_SLOT_KEY, slotId);
    set({
      career,
      activeSlotId: slotId,
      activeTab: 'home',
      subTabs: FIRST_SUBS,
      selectedPlayerId: null,
      toast: null,
    });

    try {
      await storage.save(createSaveEnvelope({ slotId, saveName, state: career }));
      await get().refreshSaveSlots();
    } catch {
      // Non-fatal
    }
  },

  saveCareer: async (slotId, saveName) => {
    const career = get().career;
    if (!career) return;
    const envelope = createSaveEnvelope({ slotId, saveName, state: career });
    await storage.save(envelope);
    await get().refreshSaveSlots();
    void setPref(ACTIVE_SLOT_KEY, slotId);
    set({ activeSlotId: slotId, toast: `Saved "${envelope.metadata.saveName}".` });
  },

  loadCareer: async (slotId) => {
    const envelope = await storage.load(slotId);
    if (!envelope) {
      set({ toast: 'Save slot could not be found.' });
      return;
    }
    const hydrated = migrateGameState(envelope.state, envelope.saveSchemaVersion);
    void setPref(ACTIVE_SLOT_KEY, slotId);
    set({
      career: hydrated,
      activeSlotId: slotId,
      activeTab: 'home',
      subTabs: FIRST_SUBS,
      selectedPlayerId: null,
      toast: `Loaded "${envelope.metadata.saveName}".`,
    });
  },

  deleteCareer: async (slotId) => {
    await storage.delete(slotId);
    await get().refreshSaveSlots();
    if (get().activeSlotId === slotId) {
      void setPref(ACTIVE_SLOT_KEY, null);
    }
    set((s) => ({
      activeSlotId: s.activeSlotId === slotId ? null : s.activeSlotId,
      toast: 'Career deleted.',
    }));
  },

  exportActiveCareerJson: () => {
    const { career, activeSlotId } = get();
    if (!career) return null;
    const club = career.database.clubs.find((c) => c.id === career.userClubId);
    const envelope = createSaveEnvelope({
      slotId: activeSlotId ?? `export_${Date.now()}`,
      saveName: `${club?.name ?? 'Career'} — ${career.currentDate}`,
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
      // Continue in memory
    }

    void setPref(ACTIVE_SLOT_KEY, slotId);
    set({
      career: envelope.state,
      activeSlotId: slotId,
      activeTab: 'home',
      subTabs: FIRST_SUBS,
      selectedPlayerId: null,
      toast: `Imported "${envelope.metadata.saveName}".`,
    });
    return { ok: true };
  },

  exitToMenu: () => {
    void setPref(ACTIVE_SLOT_KEY, null);
    set({
      career: null,
      activeSlotId: null,
      selectedPlayerId: null,
      activeTab: 'home',
      subTabs: FIRST_SUBS,
    });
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
    if (res.ok && kind === 'welcome') get().completeTutorialStep('decide');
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

  dismissBreakingNews: (id) => {
    const cur = get().dismissedBreakingNewsIds;
    if (cur.includes(id)) return;
    const next = [...cur.slice(-40), id];
    void setPref(DISMISSED_BREAKING_KEY, JSON.stringify(next));
    set({ dismissedBreakingNewsIds: next });
  },

  markLineupRevealSeen: (fixtureId) => {
    const cur = get().seenLineupRevealIds;
    if (cur.includes(fixtureId)) return;
    set({ seenLineupRevealIds: [...cur.slice(-30), fixtureId] });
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
    schedulePersistCareer(
      get,
      ['halftime', 'extra_time_break', 'penalties', 'finished'].includes(nextLive.status)
    );
  },

  simMatchToEnd: () => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const { playersById } = getDatabaseIndexes(career.database);
    let session = career.liveMatch;
    while (session.status !== 'finished') {
      session = stepMatchMinute(session, playersById);
    }
    set({ career: { ...career, liveMatch: session } });
    schedulePersistCareer(get, true);
  },

  setLiveMentality: (mentality) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const side = career.liveMatch.home.clubId === career.userClubId ? 'home' : 'away';
    const nextLive = applyMatchMentality(career.liveMatch, side, mentality);
    set({ career: { ...career, liveMatch: nextLive } });
    schedulePersistCareer(get, true);
  },

  applyLiveTactics: (patch) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const side = career.liveMatch.home.clubId === career.userClubId ? 'home' : 'away';
    const nextLive = applyTacticalChange(career.liveMatch, side, patch);
    set({ career: { ...career, liveMatch: nextLive } });
    schedulePersistCareer(get, true);
  },

  sendLiveTeamTalk: (tone, phase) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const side = career.liveMatch.home.clubId === career.userClubId ? 'home' : 'away';
    const nextLive = applyTeamTalk(career.liveMatch, side, tone, phase);
    set({ career: { ...career, liveMatch: nextLive } });
    schedulePersistCareer(get, true);
  },

  sendLiveShout: (shout) => {
    const career = get().career;
    if (!career?.liveMatch) return { ok: false, reason: 'No live match in progress.' };
    const side = career.liveMatch.home.clubId === career.userClubId ? 'home' : 'away';
    const res = applyTouchlineShout(career.liveMatch, side, shout);
    if (!res.ok) return res;
    set({ career: { ...career, liveMatch: res.session } });
    get().completeTutorialStep('coach');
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
      n.id === noteId ? { ...n, dismissed: true } : n
    );
    set({ career: { ...career, liveMatch: { ...career.liveMatch, assistantNotes: nextNotes } } });
  },

  makeLiveSubstitution: (outPlayerId, inPlayerId) => {
    const career = get().career;
    if (!career?.liveMatch) return { ok: false, reason: 'No live match in progress.' };
    const side = career.liveMatch.home.clubId === career.userClubId ? 'home' : 'away';
    const { playersById } = getDatabaseIndexes(career.database);
    const res = applyMatchSubstitution(career.liveMatch, side, outPlayerId, inPlayerId, playersById);
    if (!res.ok) return res;
    set({ career: { ...career, liveMatch: res.session } });
    get().completeTutorialStep('coach');
    schedulePersistCareer(get, true);
    return { ok: true };
  },

  finishLiveMatch: async () => {
    const career = get().career;
    if (!career?.liveMatch || career.liveMatch.status !== 'finished') return;
    const next = commitLiveMatchResult(career);
    set({ career: next });
    get().go('home', 'today');
    for (const step of ['pickTeam', 'setTactic', 'decide', 'playMatch'] as const) {
      get().completeTutorialStep(step);
    }
    schedulePersistCareer(get, true);
  },

  setFormation: (formation) => {
    const career = get().career;
    if (!career) return;
    const current = career.tacticsByClubId[career.userClubId];
    if (!current) return;
    set({
      career: setUserTactics(
        career,
        normalizeTactics({ ...current, formation, customFormation: null })
      ),
    });
    schedulePersistCareer(get);
  },

  setMentality: (mentality) => {
    const career = get().career;
    if (!career) return;
    const current = career.tacticsByClubId[career.userClubId];
    if (!current) return;
    set({ career: setUserTactics(career, normalizeTactics({ ...current, mentality })) });
    get().completeTutorialStep('setTactic');
    schedulePersistCareer(get);
  },

  updateClubTacticsPatch: (patch) => {
    const career = get().career;
    if (!career) return;
    const current = career.tacticsByClubId[career.userClubId];
    if (!current) return;
    const updated = normalizeTactics(applyPatchToTactics(current, patch));
    set({ career: setUserTactics(career, updated) });
    if (
      patch.mentality ||
      patch.buildUpPlay ||
      patch.attackCreation ||
      patch.attackArea ||
      patch.finalThird ||
      patch.shootingPolicy ||
      patch.customFormation
    ) {
      get().completeTutorialStep('setTactic');
    }
    schedulePersistCareer(get);
  },

  pickBestXI: () => {
    const career = get().career;
    if (!career) return;
    set({ career: pickBestUserXI(career), toast: 'Your strongest available team is picked.' });
    get().completeTutorialStep('pickTeam');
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
    set({ career: scoutPlayer(career, playerId), toast: 'Scout report completed.' });
    schedulePersistCareer(get);
  },

  toggleShortlistAction: (playerId) => {
    const career = get().career;
    if (!career) return;
    const wasListed = career.transfers.shortlistPlayerIds.includes(playerId);
    set({
      career: toggleShortlist(career, playerId),
      toast: wasListed ? 'Removed from shortlist.' : 'Added to shortlist.',
    });
    schedulePersistCareer(get);
  },

  submitBidAction: (params) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
    const res = submitTransferOffer(career, params);
    const signed = res.ok && res.state.database.players.find((p) => p.id === params.playerId);
    const isBigSigning =
      signed &&
      signed.clubId === career.userClubId &&
      career.database.players.filter(
        (p) =>
          p.clubId === career.userClubId &&
          calculatePlayerOverall(p) >= calculatePlayerOverall(signed)
      ).length < 5;
    set({
      career: isBigSigning
        ? {
            ...res.state,
            pulse: {
              ...res.state.pulse,
              celebration: {
                id: `signing_${params.playerId}`,
                kind: 'signing',
                title: `${playerName(signed)} signs!`,
                detail: 'Straight into your five best players. The shirts are already selling.',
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
    if (!career) return { ok: false, message: 'No active career.' };
    const res = startTransferNegotiation(career, params);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message, thread: res.thread };
  },

  counterNegotiationAction: (threadId, patch) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
    const res = submitNegotiationCounter(career, threadId, patch);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  walkAwayNegotiationAction: (threadId) => {
    const career = get().career;
    if (!career) return;
    set({ career: walkAwayNegotiation(career, threadId), toast: 'Walked away from talks.' });
    schedulePersistCareer(get);
  },

  signBosmanAction: (params) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
    const res = signBosmanPreContract(career, params);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  exerciseLoanOptionAction: (playerId) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
    const res = exerciseLoanOption(career, playerId);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  startScoutAssignmentAction: (params) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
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
      toast: enabled ? 'Fog-of-War scouting enabled.' : 'All player attributes visible.',
    });
    schedulePersistCareer(get);
  },

  setMentoringPairAction: (mentorId, menteeId) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
    const res = setMentoringPair(career, mentorId, menteeId);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get);
    return { ok: res.ok, message: res.message };
  },

  removeMentoringPairAction: (menteeId) => {
    const career = get().career;
    if (!career) return;
    set({ career: removeMentoringPair(career, menteeId), toast: 'Mentoring pair ended.' });
    schedulePersistCareer(get);
  },

  renewContractAction: (playerId, proposedWageEur, years) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
    const res = renewPlayerContract(career, playerId, proposedWageEur, years);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get);
    return { ok: res.ok, message: res.message };
  },

  releasePlayerAction: (playerId) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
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
    if (!career) return { ok: false, message: 'No active career.' };
    const res = respondToIncomingOffer(career, offerId, accept);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  upgradeFacilityAction: (facility) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
    const res = upgradeFacility(career, facility);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  signSponsorAction: (offerId) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
    const res = signSponsorDeal(career, offerId);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  hireStaffAction: (staffId) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
    const res = hireStaff(career, staffId);
    set({ career: res.state, toast: res.message });
    schedulePersistCareer(get);
    return { ok: res.ok, message: res.message };
  },

  fireStaffAction: (staffId) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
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
    if (!career) return { ok: false, message: 'No active career.' };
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
      activeTab: 'home',
      subTabs: FIRST_SUBS,
      toast: `Season ${next.season}/${next.season + 1} begins.`,
    });
    schedulePersistCareer(get, true);
  },

  acceptJobOfferAction: (offerId) => {
    const career = get().career;
    if (!career) return { ok: false, message: 'No active career.' };
    const res = acceptJobOffer(career, offerId);
    set({ career: res.state, activeTab: 'home', subTabs: FIRST_SUBS, toast: res.message });
    schedulePersistCareer(get, true);
    return { ok: res.ok, message: res.message };
  },

  completeTutorialStep: (step) => {
    const cur = get().tutorialSteps;
    if (cur[step]) return;
    const nextSteps = { ...cur, [step]: true };
    void setPref(TUTORIAL_KEY, JSON.stringify({ dismissed: get().tutorialDismissed, steps: nextSteps }));
    set({ tutorialSteps: nextSteps });
  },

  skipTutorial: () => {
    void setPref(TUTORIAL_KEY, JSON.stringify({ dismissed: true, steps: get().tutorialSteps }));
    set({ tutorialDismissed: true });
  },

  replayTutorial: () => {
    void setPref(TUTORIAL_KEY, JSON.stringify({ dismissed: false, steps: FRESH_TUTORIAL }));
    set({
      tutorialDismissed: false,
      tutorialSteps: FRESH_TUTORIAL,
      activeTab: 'home',
      subTabs: FIRST_SUBS,
      toast: 'First week guide restarted.',
    });
  },

  go: (activeTab, sub) => {
    set((s) => ({
      activeTab,
      subTabs: sub ? { ...s.subTabs, [activeTab]: sub } : s.subTabs,
      navRequest: { tab: activeTab, sub, nonce: Date.now() },
    }));
  },

  setSubTab: (tab, sub) => {
    set((s) => ({
      activeTab: tab,
      subTabs: { ...s.subTabs, [tab]: sub },
    }));
  },

  clearNavRequest: () => set({ navRequest: null }),
  setSelectedPlayerId: (selectedPlayerId) => set({ selectedPlayerId }),

  setThemePreference: (themePreference) => {
    void setPref(THEME_KEY, themePreference);
    set({ themePreference });
  },

  toggleHaptics: () => {
    const next = !get().hapticsEnabled;
    void setPref(HAPTICS_KEY, String(next));
    set({ hapticsEnabled: next });
  },

  setToast: (toast) => set({ toast }),
}));
