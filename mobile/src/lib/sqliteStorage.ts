import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import {
  IndexedDbSaveStorage,
  MemorySaveStorage,
  computeBaseDatabaseId,
  computeDatabaseDelta,
  computeIncrementalDiff,
  extractSaveCore,
  reassembleGameState,
  type DatabaseFile,
  type GameState,
  type MatchResult,
  type PlayerCareerState,
  type SaveCorePayload,
  type SaveEnvelope,
  type SaveSlotMetadata,
  type SaveStorage,
} from '@/engine';

const DB_NAME = 'touchline_manager.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;

        -- Legacy single-blob table kept for seamless migration of old saves
        CREATE TABLE IF NOT EXISTS save_slots (
          slot_id TEXT PRIMARY KEY NOT NULL,
          metadata_json TEXT NOT NULL,
          envelope_json TEXT NOT NULL,
          saved_at TEXT NOT NULL
        );

        -- v2 Split incremental tables: static DB stored once, career written incrementally & atomically
        CREATE TABLE IF NOT EXISTS base_databases (
          base_db_id TEXT PRIMARY KEY NOT NULL,
          db_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS save_meta (
          slot_id TEXT PRIMARY KEY NOT NULL,
          schema_version INTEGER NOT NULL,
          base_db_id TEXT NOT NULL,
          metadata_json TEXT NOT NULL,
          saved_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS save_core (
          slot_id TEXT PRIMARY KEY NOT NULL,
          core_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS save_fixtures (
          slot_id TEXT PRIMARY KEY NOT NULL,
          fixtures_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS save_results (
          slot_id TEXT NOT NULL,
          fixture_id TEXT NOT NULL,
          result_json TEXT NOT NULL,
          PRIMARY KEY (slot_id, fixture_id)
        );
        CREATE TABLE IF NOT EXISTS save_player_states (
          slot_id TEXT NOT NULL,
          player_id TEXT NOT NULL,
          state_json TEXT NOT NULL,
          PRIMARY KEY (slot_id, player_id)
        );

        CREATE TABLE IF NOT EXISTS app_prefs (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

const webFallback: SaveStorage =
  typeof indexedDB !== 'undefined' ? new IndexedDbSaveStorage('touchline-mobile-web') : new MemorySaveStorage();

/**
 * Persistent SQLite-backed SaveStorage with split tables and incremental atomic writes.
 *
 * - Static database is persisted once in `base_databases` and shared across saves.
 * - Only changed results, changed player states, and compact core/delta state are written
 *   per save inside an exclusive SQLite transaction.
 * - Legacy single-blob saves in `save_slots` are loaded transparently and migrated on read.
 */
export class SqliteSaveStorage implements SaveStorage {
  private readonly baseDbCache = new Map<string, DatabaseFile>();
  private readonly slotBaseDbId = new Map<string, string>();
  private readonly lastSavedState = new Map<string, GameState>();

  async listSlots(): Promise<SaveSlotMetadata[]> {
    if (Platform.OS === 'web') return webFallback.listSlots();
    const db = await getDb();
    const [v2Rows, legacyRows] = await Promise.all([
      db.getAllAsync<{ slot_id: string; metadata_json: string }>(
        'SELECT slot_id, metadata_json FROM save_meta ORDER BY saved_at DESC'
      ),
      db.getAllAsync<{ slot_id: string; metadata_json: string }>(
        'SELECT slot_id, metadata_json FROM save_slots ORDER BY saved_at DESC'
      ),
    ]);

    const bySlot = new Map<string, SaveSlotMetadata>();
    for (const row of legacyRows) {
      try {
        bySlot.set(row.slot_id, JSON.parse(row.metadata_json) as SaveSlotMetadata);
      } catch {
        // Ignore corrupted row
      }
    }
    for (const row of v2Rows) {
      try {
        bySlot.set(row.slot_id, JSON.parse(row.metadata_json) as SaveSlotMetadata);
      } catch {
        // Ignore corrupted row
      }
    }
    return [...bySlot.values()].sort((a, b) => (b.savedAt > a.savedAt ? 1 : -1));
  }

  async load(slotId: string): Promise<SaveEnvelope | null> {
    if (Platform.OS === 'web') return webFallback.load(slotId);
    const db = await getDb();

    // 1. Try v2 split tables first
    const metaRow = await db.getFirstAsync<{
      schema_version: number;
      base_db_id: string;
      metadata_json: string;
    }>('SELECT schema_version, base_db_id, metadata_json FROM save_meta WHERE slot_id = ?', slotId);

    if (metaRow) {
      const [coreRow, fixturesRow, resultRows, psRows] = await Promise.all([
        db.getFirstAsync<{ core_json: string }>(
          'SELECT core_json FROM save_core WHERE slot_id = ?',
          slotId
        ),
        db.getFirstAsync<{ fixtures_json: string }>(
          'SELECT fixtures_json FROM save_fixtures WHERE slot_id = ?',
          slotId
        ),
        db.getAllAsync<{ fixture_id: string; result_json: string }>(
          'SELECT fixture_id, result_json FROM save_results WHERE slot_id = ?',
          slotId
        ),
        db.getAllAsync<{ player_id: string; state_json: string }>(
          'SELECT player_id, state_json FROM save_player_states WHERE slot_id = ?',
          slotId
        ),
      ]);

      let baseDb = this.baseDbCache.get(metaRow.base_db_id);
      if (!baseDb) {
        const baseRow = await db.getFirstAsync<{ db_json: string }>(
          'SELECT db_json FROM base_databases WHERE base_db_id = ?',
          metaRow.base_db_id
        );
        if (baseRow) {
          baseDb = JSON.parse(baseRow.db_json) as DatabaseFile;
          this.baseDbCache.set(metaRow.base_db_id, baseDb);
        }
      }

      if (baseDb && coreRow && fixturesRow) {
        const core = JSON.parse(coreRow.core_json) as SaveCorePayload;
        const fixtures = JSON.parse(fixturesRow.fixtures_json) as GameState['fixtures'];
        const resultsByFixtureId: Record<string, MatchResult> = {};
        for (const r of resultRows) {
          resultsByFixtureId[r.fixture_id] = JSON.parse(r.result_json) as MatchResult;
        }
        const storedPlayerStates: Record<string, PlayerCareerState> = {};
        for (const p of psRows) {
          storedPlayerStates[p.player_id] = JSON.parse(p.state_json) as PlayerCareerState;
        }

        const state = reassembleGameState({
          baseDb,
          core,
          fixtures,
          resultsByFixtureId,
          storedPlayerStates,
        });

        this.slotBaseDbId.set(slotId, metaRow.base_db_id);
        this.lastSavedState.set(slotId, state);

        return {
          saveSchemaVersion: metaRow.schema_version,
          metadata: JSON.parse(metaRow.metadata_json) as SaveSlotMetadata,
          state,
        };
      }
    }

    // 2. Fallback: load legacy v1 single-blob row and migrate transparently
    const legacy = await db.getFirstAsync<{ envelope_json: string }>(
      'SELECT envelope_json FROM save_slots WHERE slot_id = ?',
      slotId
    );
    if (!legacy) return null;

    try {
      const envelope = JSON.parse(legacy.envelope_json) as SaveEnvelope;
      try {
        await this.save(envelope);
        await db.runAsync('DELETE FROM save_slots WHERE slot_id = ?', slotId);
      } catch {
        // Non-fatal: still return legacy envelope
      }
      return envelope;
    } catch {
      return null;
    }
  }

  async save(envelope: SaveEnvelope): Promise<void> {
    if (Platform.OS === 'web') return webFallback.save(envelope);
    const db = await getDb();
    const slotId = envelope.metadata.slotId;
    const state = envelope.state;

    // Resolve or store static base database ONCE
    let baseDbId = this.slotBaseDbId.get(slotId);
    let baseDb = baseDbId ? this.baseDbCache.get(baseDbId) : undefined;
    let needsBaseWrite = false;

    if (!baseDbId || !baseDb) {
      const existingMeta = await db.getFirstAsync<{ base_db_id: string }>(
        'SELECT base_db_id FROM save_meta WHERE slot_id = ?',
        slotId
      );
      if (existingMeta?.base_db_id) {
        baseDbId = existingMeta.base_db_id;
        const baseRow = await db.getFirstAsync<{ db_json: string }>(
          'SELECT db_json FROM base_databases WHERE base_db_id = ?',
          baseDbId
        );
        if (baseRow) {
          baseDb = JSON.parse(baseRow.db_json) as DatabaseFile;
          this.baseDbCache.set(baseDbId, baseDb);
        }
      }

      if (!baseDbId || !baseDb) {
        baseDbId = computeBaseDatabaseId(state.database);
        const existingBase = this.baseDbCache.get(baseDbId);
        if (existingBase) {
          baseDb = existingBase;
        } else {
          const row = await db.getFirstAsync<{ db_json: string }>(
            'SELECT db_json FROM base_databases WHERE base_db_id = ?',
            baseDbId
          );
          if (row) {
            baseDb = JSON.parse(row.db_json) as DatabaseFile;
          } else {
            baseDb = state.database;
            needsBaseWrite = true;
          }
          this.baseDbCache.set(baseDbId, baseDb);
        }
      }
      this.slotBaseDbId.set(slotId, baseDbId);
    }

    const dbDelta = computeDatabaseDelta(baseDb, state.database, baseDbId);
    const core = extractSaveCore(state, dbDelta);
    const prevState = this.lastSavedState.get(slotId) ?? null;
    const diff = computeIncrementalDiff(prevState, state);

    const metadataJson = JSON.stringify(envelope.metadata);
    const coreJson = JSON.stringify(core);
    const fixturesJson = diff.fixturesChanged ? JSON.stringify(state.fixtures) : null;
    const baseDbJson = needsBaseWrite ? JSON.stringify(baseDb) : null;

    await db.withExclusiveTransactionAsync(async (txn) => {
      if (needsBaseWrite && baseDbJson) {
        await txn.runAsync(
          'INSERT OR IGNORE INTO base_databases (base_db_id, db_json) VALUES (?, ?)',
          baseDbId!,
          baseDbJson
        );
      }

      await txn.runAsync(
        `INSERT OR REPLACE INTO save_meta (slot_id, schema_version, base_db_id, metadata_json, saved_at)
         VALUES (?, ?, ?, ?, ?)`,
        slotId,
        envelope.saveSchemaVersion,
        baseDbId!,
        metadataJson,
        envelope.metadata.savedAt
      );

      await txn.runAsync(
        'INSERT OR REPLACE INTO save_core (slot_id, core_json) VALUES (?, ?)',
        slotId,
        coreJson
      );

      if (fixturesJson !== null) {
        await txn.runAsync(
          'INSERT OR REPLACE INTO save_fixtures (slot_id, fixtures_json) VALUES (?, ?)',
          slotId,
          fixturesJson
        );
      }

      if (diff.upsertedResults.length > 0) {
        const stmt = await txn.prepareAsync(
          'INSERT OR REPLACE INTO save_results (slot_id, fixture_id, result_json) VALUES (?, ?, ?)'
        );
        try {
          for (const [fixtureId, result] of diff.upsertedResults) {
            await stmt.executeAsync(slotId, fixtureId, JSON.stringify(result));
          }
        } finally {
          await stmt.finalizeAsync();
        }
      }
      for (const fixtureId of diff.deletedResultIds) {
        await txn.runAsync(
          'DELETE FROM save_results WHERE slot_id = ? AND fixture_id = ?',
          slotId,
          fixtureId
        );
      }

      if (diff.upsertedPlayerStates.length > 0) {
        const stmt = await txn.prepareAsync(
          'INSERT OR REPLACE INTO save_player_states (slot_id, player_id, state_json) VALUES (?, ?, ?)'
        );
        try {
          for (const [playerId, ps] of diff.upsertedPlayerStates) {
            await stmt.executeAsync(slotId, playerId, JSON.stringify(ps));
          }
        } finally {
          await stmt.finalizeAsync();
        }
      }
      for (const playerId of diff.deletedPlayerStateIds) {
        await txn.runAsync(
          'DELETE FROM save_player_states WHERE slot_id = ? AND player_id = ?',
          slotId,
          playerId
        );
      }
    });

    this.lastSavedState.set(slotId, state);
  }

  async delete(slotId: string): Promise<void> {
    if (Platform.OS === 'web') return webFallback.delete(slotId);
    this.lastSavedState.delete(slotId);
    this.slotBaseDbId.delete(slotId);
    const db = await getDb();
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.runAsync('DELETE FROM save_slots WHERE slot_id = ?', slotId);
      await txn.runAsync('DELETE FROM save_meta WHERE slot_id = ?', slotId);
      await txn.runAsync('DELETE FROM save_core WHERE slot_id = ?', slotId);
      await txn.runAsync('DELETE FROM save_fixtures WHERE slot_id = ?', slotId);
      await txn.runAsync('DELETE FROM save_results WHERE slot_id = ?', slotId);
      await txn.runAsync('DELETE FROM save_player_states WHERE slot_id = ?', slotId);
    });
  }

  async clear(): Promise<void> {
    if (Platform.OS === 'web') return webFallback.clear();
    this.lastSavedState.clear();
    this.slotBaseDbId.clear();
    const db = await getDb();
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.runAsync('DELETE FROM save_slots');
      await txn.runAsync('DELETE FROM save_meta');
      await txn.runAsync('DELETE FROM save_core');
      await txn.runAsync('DELETE FROM save_fixtures');
      await txn.runAsync('DELETE FROM save_results');
      await txn.runAsync('DELETE FROM save_player_states');
    });
  }
}

const memPrefs = new Map<string, string>();

export async function getPref(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return memPrefs.get(key) ?? null;
      }
    }
    return memPrefs.get(key) ?? null;
  }
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM app_prefs WHERE key = ?',
      key
    );
    return row?.value ?? null;
  } catch {
    return memPrefs.get(key) ?? null;
  }
}

export async function setPref(key: string, value: string | null): Promise<void> {
  if (value === null) memPrefs.delete(key);
  else memPrefs.set(key, value);

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, value);
      } catch {
        // Ignore storage errors
      }
    }
    return;
  }
  try {
    const db = await getDb();
    if (value === null) {
      await db.runAsync('DELETE FROM app_prefs WHERE key = ?', key);
    } else {
      await db.runAsync(
        'INSERT OR REPLACE INTO app_prefs (key, value) VALUES (?, ?)',
        key,
        value
      );
    }
  } catch {
    // Ignore storage errors
  }
}
