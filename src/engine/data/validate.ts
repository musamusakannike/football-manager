import { KNOWN_CAPABILITIES, type KnownCapability } from "./registry";
import {
  databaseFileSchema,
  patchDatabaseFileSchema,
  type DatabaseFile,
  type PatchDatabaseFile,
} from "./schemas/database";
import { manifestSchema } from "./schemas/manifest";

export type Severity = "error" | "warning";

export interface ValidationIssue {
  severity: Severity;
  code: string;
  path: string;
  message: string;
}

export interface ValidationReport {
  ok: boolean;
  issues: ValidationIssue[];
  fileInfo?: {
    id: string;
    name: string;
    mode: string;
    usesRealNames: boolean;
  };
  database?: DatabaseFile;
  patchDatabase?: PatchDatabaseFile;
}

export function formatZodPath(path: (string | number | symbol)[]): string {
  return path.reduce<string>((acc, segment) => {
    if (typeof segment === "number") {
      return `${acc}[${segment}]`;
    }
    const str = String(segment);
    return acc ? `${acc}.${str}` : str;
  }, "");
}

const KNOWN_ROOT_KEYS = new Set([
  "manifest",
  "nations",
  "leagues",
  "clubs",
  "players",
  "remove",
]);

export function extractExtraCollections(raw: Record<string, unknown>): Record<string, unknown> {
  const extraCollections: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!KNOWN_ROOT_KEYS.has(key)) {
      extraCollections[key] = value;
    }
  }
  return extraCollections;
}

export function validateDatabaseFile(raw: unknown): ValidationReport {
  const issues: ValidationIssue[] = [];

  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return {
      ok: false,
      issues: [
        {
          severity: "error",
          code: "INVALID_JSON_ROOT",
          path: "",
          message: "Database root must be a JSON object",
        },
      ],
    };
  }

  const rawRecord = raw as Record<string, unknown>;

  // Check manifest presence first to inspect mode and basic info
  const manifestParse = manifestSchema.safeParse(rawRecord.manifest);
  let fileInfo: ValidationReport["fileInfo"];

  if (manifestParse.success) {
    const manifest = manifestParse.data;
    fileInfo = {
      id: manifest.id,
      name: manifest.name,
      mode: manifest.mode,
      usesRealNames: manifest.usesRealNames,
    };

    // Check capability requirements
    for (const req of manifest.requires) {
      if (!KNOWN_CAPABILITIES.includes(req as KnownCapability)) {
        issues.push({
          severity: "warning",
          code: "UNKNOWN_REQUIRED_CAPABILITY",
          path: "manifest.requires",
          message: `Database requires unknown capability "${req}".`,
        });
      }
    }
  } else {
    // If manifest has errors, report them
    for (const issue of manifestParse.error.issues) {
      issues.push({
        severity: "error",
        code: issue.code,
        path: `manifest${issue.path.length > 0 ? "." + formatZodPath(issue.path) : ""}`,
        message: issue.message,
      });
    }
  }

  const mode =
    manifestParse.success
      ? manifestParse.data.mode
      : rawRecord.manifest && typeof rawRecord.manifest === "object" && (rawRecord.manifest as Record<string, unknown>).mode === "patch"
        ? "patch"
        : "replace";

  const extraCollections = extractExtraCollections(rawRecord);

  if (mode === "patch") {
    const parseResult = patchDatabaseFileSchema.safeParse(rawRecord);
    if (!parseResult.success) {
      for (const issue of parseResult.error.issues) {
        issues.push({
          severity: "error",
          code: issue.code,
          path: formatZodPath(issue.path),
          message: issue.message,
        });
      }
    }

    const hasErrors = issues.some((i) => i.severity === "error");
    if (!hasErrors && parseResult.success) {
      const patchDatabase: PatchDatabaseFile = {
        manifest: parseResult.data.manifest,
        nations: parseResult.data.nations,
        leagues: parseResult.data.leagues,
        clubs: parseResult.data.clubs,
        players: parseResult.data.players,
        remove: parseResult.data.remove,
        extraCollections,
      };

      return {
        ok: true,
        issues,
        fileInfo,
        patchDatabase,
      };
    }
  } else {
    const parseResult = databaseFileSchema.safeParse(rawRecord);
    if (!parseResult.success) {
      for (const issue of parseResult.error.issues) {
        issues.push({
          severity: "error",
          code: issue.code,
          path: formatZodPath(issue.path),
          message: issue.message,
        });
      }
    }

    const hasErrors = issues.some((i) => i.severity === "error");
    if (!hasErrors && parseResult.success) {
      const database: DatabaseFile = {
        manifest: parseResult.data.manifest,
        nations: parseResult.data.nations,
        leagues: parseResult.data.leagues,
        clubs: parseResult.data.clubs,
        players: parseResult.data.players,
        remove: parseResult.data.remove,
        extraCollections,
      };

      return {
        ok: true,
        issues,
        fileInfo,
        database,
      };
    }
  }

  return {
    ok: !issues.some((i) => i.severity === "error"),
    issues,
    fileInfo,
  };
}

