import type { SaveEnvelope, SaveSlotMetadata, SaveStorage } from "./types";

/**
 * Pure in-memory SaveStorage implementation for unit tests and non-browser runtimes.
 */
export class MemorySaveStorage implements SaveStorage {
  private readonly store = new Map<string, string>();

  async listSlots(): Promise<SaveSlotMetadata[]> {
    const slots: SaveSlotMetadata[] = [];
    for (const raw of this.store.values()) {
      const env = JSON.parse(raw) as SaveEnvelope;
      slots.push(env.metadata);
    }
    return slots.sort((a, b) => (b.savedAt > a.savedAt ? 1 : -1));
  }

  async load(slotId: string): Promise<SaveEnvelope | null> {
    const raw = this.store.get(slotId);
    if (!raw) return null;
    return JSON.parse(raw) as SaveEnvelope;
  }

  async save(envelope: SaveEnvelope): Promise<void> {
    this.store.set(envelope.metadata.slotId, JSON.stringify(envelope));
  }

  async delete(slotId: string): Promise<void> {
    this.store.delete(slotId);
  }

  async clear(): Promise<void> {
    this.store.clear();
  }
}
