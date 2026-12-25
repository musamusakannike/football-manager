import type { DatabaseFile } from "../data/schemas/database";
import type { GameState, PlayerCareerState } from "../game/types";
import type { MatchResult } from "../match/types";
import {
  computeBaseDatabaseId,
  computeDatabaseDelta,
  computeIncrementalDiff,
  extractSaveCore,
  reassembleGameState,
  type SaveCorePayload,
} from "./deltaStorage";
import type { SaveEnvelope, SaveSlotMetadata, SaveStorage } from "./types";

const DEFAULT_DB_NAME = "football-manager-saves";
const LEGACY_STORE = "saves";
const BASE_DB_STORE = "base_databases";
const META_STORE = "save_meta";
const CORE_STORE = "save_core";
const FIXTURES_STORE = "save_fixtures";
const RESULTS_STORE = "save_results";
const PLAYER_STATES_STORE = "save_player_states";
const DB_VERSION = 2;

interface MetaRecord {
  slotId: string;
  saveSchemaVersion: number;
  baseDbId: string;
  metadata: SaveSlotMetadata;
}

/**
 * Browser IndexedDB implementation of SaveStorage (v2).
 *
 * Stores the static base database ONCE in `base_databases` and splits each career
 * into incremental object stores (`save_meta`, `save_core`, `save_fixtures`,
 * `save_results`, `save_player_states`) written atomically inside a single
 * IndexedDB readwrite transaction.
 *
 * Seamlessly reads and migrates legacy v1 single-blob saves from `saves`.
 */
export class IndexedDbSaveStorage implements SaveStorage {
  private readonly dbName: string;
  private dbPromise: Promise<IDBDatabase> | null = null;
  private readonly baseDbCache = new Map<string, DatabaseFile>();
  private readonly slotBaseDbId = new Map<string, string>();
  private readonly lastSavedState = new Map<string, GameState>();

