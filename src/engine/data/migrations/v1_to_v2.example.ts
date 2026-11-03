/**
 * Example migration from schemaVersion 1 to schemaVersion 2.
 * This is currently an unregistered demonstration migration.
 */
export function migrateV1ToV2(raw: Record<string, unknown>): Record<string, unknown> {
  // No-op migration for demonstration
  return {
    ...raw,
    manifest: {
      ...(typeof raw.manifest === "object" && raw.manifest !== null ? raw.manifest : {}),
      schemaVersion: 2,
    },
  };
}

