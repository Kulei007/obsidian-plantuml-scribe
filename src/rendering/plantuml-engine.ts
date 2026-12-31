import * as Viz from "@plantuml/core/viz-global.js";
import "@plantuml/core/themes.js";
import { renderToString } from "@plantuml/core";
import { parseErrorSvg } from "./error-svg";
import { normalizeSvgTransparentColors } from "./svg-dom";

export type PlantUmlFailureKind = "diagram-error" | "engine-error" | "timeout" | "stale";

export type PlantUmlRenderResult =
  | { ok: true; svg: string; dark: boolean }
  | { ok: false; kind: PlantUmlFailureKind; message: string; line?: number | undefined };

export interface PlantUmlRenderRequest {
  dark: boolean;
  /**
   * Interactive callers (live preview) coalesce: a newer request replaces a
   * still-waiting one, whose caller receives `{ kind: "stale" }`.
   */
  coalesce?: boolean;
  timeoutMs?: number;
  /** Source file path in the vault, for `!include` resolution. */
  sourcePath?: string;
}

interface QueueEntry {
  key: string;
  code: string;
  dark: boolean;
  sourcePath: string;
  resolve: (result: PlantUmlRenderResult) => void;
}

const CACHE_LIMIT = 32;
const DEFAULT_TIMEOUT_MS = 20000;

let vizInstalled = false;

/** Hands Graphviz (bundled via viz-global.js) over before the first render. */
function ensureViz(): void {
  if (vizInstalled) return;
  const holder = window as unknown as Record<string, unknown>;
  if (!holder.PLANTUML_VIZ && Viz) {
    holder.PLANTUML_VIZ = Viz;
  }
  vizInstalled = true;
}

/**
 * Serialized wrapper around `@plantuml/core`'s `renderToString`.
 * - one render at a time (the engine queue is global);
 * - latest-wins coalescing for preview renders;
 * - LRU cache shared by preview, blocks, embeds, export and linter;
 * - PlantUML error images are classified as `diagram-error` with line info.
 */
export class PlantUmlEngine {
  private readonly cache = new Map<string, PlantUmlRenderResult>();
  private readonly queue: QueueEntry[] = [];
  private coalesced: QueueEntry | null = null;
  private running = false;
  private currentSourcePath = "";

  private static keyOf(code: string, dark: boolean): string {
    return `${dark ? "1" : "0"}|${code}`;
  }

  get busy(): boolean {
    return this.running || this.queue.length > 0 || this.coalesced !== null;
  }

  /** Source path seen by the `!include` file loader for the active render. */
  get activeSourcePath(): string {
    return this.currentSourcePath;
  }

  render(code: string, request: PlantUmlRenderRequest): Promise<PlantUmlRenderResult> {
    const key = PlantUmlEngine.keyOf(code, request.dark);
    const cached = this.cache.get(key);
    if (cached) {
      // Refresh LRU position.
      this.cache.delete(key);
      this.cache.set(key, cached);
      return Promise.resolve(cached);
    }

    return new Promise<PlantUmlRenderResult>((resolve) => {
      const entry: QueueEntry = {
        key,
        code,
        dark: request.dark,
        sourcePath: request.sourcePath ?? "",
        resolve,
      };
      if (request.coalesce) {
        if (this.coalesced) {
          this.coalesced.resolve({ ok: false, kind: "stale", message: "superseded" });
        }
        this.coalesced = entry;
      } else {
        this.queue.push(entry);
      }
      this.pump(request.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    });
  }

  private pump(timeoutMs: number): void {
    if (this.running) return;
    const next = this.queue.shift() ?? this.coalesced;
    if (!next) return;
    if (next === this.coalesced) this.coalesced = null;

    this.running = true;
    this.currentSourcePath = next.sourcePath;
    let settled = false;
    let timer = 0;

    const finish = (result: PlantUmlRenderResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      this.store(next.key, result);
      this.currentSourcePath = "";
      this.running = false;
      next.resolve(result);
      queueMicrotask(() => this.pump(DEFAULT_TIMEOUT_MS));
    };

    timer = window.setTimeout(() => {
      finish({
        ok: false,
        kind: "timeout",
        message: "PlantUML render timed out.",
      });
    }, timeoutMs);

    try {
      ensureViz();
      renderToString(
        next.code.split(/\r?\n/),
        (svg) => {
          const error = parseErrorSvg(svg);
          if (error.isError) {
            finish({
              ok: false,
              kind: "diagram-error",
              message: error.message ?? "PlantUML syntax error",
              line: error.line,
            });
          } else {
            finish({
              ok: true,
              svg: normalizeSvgTransparentColors(svg),
              dark: next.dark,
            });
          }
        },
        (message) => {
          finish({
            ok: false,
            kind: "engine-error",
            message: String(message || "PlantUML engine error"),
          });
        },
        { dark: next.dark },
      );
    } catch (error) {
      finish({
        ok: false,
        kind: "engine-error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private store(key: string, result: PlantUmlRenderResult): void {
    if (!result.ok && result.kind !== "diagram-error") return;
    this.cache.delete(key);
    this.cache.set(key, result);
    while (this.cache.size > CACHE_LIMIT) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
  }
}

export const plantUmlEngine = new PlantUmlEngine();
