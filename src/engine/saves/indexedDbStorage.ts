import type { SaveEnvelope, SaveSlotMetadata, SaveStorage } from "./types";

const DEFAULT_DB_NAME = "football-manager-saves";
const STORE_NAME = "saves";
const DB_VERSION = 1;

/**
 * Browser IndexedDB implementation of SaveStorage.
 * Isolated from core engine logic so engine tests run cleanly in Node.
 */
export class IndexedDbSaveStorage implements SaveStorage {
  private readonly dbName: string;

  constructor(dbName = DEFAULT_DB_NAME) {
    this.dbName = dbName;
  }

  private openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        reject(new Error("IndexedDB is not available in this environment."));
        return;
      }

      const req = indexedDB.open(this.dbName, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "slotId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB."));
    });
  }

  async listSlots(): Promise<SaveSlotMetadata[]> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as Array<{ slotId: string; envelope: SaveEnvelope }>) ?? [];
        const slots = rows
          .map((r) => r.envelope.metadata)
          .sort((a, b) => (b.savedAt > a.savedAt ? 1 : -1));
        resolve(slots);
      };
      req.onerror = () => reject(req.error ?? new Error("Failed to list saves."));
      tx.oncomplete = () => db.close();
    });
  }

  async load(slotId: string): Promise<SaveEnvelope | null> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(slotId);
      req.onsuccess = () => {
        const row = req.result as { slotId: string; envelope: SaveEnvelope } | undefined;
        resolve(row ? row.envelope : null);
      };
      req.onerror = () => reject(req.error ?? new Error(`Failed to load save slot "${slotId}".`));
      tx.oncomplete = () => db.close();
    });
  }

  async save(envelope: SaveEnvelope): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put({ slotId: envelope.metadata.slotId, envelope });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error("Failed to save game."));
      tx.oncomplete = () => db.close();
    });
  }

  async delete(slotId: string): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(slotId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error(`Failed to delete save slot "${slotId}".`));
      tx.oncomplete = () => db.close();
    });
  }

  async clear(): Promise<void> {
    const db = await this.openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error("Failed to clear saves."));
      tx.oncomplete = () => db.close();
    });
  }
}
