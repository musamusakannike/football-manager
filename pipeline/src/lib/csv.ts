import fs from "node:fs";
import { parse, type Options } from "csv-parse";

export type CsvParserOptions = Omit<Options, "columns">;

export interface CsvSample {
  headers: string[];
  sampleRows: Record<string, string>[];
  rowCount: number;
}

export async function parseCsvString<T = Record<string, string>>(
  content: string,
  options?: CsvParserOptions
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    parse(
      content,
      {
        ...options,
        columns: true,
        skip_empty_lines: true,
        trim: true,
      },
      (err, records: T[]) => {
        if (err) return reject(err);
        resolve(records);
      }
    );
  });
}

export async function parseCsvFile<T = Record<string, string>>(
  filePath: string,
  options?: CsvParserOptions
): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const records: T[] = [];
    const parser = parse({
      ...options,
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    const stream = fs.createReadStream(filePath);
    stream
      .pipe(parser)
      .on("data", (data: T) => records.push(data))
      .on("error", (err) => reject(err))
      .on("end", () => resolve(records));
  });
}

export async function streamCsvFile<T = Record<string, string>>(
  filePath: string,
  onRow: (row: T) => void | Promise<void>,
  options?: CsvParserOptions
): Promise<{ rowCount: number; headers: string[] }> {
  return new Promise((resolve, reject) => {
    let rowCount = 0;
    let headers: string[] = [];

    const parser = parse({
      ...options,
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    parser.on("data", (record: T) => {
      rowCount++;
      if (headers.length === 0 && record && typeof record === "object") {
        headers = Object.keys(record as object);
      }

      try {
        const result = onRow(record);
        if (result instanceof Promise) {
          parser.pause();
          result
            .then(() => parser.resume())
            .catch((err: unknown) => {
              parser.destroy(err instanceof Error ? err : new Error(String(err)));
            });
        }
      } catch (err) {
        parser.destroy(err instanceof Error ? err : new Error(String(err)));
      }
    });

    parser.on("error", (err) => reject(err));
    parser.on("end", () => resolve({ rowCount, headers }));

    fs.createReadStream(filePath).pipe(parser);
  });
}

export async function sampleCsvFile(
  filePath: string,
  sampleLimit = 3
): Promise<CsvSample> {
  return new Promise((resolve, reject) => {
    let rowCount = 0;
    let headers: string[] = [];
    const sampleRows: Record<string, string>[] = [];

    const parser = parse({
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    parser.on("data", (row: Record<string, string>) => {
      rowCount++;
      if (headers.length === 0 && row && typeof row === "object") {
        headers = Object.keys(row);
      }
      if (sampleRows.length < sampleLimit) {
        sampleRows.push(row);
      }
    });

    parser.on("error", (err) => reject(err));
    parser.on("end", () => resolve({ headers, sampleRows, rowCount }));

    fs.createReadStream(filePath).pipe(parser);
  });
}
