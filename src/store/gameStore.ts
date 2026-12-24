"use client";

import { create } from "zustand";
import {
  BundledSource,
  IndexedDbSaveStorage,
  acceptJobOffer,
  advanceDay,
  advanceMatchToMinute,
  applyMatchMentality,
  applyMatchSubstitution,
  commitLiveMatchResult,
  createInitialClubOperations,
  createInitialCompetitionsState,
  createInitialTransferState,
  createNewCareer,
  createSaveEnvelope,
  exportDatabase,
  exportSaveToJson,
  fireStaff,
  hireStaff,
  importSaveFromJson,
  loadDatabases,
  loadDatabasesSafe,
  pickBestUserXI,
  promoteYouthProspect,
  releasePlayer,
  renewPlayerContract,
  respondToIncomingOffer,
  rolloverSeason,
  scoutPlayer,
  setTrainingPlan,
  setUserTactics,
  signSponsorDeal,
  stepMatchMinute,
  submitTransferOffer,
  toggleShortlist,
  upgradeFacility,
  type DatabaseFile,
  type FacilityKey,
  type FormationId,
  type GameDatabase,
  type GameState,
  type Mentality,
  type SaveSlotMetadata,
  type TrainingFocus,
  type TrainingIntensity,
  type TransferDealType,
} from "@/engine";

export type MainTab = "home" | "squad" | "transfers" | "league" | "club";
export type SquadSubTab = "roster" | "tactics" | "training";
export type LeagueSubTab = "table" | "cups";
export type ClubSubTab = "finances" | "staff" | "board" | "saves";
export type ThemeMode = "light" | "dark";

export interface TutorialSteps {
  setTeam: boolean;
  playMatch: boolean;
  makeTransfer: boolean;
  checkFinances: boolean;
}

const storage = new IndexedDbSaveStorage();
const TUTORIAL_STORAGE_KEY = "fm-tutorial-state-v1";
const TIPS_STORAGE_KEY = "fm-seen-tips-v1";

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
    steps: { setTeam: false, playMatch: false, makeTransfer: false, checkFinances: false },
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

interface GameStore {
  baseDatabase: GameDatabase | null;
  isLoadingDb: boolean;
  dbError: string | null;

  career: GameState | null;
  activeSlotId: string | null;
  saveSlots: SaveSlotMetadata[];

  activeTab: MainTab;
  squadSubTab: SquadSubTab;
  leagueSubTab: LeagueSubTab;
  clubSubTab: ClubSubTab;
  showDbEditor: boolean;
  showHelp: boolean;
  theme: ThemeMode;
  selectedPlayerId: string | null;
  toast: string | null;

  tutorialDismissed: boolean;
  tutorialSteps: TutorialSteps;
  seenScreenTips: Record<string, boolean>;

  initApp: () => Promise<void>;
  refreshSaveSlots: () => Promise<void>;
  startNewCareer: (managerName: string, clubId: string) => Promise<void>;
  saveCareer: (slotId: string, saveName: string) => Promise<void>;
  loadCareer: (slotId: string) => Promise<void>;
  deleteCareer: (slotId: string) => Promise<void>;
  exportActiveCareerJson: () => string | null;
  importCareerJson: (jsonText: string) => Promise<{ ok: boolean; error?: string }>;
  exitToMenu: () => void;

  continueDay: () => Promise<void>;
  stepMatch: (minutes: number) => void;
  simMatchToEnd: () => void;
  setLiveMentality: (mentality: Mentality) => void;
  makeLiveSubstitution: (outPlayerId: string, inPlayerId: string) => { ok: boolean; reason?: string };
  finishLiveMatch: () => Promise<void>;

  setFormation: (formation: FormationId) => void;
  setMentality: (mentality: Mentality) => void;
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

