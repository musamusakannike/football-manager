import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { logger } from "../../lib/log.js";
import { PIPELINE_CONFIG_DIR, TRANSFERMARKT_RAW_DIR } from "../../lib/paths.js";
import { streamCsvFile } from "../../lib/csv.js";

export interface SourcesConfig {
  transfermarkt: {
    baseUrl: string;
    tables: string[];
  };
}

export interface TableDownloadResult {
  table: string;
  csvPath: string;
  sizeBytes: number;
  rowCount: number;
  skipped: boolean;
}

export interface DownloadOptions {
  force?: boolean;
}

export async function loadSourcesConfig(): Promise<SourcesConfig> {
  const configPath = path.join(PIPELINE_CONFIG_DIR, "sources.json");
  const raw = await fs.promises.readFile(configPath, "utf-8");
  return JSON.parse(raw) as SourcesConfig;
}

async function downloadSingleTable(
  url: string,
  csvPath: string,
  table: string
): Promise<void> {
  const maxRetries = 5;
  let attempt = 0;

  while (attempt < maxRetries) {
    attempt++;
    const tempCsvPath = `${csvPath}.tmp`;
    try {
      logger.info(
        `Fetching ${url}${attempt > 1 ? ` (retry ${attempt}/${maxRetries})` : ""}...`
      );
      const response = await fetch(url);

      if (response.status !== 200) {
        // Hard rule: if not 200, STOP immediately. Do not guess other URLs.
        const err = new Error(
          `Failed to download ${url}: HTTP status ${response.status} ${response.statusText}`
        );
        logger.error(err.message);
        throw err;
      }

      const arrayBuffer = await response.arrayBuffer();
      const compressedBuffer = Buffer.from(arrayBuffer);
      const decompressed = zlib.gunzipSync(compressedBuffer);

      fs.writeFileSync(tempCsvPath, decompressed);
      fs.renameSync(tempCsvPath, csvPath);
      return;
    } catch (err: unknown) {
      if (fs.existsSync(tempCsvPath)) {
        try {
          fs.unlinkSync(tempCsvPath);
        } catch {
          // ignore cleanup error
        }
      }

      const errorMessage = err instanceof Error ? err.message : String(err);
      if (errorMessage.includes("HTTP status")) {
        // Re-throw non-200 without retrying
        throw err;
      }

      logger.warn(`Network error downloading ${table}: ${errorMessage}`);
      if (attempt >= maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
}

export async function downloadTransfermarktDataset(
  options: DownloadOptions = {}
): Promise<TableDownloadResult[]> {
  const config = await loadSourcesConfig();
  const { baseUrl, tables } = config.transfermarkt;

  if (!fs.existsSync(TRANSFERMARKT_RAW_DIR)) {
    fs.mkdirSync(TRANSFERMARKT_RAW_DIR, { recursive: true });
  }

  const results: TableDownloadResult[] = [];

  for (const table of tables) {
    const csvFileName = `${table}.csv`;
    const csvPath = path.join(TRANSFERMARKT_RAW_DIR, csvFileName);
    const url = `${baseUrl}${table}.csv.gz`;

    const fileExists = fs.existsSync(csvPath);

    if (fileExists && !options.force) {
      logger.info(`Table "${table}" already exists at ${csvFileName}, counting rows...`);
      const stat = fs.statSync(csvPath);
      const { rowCount } = await streamCsvFile(csvPath, () => {});
      logger.info(
        `✓ [CACHED] ${table}: ${(stat.size / (1024 * 1024)).toFixed(2)} MB, ${rowCount.toLocaleString()} rows`
      );
      results.push({
        table,
        csvPath,
        sizeBytes: stat.size,
        rowCount,
        skipped: true,
      });
      continue;
    }

    await downloadSingleTable(url, csvPath, table);

    const stat = fs.statSync(csvPath);
    const { rowCount } = await streamCsvFile(csvPath, () => {});

    logger.success(
      `✓ [DOWNLOADED] ${table}: ${(stat.size / (1024 * 1024)).toFixed(2)} MB, ${rowCount.toLocaleString()} rows`
    );

    results.push({
      table,
      csvPath,
      sizeBytes: stat.size,
      rowCount,
      skipped: false,
    });
  }

  await writeSourceMetadata(baseUrl, results);

  return results;
}

async function writeSourceMetadata(
  baseUrl: string,
  results: TableDownloadResult[]
): Promise<void> {
  const sourceMdPath = path.join(TRANSFERMARKT_RAW_DIR, "SOURCE.md");
  const now = new Date().toISOString();

  let tableRows = "";
  for (const res of results) {
    const sizeMb = (res.sizeBytes / (1024 * 1024)).toFixed(2);
    tableRows += `| \`${res.table}\` | ${res.rowCount.toLocaleString()} | ${sizeMb} MB |\n`;
  }

  const content = `# Transfermarkt Dataset Snapshot

- **Source URL**: \`${baseUrl}\`
- **Date Downloaded**: ${now}
- **Status**: Raw snapshot de-compressed into local CSV files

## Tables

| Table | Rows | File Size |
|---|---|---|
${tableRows}
## Notes

The dataset snapshot is current to early July 2026 and is no longer updated. 2026/27 squads are not included.
`;

  await fs.promises.writeFile(sourceMdPath, content, "utf-8");
  logger.info(`Wrote SOURCE.md to ${sourceMdPath}`);
}
