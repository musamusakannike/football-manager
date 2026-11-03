export const CURRENT_SCHEMA_VERSION = 1;

export interface MigrationIssue {
  severity: "error" | "warning";
  code: string;
  path: string;
  message: string;
}

export type MigrationFunction = (raw: Record<string, unknown>) => Record<string, unknown>;

// Migration pipeline lookup: map sourceVersion -> migration function to (sourceVersion + 1)
const MIGRATIONS: Record<number, MigrationFunction> = {
  // e.g. 1: migrateV1ToV2,
};

export function runMigrations(raw: unknown): {
  data: unknown;
  issues: MigrationIssue[];
} {
  const issues: MigrationIssue[] = [];

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    issues.push({
      severity: "error",
      code: "INVALID_ROOT_OBJECT",
      path: "",
      message: "Database file must be a JSON object",
    });
    return { data: raw, issues };
  }

  const record = raw as Record<string, unknown>;
  const manifest = record.manifest;

  if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest)) {
    issues.push({
      severity: "error",
      code: "MISSING_MANIFEST",
      path: "manifest",
      message: "Manifest object is missing or invalid",
    });
    return { data: raw, issues };
  }

  const manifestRecord = manifest as Record<string, unknown>;
  const rawVersion = manifestRecord.schemaVersion;

  if (typeof rawVersion !== "number" || !Number.isInteger(rawVersion)) {
    issues.push({
      severity: "error",
      code: "INVALID_SCHEMA_VERSION",
      path: "manifest.schemaVersion",
      message: "schemaVersion must be an integer",
    });
    return { data: raw, issues };
  }

  if (rawVersion > CURRENT_SCHEMA_VERSION) {
    issues.push({
      severity: "error",
      code: "UNSUPPORTED_FUTURE_SCHEMA_VERSION",
      path: "manifest.schemaVersion",
      message: `Schema version ${rawVersion} is newer than maximum supported version ${CURRENT_SCHEMA_VERSION}`,
    });
    return { data: raw, issues };
  }

  if (rawVersion < 1) {
    issues.push({
      severity: "error",
      code: "INVALID_SCHEMA_VERSION",
      path: "manifest.schemaVersion",
      message: `Invalid schema version: ${rawVersion}. Minimum schema version is 1.`,
    });
    return { data: raw, issues };
  }

  let currentVersion = rawVersion;
  let currentData: Record<string, unknown> = { ...record };

  while (currentVersion < CURRENT_SCHEMA_VERSION) {
    const migrator = MIGRATIONS[currentVersion];
    if (!migrator) {
      issues.push({
        severity: "error",
        code: "MISSING_MIGRATION_STEP",
        path: "manifest.schemaVersion",
        message: `No migration found for schema version ${currentVersion} to ${currentVersion + 1}`,
      });
      break;
    }
    currentData = migrator(currentData);
    currentVersion += 1;
  }

  return { data: currentData, issues };
}

