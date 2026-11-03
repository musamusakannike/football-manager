import type { DatabaseSource } from "../loader";

export class BundledSource implements DatabaseSource {
  readonly label: string;
  private readonly url: string;
  private readonly customFetch?: typeof fetch;

  constructor(options?: { label?: string; url?: string; fetch?: typeof fetch }) {
    this.label = options?.label ?? "Bundled Database";
    this.url = options?.url ?? "/databases/default.json";
    this.customFetch = options?.fetch;
  }

  async readText(): Promise<{ name: string; text: string }[]> {
    const fetchFn = this.customFetch ?? (typeof fetch !== "undefined" ? fetch : undefined);
    if (!fetchFn) {
      throw new Error("No fetch implementation available for BundledSource");
    }

    const response = await fetchFn(this.url);
    if (!response.ok) {
      throw new Error(`Failed to load bundled database from ${this.url}: ${response.status} ${response.statusText}`);
    }

    const text = await response.text();
    const fileName = this.url.split("/").pop() ?? "default.json";
    return [{ name: fileName, text }];
  }
}