  constructor(dbName = DEFAULT_DB_NAME) {
    this.dbName = dbName;
  }

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        this.dbPromise = null;
        reject(new Error("IndexedDB is not available in this environment."));
        return;
      }

      const req = indexedDB.open(this.dbName, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LEGACY_STORE)) {
          db.createObjectStore(LEGACY_STORE, { keyPath: "slotId" });
        }
        if (!db.objectStoreNames.contains(BASE_DB_STORE)) {
          db.createObjectStore(BASE_DB_STORE, { keyPath: "baseDbId" });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: "slotId" });
        }
        if (!db.objectStoreNames.contains(CORE_STORE)) {
          db.createObjectStore(CORE_STORE, { keyPath: "slotId" });
        }
        if (!db.objectStoreNames.contains(FIXTURES_STORE)) {
          db.createObjectStore(FIXTURES_STORE, { keyPath: "slotId" });
        }
        if (!db.objectStoreNames.contains(RESULTS_STORE)) {
          const store = db.createObjectStore(RESULTS_STORE, { keyPath: ["slotId", "fixtureId"] });
          store.createIndex("by_slot", "slotId", { unique: false });
        }
        if (!db.objectStoreNames.contains(PLAYER_STATES_STORE)) {
          const store = db.createObjectStore(PLAYER_STATES_STORE, { keyPath: ["slotId", "playerId"] });
          store.createIndex("by_slot", "slotId", { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        this.dbPromise = null;
        reject(req.error ?? new Error("Failed to open IndexedDB."));
      };
    });
    return this.dbPromise;
  }

  private reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed."));
    });
  }

  private txDone(tx: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed."));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted."));
    });
  }

  async listSlots(): Promise<SaveSlotMetadata[]> {
    const db = await this.openDb();
    const tx = db.transaction([META_STORE, LEGACY_STORE], "readonly");
    const [metaRows, legacyRows] = await Promise.all([
      this.reqToPromise(tx.objectStore(META_STORE).getAll()) as Promise<MetaRecord[]>,
      this.reqToPromise(tx.objectStore(LEGACY_STORE).getAll()) as Promise<
        Array<{ slotId: string; envelope: SaveEnvelope }>
      >,
    ]);

    const bySlot = new Map<string, SaveSlotMetadata>();
    for (const row of legacyRows ?? []) {
      if (row?.envelope?.metadata) {
        bySlot.set(row.slotId, row.envelope.metadata);
      }
    }
    for (const row of metaRows ?? []) {
      if (row?.metadata) {
        bySlot.set(row.slotId, row.metadata);
      }
    }
    return [...bySlot.values()].sort((a, b) => (b.savedAt > a.savedAt ? 1 : -1));
  }

  async load(slotId: string): Promise<SaveEnvelope | null> {
    const db = await this.openDb();

    // 1. Try v2 split stores first
    const tx = db.transaction(
      [META_STORE, CORE_STORE, FIXTURES_STORE, RESULTS_STORE, PLAYER_STATES_STORE],
      "readonly",
    );
    const [meta, coreRow, fixturesRow, resultRows, psRows] = await Promise.all([
      this.reqToPromise(tx.objectStore(META_STORE).get(slotId)) as Promise<MetaRecord | undefined>,
      this.reqToPromise(tx.objectStore(CORE_STORE).get(slotId)) as Promise<
        { slotId: string; core: SaveCorePayload } | undefined
      >,
      this.reqToPromise(tx.objectStore(FIXTURES_STORE).get(slotId)) as Promise<
        { slotId: string; fixtures: GameState["fixtures"] } | undefined
      >,
      this.reqToPromise(
        tx.objectStore(RESULTS_STORE).index("by_slot").getAll(slotId),
      ) as Promise<Array<{ slotId: string; fixtureId: string; result: MatchResult }>>,
      this.reqToPromise(
        tx.objectStore(PLAYER_STATES_STORE).index("by_slot").getAll(slotId),
      ) as Promise<Array<{ slotId: string; playerId: string; state: PlayerCareerState }>>,
    ]);

    if (meta && coreRow && fixturesRow) {
      let baseDb = this.baseDbCache.get(meta.baseDbId);
      if (!baseDb) {
        const dbTx = db.transaction(BASE_DB_STORE, "readonly");
        const baseRow = (await this.reqToPromise(
          dbTx.objectStore(BASE_DB_STORE).get(meta.baseDbId),
        )) as { baseDbId: string; database: DatabaseFile } | undefined;
        if (baseRow?.database) {
          baseDb = baseRow.database;
          this.baseDbCache.set(meta.baseDbId, baseDb);
        }
      }
      if (baseDb) {
        const resultsByFixtureId: Record<string, MatchResult> = {};
        for (const r of resultRows ?? []) resultsByFixtureId[r.fixtureId] = r.result;
        const storedPlayerStates: Record<string, PlayerCareerState> = {};
        for (const p of psRows ?? []) storedPlayerStates[p.playerId] = p.state;

        const state = reassembleGameState({
          baseDb,
          core: coreRow.core,
          fixtures: fixturesRow.fixtures,
          resultsByFixtureId,
          storedPlayerStates,
        });

        this.slotBaseDbId.set(slotId, meta.baseDbId);
        this.lastSavedState.set(slotId, state);

        return {
          saveSchemaVersion: meta.saveSchemaVersion,
          metadata: meta.metadata,
          state,
        };
      }
    }

    // 2. Fallback: migrate legacy v1 single-blob save cleanly on read
    const legTx = db.transaction(LEGACY_STORE, "readonly");
    const legacy = (await this.reqToPromise(legTx.objectStore(LEGACY_STORE).get(slotId))) as
      | { slotId: string; envelope: SaveEnvelope }
      | undefined;
    if (!legacy?.envelope) return null;

    // Migrate silently to v2 split stores so subsequent saves are incremental
    try {
      await this.save(legacy.envelope);
      const delTx = db.transaction(LEGACY_STORE, "readwrite");
      delTx.objectStore(LEGACY_STORE).delete(slotId);
      await this.txDone(delTx);
    } catch {
      // Non-fatal: still return legacy envelope
    }

    return legacy.envelope;
  }

  async save(envelope: SaveEnvelope): Promise<void> {
    const db = await this.openDb();
    const slotId = envelope.metadata.slotId;
    const state = envelope.state;

    // Resolve or persist the static base database ONCE
    let baseDbId = this.slotBaseDbId.get(slotId);
    let baseDb = baseDbId ? this.baseDbCache.get(baseDbId) : undefined;
    let needsBaseWrite = false;

    if (!baseDbId || !baseDb) {
      // Check if slot already has a registered baseDbId in IndexedDB
      const metaTx = db.transaction([META_STORE, BASE_DB_STORE], "readonly");
      const existingMeta = (await this.reqToPromise(
        metaTx.objectStore(META_STORE).get(slotId),
      )) as MetaRecord | undefined;

      if (existingMeta?.baseDbId) {
        baseDbId = existingMeta.baseDbId;
        const baseRow = (await this.reqToPromise(
          metaTx.objectStore(BASE_DB_STORE).get(baseDbId),
        )) as { baseDbId: string; database: DatabaseFile } | undefined;
        if (baseRow?.database) {
          baseDb = baseRow.database;
          this.baseDbCache.set(baseDbId, baseDb);
        }
      }

      if (!baseDbId || !baseDb) {
        baseDbId = computeBaseDatabaseId(state.database);
        const existingBase = this.baseDbCache.get(baseDbId) ?? (
          (await this.reqToPromise(
            db.transaction(BASE_DB_STORE, "readonly").objectStore(BASE_DB_STORE).get(baseDbId),
          )) as { baseDbId: string; database: DatabaseFile } | undefined
        )?.database;

        if (existingBase) {
          baseDb = existingBase;
        } else {
          baseDb = state.database;
          needsBaseWrite = true;
        }
        this.baseDbCache.set(baseDbId, baseDb);
      }
      this.slotBaseDbId.set(slotId, baseDbId);
    }

    const dbDelta = computeDatabaseDelta(baseDb, state.database, baseDbId);
    const core = extractSaveCore(state, dbDelta);
    const prevState = this.lastSavedState.get(slotId) ?? null;
    const diff = computeIncrementalDiff(prevState, state);

    const storeNames = [
      META_STORE,
      CORE_STORE,
      FIXTURES_STORE,
      RESULTS_STORE,
      PLAYER_STATES_STORE,
      ...(needsBaseWrite ? [BASE_DB_STORE] : []),
    ];

    const tx = db.transaction(storeNames, "readwrite");

    if (needsBaseWrite) {
      tx.objectStore(BASE_DB_STORE).put({ baseDbId, database: baseDb });
    }

    const metaRecord: MetaRecord = {
      slotId,
      saveSchemaVersion: envelope.saveSchemaVersion,
      baseDbId,
      metadata: envelope.metadata,
    };
    tx.objectStore(META_STORE).put(metaRecord);
    tx.objectStore(CORE_STORE).put({ slotId, core });

    if (diff.fixturesChanged) {
      tx.objectStore(FIXTURES_STORE).put({ slotId, fixtures: state.fixtures });
    }

    const resStore = tx.objectStore(RESULTS_STORE);
    for (const [fixtureId, result] of diff.upsertedResults) {
      resStore.put({ slotId, fixtureId, result });
    }
    for (const fixtureId of diff.deletedResultIds) {
      resStore.delete([slotId, fixtureId]);
    }

    const psStore = tx.objectStore(PLAYER_STATES_STORE);
    for (const [playerId, ps] of diff.upsertedPlayerStates) {
      psStore.put({ slotId, playerId, state: ps });
    }
    for (const playerId of diff.deletedPlayerStateIds) {
      psStore.delete([slotId, playerId]);
    }

    await this.txDone(tx);
    this.lastSavedState.set(slotId, state);
  }

  async delete(slotId: string): Promise<void> {
    const db = await this.openDb();
    this.lastSavedState.delete(slotId);
    this.slotBaseDbId.delete(slotId);

    const tx = db.transaction(
      [LEGACY_STORE, META_STORE, CORE_STORE, FIXTURES_STORE, RESULTS_STORE, PLAYER_STATES_STORE],
      "readwrite",
    );
    tx.objectStore(LEGACY_STORE).delete(slotId);
    tx.objectStore(META_STORE).delete(slotId);
    tx.objectStore(CORE_STORE).delete(slotId);
    tx.objectStore(FIXTURES_STORE).delete(slotId);

    const deleteBySlot = (store: IDBObjectStore) => {
      const cursorReq = store.index("by_slot").openKeyCursor(IDBKeyRange.only(slotId));
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          store.delete(cursor.primaryKey);
          cursor.continue();
        }
      };
    };
    deleteBySlot(tx.objectStore(RESULTS_STORE));
    deleteBySlot(tx.objectStore(PLAYER_STATES_STORE));

    await this.txDone(tx);
  }

  async clear(): Promise<void> {
    const db = await this.openDb();
    this.lastSavedState.clear();
    this.slotBaseDbId.clear();
    const tx = db.transaction(
      [LEGACY_STORE, META_STORE, CORE_STORE, FIXTURES_STORE, RESULTS_STORE, PLAYER_STATES_STORE],
      "readwrite",
    );
    tx.objectStore(LEGACY_STORE).clear();
    tx.objectStore(META_STORE).clear();
    tx.objectStore(CORE_STORE).clear();
    tx.objectStore(FIXTURES_STORE).clear();
    tx.objectStore(RESULTS_STORE).clear();
    tx.objectStore(PLAYER_STATES_STORE).clear();
    await this.txDone(tx);
  }
}
