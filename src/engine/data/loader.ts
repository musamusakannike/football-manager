import type { ValidationIssue, ValidationReport } from "./validate";
import { validateDatabaseFile } from "./validate";
import { runMigrations } from "./migrations";
import { mergeDatabases } from "./merge";
import { checkIntegrity } from "./integrity";
import { buildGameDatabase, type GameDatabase } from "./gameDatabase";
import type { DatabaseFile, PatchDatabaseFile } from "./schemas/database";

export interface DatabaseSource {
  readonly label: string;
  readText(): Promise<{ name: string; text: string }[]>;
}

export class DatabaseLoadError extends Error {
  readonly report: ValidationReport;
  readonly fileName?: string;

  constructor(message: string, report: ValidationReport, fileName?: string) {
    super(message);
    this.name = "DatabaseLoadError";
    this.report = report;
    this.fileName = fileName;
  }
}

export function parseText(text: string, fileName = "database"): unknown {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error(`File "${fileName}" is empty.`);
  }

  try {
    return JSON.parse(trimmed);
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid JSON in "${fileName}": ${errorMsg}`);
  }
}

export type SafeLoadResult =
  | { ok: true; database: GameDatabase; warnings: ValidationIssue[] }
  | { ok: false; report: ValidationReport; fileName?: string };

export async function loadDatabasesSafe(
  sources: DatabaseSource[],
): Promise<SafeLoadResult> {
  const parsedFiles: (DatabaseFile | PatchDatabaseFile)[] = [];
  const accumulatedWarnings: ValidationIssue[] = [];

  for (const source of sources) {
    let items: { name: string; text: string }[];
    try {
      items = await source.readText();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        report: {
          ok: false,
          issues: [
            {
              severity: "error",
              code: "SOURCE_READ_ERROR",
              path: "",
              message: `Failed reading from source "${source.label}": ${message}`,
            },
          ],
        },
      };
    }

    for (const item of items) {
      let raw: unknown;
      try {
        raw = parseText(item.text, item.name);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          ok: false,
          fileName: item.name,
          report: {
            ok: false,
            issues: [
              {
                severity: "error",
                code: "JSON_PARSE_ERROR",
                path: "",
                message,
              },
            ],
          },
        };
      }

      // Migrations
      const migrationResult = runMigrations(raw);
      if (migrationResult.issues.some((i) => i.severity === "error")) {
        return {
          ok: false,
          fileName: item.name,
          report: {
            ok: false,
            issues: migrationResult.issues,
          },
        };
      }
      accumulatedWarnings.push(
        ...migrationResult.issues.filter((i) => i.severity === "warning"),
      );

      // Validation
      const report = validateDatabaseFile(migrationResult.data);
      if (!report.ok) {
        return {
          ok: false,
          fileName: item.name,
          report,
        };
      }

      accumulatedWarnings.push(
        ...report.issues.filter((i) => i.severity === "warning"),
      );

      const validFile = report.database ?? report.patchDatabase;
      if (!validFile) {
        return {
          ok: false,
          fileName: item.name,
          report: {
            ok: false,
            issues: [
              {
                severity: "error",
                code: "INVALID_DATABASE_DATA",
                path: "",
                message: `File "${item.name}" could not be parsed as a database file.`,
              },
            ],
          },
        };
      }

      parsedFiles.push(validFile);
    }
  }

  if (parsedFiles.length === 0) {
    return {
      ok: false,
      report: {
        ok: false,
        issues: [
          {
            severity: "error",
            code: "NO_DATABASE_FILES",
            path: "",
            message: "No database files were provided to load.",
          },
        ],
      },
    };
  }

  // Merge in order
  const { state: mergeState, warnings: mergeWarnings } = mergeDatabases(parsedFiles);
  accumulatedWarnings.push(...mergeWarnings);

  // Integrity checks
  const integrityIssues = checkIntegrity(mergeState);
  const integrityErrors = integrityIssues.filter((i) => i.severity === "error");
  const integrityWarnings = integrityIssues.filter((i) => i.severity === "warning");
  accumulatedWarnings.push(...integrityWarnings);

  if (integrityErrors.length > 0) {
    return {
      ok: false,
      report: {
        ok: false,
        issues: [...integrityErrors, ...accumulatedWarnings],
      },
    };
  }

  const database = buildGameDatabase(mergeState, accumulatedWarnings);
  return {
    ok: true,
    database,
    warnings: accumulatedWarnings,
  };
}

export async function loadDatabases(sources: DatabaseSource[]): Promise<GameDatabase> {
  const result = await loadDatabasesSafe(sources);
  if (!result.ok) {
    const firstError = result.report.issues.find((i) => i.severity === "error")?.message;
    throw new DatabaseLoadError(
      firstError ? `Database load failed: ${firstError}` : "Database load failed",
      result.report,
      result.fileName,
    );
  }
  return result.database;
}

