import '@/lib/polyfills';
import {
  buildGameDatabase,
  checkIntegrity,
  mergeDatabases,
  runMigrations,
  validateDatabaseFile,
  type DatabaseFile,
  type GameDatabase,
  type PatchDatabaseFile,
  type ValidationIssue,
} from '@/engine';

// Bundled offline database shared directly with the web app (public/databases/default.json).
// Metro parses this JSON at bundle time so no HTTP fetch is required on device.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const rawDefaultDatabase: unknown = require('../../../public/databases/default.json');

/**
 * Runs the engine's migration, validation, merge, integrity, and indexing pipeline
 * directly on the bundled JSON database object for fast offline mobile startup.
 */
export async function loadMobileBundledDatabase(): Promise<GameDatabase> {
  const warnings: ValidationIssue[] = [];

  const migrationResult = runMigrations(rawDefaultDatabase);
  const migErrors = migrationResult.issues.filter((i) => i.severity === 'error');
  if (migErrors.length > 0) {
    throw new Error(`Database migration failed: ${migErrors[0].message}`);
  }
  warnings.push(...migrationResult.issues.filter((i) => i.severity === 'warning'));

  const report = validateDatabaseFile(migrationResult.data);
  if (!report.ok) {
    const firstErr = report.issues.find((i) => i.severity === 'error');
    throw new Error(
      firstErr
        ? `Database validation failed (${firstErr.path}): ${firstErr.message}`
        : 'Bundled database failed validation.'
    );
  }
  warnings.push(...report.issues.filter((i) => i.severity === 'warning'));

  const validFile = (report.database ?? report.patchDatabase) as DatabaseFile | PatchDatabaseFile;
  const { state: mergeState, warnings: mergeWarnings } = mergeDatabases([validFile]);
  warnings.push(...mergeWarnings);

  const integrityIssues = checkIntegrity(mergeState);
  const integrityErrors = integrityIssues.filter((i) => i.severity === 'error');
  if (integrityErrors.length > 0) {
    throw new Error(`Database integrity check failed: ${integrityErrors[0].message}`);
  }
  warnings.push(...integrityIssues.filter((i) => i.severity === 'warning'));

  return buildGameDatabase(mergeState, warnings);
}
