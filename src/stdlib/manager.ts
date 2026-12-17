import { normalizePath, requestUrl } from "obsidian";
import {
  isStdlibRegistered,
  registerStdlibData,
  validateStdlibPayload,
  type StdlibPayload,
} from "./data";

export interface StdlibAdapter {
  read(path: string): Promise<string>;
  write(path: string, data: string): Promise<void>;
  mkdir(path: string): Promise<void>;
  exists?(path: string): Promise<boolean>;
}

export interface StdlibManagerOptions {
  adapter: StdlibAdapter;
  getPluginDir: () => string;
  getSourceUrls: () => string[];
  onDownloaded: (lib: string) => void;
  onDownloadFailed: (lib: string, message: string) => void;
}

export type StdlibLoadOutcome =
  | { ok: true; source: "memory" | "cache" | "download" }
  | { ok: false; message: string };

const RETRY_COOLDOWN_MS = 20000;
const FETCH_TIMEOUT_MS = 12000;

/**
 * Downloads and caches standard-library data JSON on demand:
 * memory globals → plugin `lib/<lib>.json` cache → network fetch from the
 * configured data source URL. Only pure data is fetched; no remote code runs.
 */
export class StdlibManager {
  private readonly pending = new Map<string, Promise<StdlibLoadOutcome>>();
  private readonly cachePending = new Map<string, Promise<boolean>>();
  private readonly failedAt = new Map<string, number>();
  private readonly errors = new Map<string, string>();

  constructor(private readonly options: StdlibManagerOptions) {}

  lastError(lib: string): string | null {
    return this.errors.get(lib) ?? null;
  }

  isLoaded(lib: string): boolean {
    return isStdlibRegistered(lib);
  }

  cachePath(lib: string): string {
    const dir = normalizePath(this.options.getPluginDir());
    return normalizePath(`${dir}/lib/${lib}.json`);
  }

  /**
   * Loads previously cached stdlib data from the plugin `lib/` folder without
   * touching the network. Returns false when no valid cache file exists.
   */
  loadCached(lib: string): Promise<boolean> {
    if (isStdlibRegistered(lib)) return Promise.resolve(true);
    const running = this.cachePending.get(lib);
    if (running) return running;
    const task = this.readCache(lib)
      .then((cached) => {
        if (!cached) return false;
        registerStdlibData(lib, cached);
        this.errors.delete(lib);
        return true;
      })
      .finally(() => {
        this.cachePending.delete(lib);
      });
    this.cachePending.set(lib, task);
    return task;
  }

  /** Loads cached data or downloads it (shared by concurrent callers). */
  ensure(lib: string): Promise<StdlibLoadOutcome> {
    if (isStdlibRegistered(lib)) {
      return Promise.resolve({ ok: true, source: "memory" });
    }
    const running = this.pending.get(lib);
    if (running) return running;

    const failedAt = this.failedAt.get(lib);
    if (failedAt !== undefined && Date.now() - failedAt < RETRY_COOLDOWN_MS) {
      return Promise.resolve({
        ok: false,
        message: this.errors.get(lib) ?? "Standard library download failed.",
      });
    }

    const task = this.loadOrDownload(lib).finally(() => {
      this.pending.delete(lib);
    });
    this.pending.set(lib, task);
    return task;
  }

  /** Re-fetches the data from the source URL, bypassing the cache/cooldown. */
  forceDownload(lib: string): Promise<StdlibLoadOutcome> {
    const running = this.pending.get(lib);
    if (running) return running;
    this.failedAt.delete(lib);
    const task = this.fetchAndStore(lib).finally(() => {
      this.pending.delete(lib);
    });
    this.pending.set(lib, task);
    return task;
  }

  private async loadOrDownload(lib: string): Promise<StdlibLoadOutcome> {
    const cached = await this.readCache(lib);
    if (cached) {
      registerStdlibData(lib, cached);
      this.errors.delete(lib);
      return { ok: true, source: "cache" };
    }
    return this.fetchAndStore(lib);
  }

  private async readCache(lib: string): Promise<StdlibPayload | null> {
    try {
      const path = this.cachePath(lib);
      const adapter = this.options.adapter;
      if (adapter.exists && !(await adapter.exists(path))) return null;
      const text = await adapter.read(path);
      const data: unknown = JSON.parse(text);
      return validateStdlibPayload(lib, data) ? data : null;
    } catch {
      return null;
    }
  }

  private async fetchAndStore(lib: string): Promise<StdlibLoadOutcome> {
    const urls = Array.from(
      new Set(
        this.options
          .getSourceUrls()
          .map((url) => url.trim())
          .filter(Boolean),
      ),
    );

    let lastMessage = "No standard library data source configured.";
    for (const url of urls) {
      try {
        const text = await this.fetchText(url);
        const data: unknown = JSON.parse(text);
        if (!validateStdlibPayload(lib, data)) {
          lastMessage = `Invalid standard library data from ${url}`;
          continue;
        }
        registerStdlibData(lib, data);
        await this.writeCache(lib, text);
        this.errors.delete(lib);
        this.failedAt.delete(lib);
        this.options.onDownloaded(lib);
        return { ok: true, source: "download" };
      } catch (error) {
        lastMessage = error instanceof Error ? error.message : String(error);
      }
    }

    this.failedAt.set(lib, Date.now());
    this.errors.set(lib, lastMessage);
    this.options.onDownloadFailed(lib, lastMessage);
    return { ok: false, message: lastMessage };
  }

  private fetchText(url: string): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(new Error(`Request timed out: ${url}`));
      }, FETCH_TIMEOUT_MS);
      requestUrl({ url, method: "GET", throw: false }).then(
        (response) => {
          window.clearTimeout(timer);
          if (response.status < 200 || response.status >= 300) {
            reject(new Error(`HTTP ${response.status}`));
            return;
          }
          resolve(response.text);
        },
        (error: unknown) => {
          window.clearTimeout(timer);
          reject(
            new Error(
              error instanceof Error ? error.message : "Network request failed",
            ),
          );
        },
      );
    });
  }

  private async writeCache(lib: string, text: string): Promise<void> {
    try {
      const path = this.cachePath(lib);
      const dir = path.slice(0, Math.max(0, path.lastIndexOf("/")));
      if (dir) {
        try {
          await this.options.adapter.mkdir(dir);
        } catch {
          // Directory may already exist.
        }
      }
      await this.options.adapter.write(path, text);
    } catch {
      // The cache is best effort: the data already lives in engine globals.
    }
  }
}
