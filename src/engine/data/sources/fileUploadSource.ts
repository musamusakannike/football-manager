import type { DatabaseSource } from "../loader";

export class FileUploadSource implements DatabaseSource {
  readonly label: string;
  private readonly files: File[];

  constructor(files: File[], label = "Uploaded Files") {
    this.files = files;
    this.label = label;
  }

  async readText(): Promise<{ name: string; text: string }[]> {
    const results: { name: string; text: string }[] = [];

    for (const file of this.files) {
      const text = await file.text();
      results.push({
        name: file.name,
        text,
      });
    }

    return results;
  }
}

/**
 * FUTURE STUB: FolderSource (Electron / Tauri / Node desktop runtime)
 * 
 * In a desktop environment (e.g. Electron with node integration or Tauri IPC),
 * players will be able to point the game to a local folder on disk containing
 * database and patch files.
 * 
 * Example future implementation:
 * ```ts
 * export class FolderSource implements DatabaseSource {
 *   readonly label: string;
 *   constructor(private readonly dirPath: string) { ... }
 *   async readText(): Promise<{ name: string; text: string }[]> {
 *     // Read directory entries from disk via fs.promises.readdir or Tauri fs plugin,
 *     // filter and read text of each file, returning array of { name, text }.
 *   }
 * }
 * ```
 */