  setActiveTab: (tab: MainTab) => void;
  setSquadSubTab: (sub: SquadSubTab) => void;
  setLeagueSubTab: (sub: LeagueSubTab) => void;
  setClubSubTab: (sub: ClubSubTab) => void;
  setSelectedPlayerId: (playerId: string | null) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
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
  squadSubTab: "roster",
  leagueSubTab: "table",
  clubSubTab: "finances",
  showDbEditor: false,
  showHelp: false,
  theme: "dark",
  selectedPlayerId: null,
  toast: null,

  tutorialDismissed: false,
  tutorialSteps: {
    setTeam: false,
    playMatch: false,
    makeTransfer: false,
    checkFinances: false,
  },
  seenScreenTips: {},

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
      set({
        ...(savedTheme === "light" || savedTheme === "dark" ? { theme: savedTheme } : {}),
        tutorialDismissed: persistedTut.dismissed,
        tutorialSteps: persistedTut.steps,
        seenScreenTips: persistedTips,
      });

      const [db, slots] = await Promise.all([
        loadDatabases([new BundledSource()]),
        storage.listSlots().catch(() => [] as SaveSlotMetadata[]),
      ]);
      set({ baseDatabase: db, saveSlots: slots, isLoadingDb: false });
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

  startNewCareer: async (managerName, clubId) => {
    const db = get().baseDatabase;
    if (!db) return;

    const career = createNewCareer({
      database: db,
      managerName,
      userClubId: clubId,
      seed: `${managerName}-${clubId}-${Date.now()}`,
    });

    const slotId = `career_${Date.now()}`;
    const club = career.database.clubs.find((c) => c.id === clubId);
    const saveName = `${club?.name ?? "Career"} (${managerName.trim() || "Manager"})`;

    set({
      career,
      activeSlotId: slotId,
      activeTab: "home",
      selectedPlayerId: null,
      toast: `Welcome to ${club?.name ?? "your new club"}!`,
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
    set({ activeSlotId: slotId, toast: `Saved "${envelope.metadata.saveName}".` });
  },

  loadCareer: async (slotId) => {
    const envelope = await storage.load(slotId);
    if (!envelope) {
      set({ toast: "Save slot could not be found." });
      return;
    }
    const hydrated: GameState = {
      ...envelope.state,
      transfers: envelope.state.transfers ?? createInitialTransferState(envelope.state.database),
      clubOps:
        envelope.state.clubOps ??
        createInitialClubOperations(
          envelope.state.database,
          envelope.state.userClubId,
          envelope.state.season ?? 2026,
          envelope.state.seed ?? 2026,
        ),
      competitions:
        envelope.state.competitions ??
        createInitialCompetitionsState({
          db: envelope.state.database,
          userClubId: envelope.state.userClubId,
          userLeagueId: envelope.state.userLeagueId,
          season: envelope.state.season ?? 2026,
          seasonStartDate: `${envelope.state.season ?? 2026}-08-01`,
          seed: envelope.state.seed ?? 2026,
        }).competitions,
    };
    set({
      career: hydrated,
      activeSlotId: slotId,
      activeTab: "home",
      selectedPlayerId: null,
      toast: `Loaded "${envelope.metadata.saveName}".`,
    });
  },

  deleteCareer: async (slotId) => {
    await storage.delete(slotId);
    await get().refreshSaveSlots();
    set((s) => ({
      activeSlotId: s.activeSlotId === slotId ? null : s.activeSlotId,
      toast: "Save slot deleted.",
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

    set({
      career: envelope.state,
      activeSlotId: slotId,
      activeTab: "home",
      selectedPlayerId: null,
      toast: `Imported "${envelope.metadata.saveName}".`,
    });
    return { ok: true };
  },

  exitToMenu: () => {
    set({ career: null, activeSlotId: null, selectedPlayerId: null, activeTab: "home" });
  },

  continueDay: async () => {
    const career = get().career;
    if (!career) return;
    const next = advanceDay(career);
    set({ career: next });

    // Autosave quietly if activeSlotId exists
    const slotId = get().activeSlotId;
    if (slotId && !next.liveMatch) {
      const existing = get().saveSlots.find((s) => s.slotId === slotId);
      const club = next.database.clubs.find((c) => c.id === next.userClubId);
      const saveName = existing?.saveName ?? `${club?.name ?? "Career"} (${next.managerName})`;
      storage
        .save(createSaveEnvelope({ slotId, saveName, state: next }))
        .then(() => get().refreshSaveSlots())
        .catch(() => {});
    }
  },

  stepMatch: (minutes) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const playersById = new Map(career.database.players.map((p) => [p.id, p]));
    const target = career.liveMatch.minute + minutes;
    const nextLive =
      minutes === 1
        ? stepMatchMinute(career.liveMatch, playersById)
        : advanceMatchToMinute(career.liveMatch, target, playersById);
    set({ career: { ...career, liveMatch: nextLive } });
  },

  simMatchToEnd: () => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const playersById = new Map(career.database.players.map((p) => [p.id, p]));
    let session = career.liveMatch;
    while (session.status !== "finished") {
      session = stepMatchMinute(session, playersById);
    }
    set({ career: { ...career, liveMatch: session } });
  },

  setLiveMentality: (mentality) => {
    const career = get().career;
    if (!career?.liveMatch) return;
    const side = career.liveMatch.home.clubId === career.userClubId ? "home" : "away";
    const nextLive = applyMatchMentality(career.liveMatch, side, mentality);
    set({ career: { ...career, liveMatch: nextLive } });
  },

  makeLiveSubstitution: (outPlayerId, inPlayerId) => {
    const career = get().career;
    if (!career?.liveMatch) return { ok: false, reason: "No live match in progress." };
    const side = career.liveMatch.home.clubId === career.userClubId ? "home" : "away";
    const playersById = new Map(career.database.players.map((p) => [p.id, p]));
    const res = applyMatchSubstitution(career.liveMatch, side, outPlayerId, inPlayerId, playersById);
    if (!res.ok) return res;
    set({ career: { ...career, liveMatch: res.session } });
    return { ok: true };
  },

  finishLiveMatch: async () => {
    const career = get().career;
    if (!career?.liveMatch || career.liveMatch.status !== "finished") return;
    const next = commitLiveMatchResult(career);
    set({ career: next, activeTab: "home" });
    get().completeTutorialStep("playMatch");

    const slotId = get().activeSlotId;
    if (slotId) {
      const existing = get().saveSlots.find((s) => s.slotId === slotId);
      const club = next.database.clubs.find((c) => c.id === next.userClubId);
      const saveName = existing?.saveName ?? `${club?.name ?? "Career"} (${next.managerName})`;
      storage
        .save(createSaveEnvelope({ slotId, saveName, state: next }))
        .then(() => get().refreshSaveSlots())
        .catch(() => {});
    }
  },

  setFormation: (formation) => {
    const career = get().career;
    if (!career) return;
    const current = career.tacticsByClubId[career.userClubId];
    if (!current) return;
    set({ career: setUserTactics(career, { ...current, formation }) });
    get().completeTutorialStep("setTeam");
  },

  setMentality: (mentality) => {
    const career = get().career;
    if (!career) return;
    const current = career.tacticsByClubId[career.userClubId];
    if (!current) return;
    set({ career: setUserTactics(career, { ...current, mentality }) });
    get().completeTutorialStep("setTeam");
  },

  pickBestXI: () => {
    const career = get().career;
    if (!career) return;
    set({ career: pickBestUserXI(career), toast: "Picked your strongest available XI." });
    get().completeTutorialStep("setTeam");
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

    set({ career: setUserTactics(career, { ...current, lineup, bench }) });
  },

  scoutPlayerAction: (playerId) => {
    const career = get().career;
    if (!career) return;
    set({ career: scoutPlayer(career, playerId), toast: "Scout report completed." });
    get().completeTutorialStep("makeTransfer");
  },

  toggleShortlistAction: (playerId) => {
    const career = get().career;
    if (!career) return;
    const wasListed = career.transfers.shortlistPlayerIds.includes(playerId);
    set({
      career: toggleShortlist(career, playerId),
      toast: wasListed ? "Removed from shortlist." : "Added to shortlist.",
    });
  },

  submitBidAction: (params) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = submitTransferOffer(career, params);
    set({ career: res.state, toast: res.message });
    get().completeTutorialStep("makeTransfer");
    return { ok: res.ok, message: res.message };
  },

  renewContractAction: (playerId, proposedWageEur, years) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = renewPlayerContract(career, playerId, proposedWageEur, years);
    set({ career: res.state, toast: res.message });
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
    return { ok: res.ok, message: res.message };
  },

  respondOfferAction: (offerId, accept) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = respondToIncomingOffer(career, offerId, accept);
    set({ career: res.state, toast: res.message });
    return { ok: res.ok, message: res.message };
  },

