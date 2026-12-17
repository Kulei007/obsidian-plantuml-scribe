export const SUPPORTED_STDLIBS = ["c4"] as const;

/** Hosted JSON data for the C4 standard library (raw GitHub). */
export const DEFAULT_STDLIB_SOURCE_URL =
  "https://raw.githubusercontent.com/Kulei007/obsidian-plantuml-scribe/main/stdlib/c4.json";

/** Mirror tried when the default source is unreachable (jsDelivr CDN). */
export const FALLBACK_STDLIB_SOURCE_URL =
  "https://cdn.jsdelivr.net/gh/Kulei007/obsidian-plantuml-scribe@main/stdlib/c4.json";

/** Standard library file map: file name -> lines (or raw text). */
export type StdlibFiles = Record<string, string | string[]>;

export interface StdlibPayload {
  lib?: string;
  info?: Record<string, unknown>;
  json?: Record<string, unknown>;
  files: StdlibFiles;
  source?: string;
}

interface StdlibGlobals {
  PLANTUML_STDLIB?: Record<string, unknown>;
  PLANTUML_STDLIB_JSON?: Record<string, unknown>;
  PLANTUML_STDLIB_INFO?: Record<string, unknown>;
}

function stdlibGlobals(): StdlibGlobals {
  return window as unknown as StdlibGlobals;
}

export function isSupportedStdlib(lib: string): boolean {
  return (SUPPORTED_STDLIBS as readonly string[]).includes(lib.toLowerCase());
}

/** Whether the stdlib data has been handed to the PlantUML engine globals. */
export function isStdlibRegistered(lib: string): boolean {
  const map = stdlibGlobals().PLANTUML_STDLIB;
  return !!map && Object.prototype.hasOwnProperty.call(map, lib);
}

export function validateStdlibPayload(
  expectedLib: string,
  value: unknown,
): value is StdlibPayload {
  if (!value || typeof value !== "object") return false;
  const payload = value as Record<string, unknown>;
  if (
    payload.lib !== undefined &&
    (typeof payload.lib !== "string" ||
      payload.lib.toLowerCase() !== expectedLib.toLowerCase())
  ) {
    return false;
  }
  const files = payload.files;
  if (!files || typeof files !== "object" || Array.isArray(files)) return false;
  const entries = Object.entries(files as Record<string, unknown>);
  if (entries.length === 0) return false;
  return entries.every(
    ([, content]) =>
      typeof content === "string" ||
      (Array.isArray(content) &&
        content.every((line) => typeof line === "string")),
  );
}

/** Hands stdlib data over to the engine through its documented globals. */
export function registerStdlibData(lib: string, payload: StdlibPayload): void {
  const holder = stdlibGlobals();
  holder.PLANTUML_STDLIB = holder.PLANTUML_STDLIB ?? {};
  holder.PLANTUML_STDLIB[lib] = payload.files;
  holder.PLANTUML_STDLIB_JSON = holder.PLANTUML_STDLIB_JSON ?? {};
  holder.PLANTUML_STDLIB_JSON[lib] = payload.json ?? {};
  holder.PLANTUML_STDLIB_INFO = holder.PLANTUML_STDLIB_INFO ?? {};
  holder.PLANTUML_STDLIB_INFO[lib] = payload.info ?? {};
}

const STDLIB_INCLUDE_RE = /^\s*!include(?:_once|_many|sub)?\s+<([^>\s/]+)\//gm;

/** Lower-case library name from `<Lib/File>` include paths or targets. */
export function stdlibTargetLib(target: string): string {
  const inner = target.trim().replace(/^</, "").split(/[>\s]/)[0] ?? "";
  return (inner.split("/")[0] ?? "").toLowerCase();
}

/** Standard library names referenced by `<Lib/...>` includes in the code. */
export function stdlibLibsUsedByCode(code: string): string[] {
  const libs = new Set<string>();
  STDLIB_INCLUDE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = STDLIB_INCLUDE_RE.exec(code)) !== null) {
    libs.add(match[1].toLowerCase());
  }
  return [...libs];
}
