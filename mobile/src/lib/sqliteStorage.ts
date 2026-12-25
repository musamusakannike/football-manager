import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import {
  MemorySaveStorage,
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
        CREATE TABLE IF NOT EXISTS save_slots (
          slot_id TEXT PRIMARY KEY NOT NULL,
          metadata_json TEXT NOT NULL,
          envelope_json TEXT NOT NULL,
          saved_at TEXT NOT NULL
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

const webFallback = new MemorySaveStorage();

/**
 * Persistent SQLite-backed implementation of the engine's SaveStorage interface.
 * Uses expo-sqlite on iOS/Android and falls back cleanly on web preview.
 */
export class SqliteSaveStorage implements SaveStorage {
  async listSlots(): Promise<SaveSlotMetadata[]> {
    if (Platform.OS === 'web') return webFallback.listSlots();
    const db = await getDb();
    const rows = await db.getAllAsync<{ metadata_json: string }>(
      'SELECT metadata_json FROM save_slots ORDER BY saved_at DESC'
    );
    const slots: SaveSlotMetadata[] = [];
    for (const row of rows) {
      try {
        slots.push(JSON.parse(row.metadata_json) as SaveSlotMetadata);
      } catch {
        // Ignore corrupted row
      }
    }
    return slots;
  }

  async load(slotId: string): Promise<SaveEnvelope | null> {
    if (Platform.OS === 'web') return webFallback.load(slotId);
    const db = await getDb();
    const row = await db.getFirstAsync<{ envelope_json: string }>(
      'SELECT envelope_json FROM save_slots WHERE slot_id = ?',
      slotId
    );
    if (!row) return null;
    try {
      return JSON.parse(row.envelope_json) as SaveEnvelope;
    } catch {
      return null;
    }
  }

  async save(envelope: SaveEnvelope): Promise<void> {
    if (Platform.OS === 'web') return webFallback.save(envelope);
    const db = await getDb();
    await db.runAsync(
      `INSERT OR REPLACE INTO save_slots (slot_id, metadata_json, envelope_json, saved_at)
       VALUES (?, ?, ?, ?)`,
      envelope.metadata.slotId,
      JSON.stringify(envelope.metadata),
      JSON.stringify(envelope),
      envelope.metadata.savedAt
    );
  }

  async delete(slotId: string): Promise<void> {
    if (Platform.OS === 'web') return webFallback.delete(slotId);
    const db = await getDb();
    await db.runAsync('DELETE FROM save_slots WHERE slot_id = ?', slotId);
  }

  async clear(): Promise<void> {
    if (Platform.OS === 'web') return webFallback.clear();
    const db = await getDb();
    await db.runAsync('DELETE FROM save_slots');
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