  upgradeFacilityAction: (facility) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = upgradeFacility(career, facility);
    set({ career: res.state, toast: res.message });
    return { ok: res.ok, message: res.message };
  },

  signSponsorAction: (offerId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = signSponsorDeal(career, offerId);
    set({ career: res.state, toast: res.message });
    return { ok: res.ok, message: res.message };
  },

  hireStaffAction: (staffId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = hireStaff(career, staffId);
    set({ career: res.state, toast: res.message });
    return { ok: res.ok, message: res.message };
  },

  fireStaffAction: (staffId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = fireStaff(career, staffId);
    set({ career: res.state, toast: res.message });
    return { ok: res.ok, message: res.message };
  },

  setTrainingPlanAction: (focus, intensity) => {
    const career = get().career;
    if (!career) return;
    set({
      career: setTrainingPlan(career, focus, intensity),
      toast: `Training set to ${focus} (${intensity} intensity).`,
    });
  },

  promoteYouthAction: (prospectId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = promoteYouthProspect(career, prospectId);
    set({ career: res.state, toast: res.message });
    return { ok: res.ok, message: res.message };
  },

  rolloverSeasonAction: async () => {
    const career = get().career;
    if (!career) return;
    const next = rolloverSeason(career);
    set({
      career: next,
      activeTab: "home",
      toast: `Welcome to Season ${next.season}/${next.season + 1}!`,
    });

    const slotId = get().activeSlotId;
    if (slotId) {
      const existing = get().saveSlots.find((s) => s.slotId === slotId);
      const club = next.database.clubs.find((c) => c.id === next.userClubId);
      const saveName = existing?.saveName ?? `${club?.name ?? "Career"} (${next.managerName})`;
      storage
        .save(createSaveEnvelope({ slotId, saveName, state: next }))
        .then(() => get().refreshSaveSlots())
        .catch(() => {});
    }
  },

  acceptJobOfferAction: (offerId) => {
    const career = get().career;
    if (!career) return { ok: false, message: "No active career." };
    const res = acceptJobOffer(career, offerId);
    set({ career: res.state, activeTab: "home", toast: res.message });
    return { ok: res.ok, message: res.message };
  },

  setShowDbEditor: (showDbEditor) => set({ showDbEditor, showHelp: false }),
  setShowHelp: (showHelp) => set({ showHelp, showDbEditor: false }),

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
    const fresh: TutorialSteps = {
      setTeam: false,
      playMatch: false,
      makeTransfer: false,
      checkFinances: false,
    };
    savePersistedTutorial({ dismissed: false, steps: fresh });
    set({
      tutorialDismissed: false,
      tutorialSteps: fresh,
      showHelp: false,
      activeTab: "home",
      toast: "Guided First Week restarted!",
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

  setActiveTab: (activeTab) => {
    set({ activeTab });
    if (activeTab === "club" && get().clubSubTab === "finances") {
      get().completeTutorialStep("checkFinances");
    }
  },
  setSquadSubTab: (squadSubTab) => set({ squadSubTab }),
  setLeagueSubTab: (leagueSubTab) => set({ leagueSubTab }),
  setClubSubTab: (clubSubTab) => {
    set({ clubSubTab });
    if (clubSubTab === "finances") {
      get().completeTutorialStep("checkFinances");
    }
  },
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

  setToast: (toast) => set({ toast }),
}));
