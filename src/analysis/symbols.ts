import { classifyPlantUml, stripPlantUmlComments } from "../templates";

export type SymbolKind =
  | "participant"
  | "actor"
  | "boundary"
  | "control"
  | "entity"
  | "database"
  | "collections"
  | "queue"
  | "class"
  | "abstract"
  | "interface"
  | "enum"
  | "struct"
  | "annotation"
  | "exception"
  | "metaclass"
  | "stereotype"
  | "usecase"
  | "component"
  | "node"
  | "artifact"
  | "cloud"
  | "folder"
  | "frame"
  | "storage"
  | "card"
  | "agent"
  | "rectangle"
  | "file"
  | "stack"
  | "package"
  | "namespace"
  | "state"
  | "object"
  | "map"
  | "member"
  | "define"
  | "lane";

export interface PlantUmlSymbol {
  name: string;
  kind: SymbolKind;
  /** 1-based line of the first occurrence within the parsed text. */
  line: number;
  label?: string;
  container?: string;
}

const DECLARATION_KINDS: Record<string, SymbolKind> = {
  participant: "participant",
  actor: "actor",
  boundary: "boundary",
  control: "control",
  entity: "entity",
  database: "database",
  collections: "collections",
  queue: "queue",
  class: "class",
  "abstract class": "abstract",
  abstract: "abstract",
  interface: "interface",
  enum: "enum",
  struct: "struct",
  annotation: "annotation",
  exception: "exception",
  metaclass: "metaclass",
  stereotype: "stereotype",
  usecase: "usecase",
  component: "component",
  node: "node",
  artifact: "artifact",
  cloud: "cloud",
  folder: "folder",
  frame: "frame",
  storage: "storage",
  card: "card",
  agent: "agent",
  rectangle: "rectangle",
  file: "file",
  stack: "stack",
  package: "package",
  namespace: "namespace",
  state: "state",
  object: "object",
  map: "map",
};

const DECLARATION_RE = new RegExp(
  `^\\s*(${Object.keys(DECLARATION_KINDS)
    .sort((a, b) => b.length - a.length)
    .map((key) => key.replace(/\s+/g, "\\s+"))
    .join("|")})\\s+(.+)$`,
  "u",
);

/**
 * Unquoted PlantUML identifier. Besides ASCII it accepts Unicode letters and
 * digits so Chinese state/participant names are available to completion.
 */
const IDENT = "[\\p{L}\\p{N}_][\\p{L}\\p{N}_.$-]*";

const CONTAINER_KINDS = new Set<SymbolKind>([
  "class",
  "abstract",
  "interface",
  "enum",
  "struct",
  "annotation",
  "exception",
  "metaclass",
  "stereotype",
  "entity",
  "state",
  "object",
  "map",
]);

const RESERVED_FIRST_WORDS = new Set([
  "hide",
  "show",
  "remove",
  "together",
  "as",
  "note",
  "title",
  "caption",
  "header",
  "footer",
  "legend",
  "skinparam",
  "scale",
]);

function addSymbol(
  map: Map<string, PlantUmlSymbol>,
  symbol: PlantUmlSymbol,
): void {
  const key =
    symbol.kind === "member"
      ? `member:${symbol.container ?? ""}:${symbol.name}`
      : `${symbol.kind === "define" ? "define:" : ""}${symbol.name}`;
  const existing = map.get(key);
  if (!existing) {
    map.set(key, symbol);
    return;
  }
  if (!existing.label && symbol.label) existing.label = symbol.label;
}

function hasSymbolNamed(
  map: Map<string, PlantUmlSymbol>,
  name: string,
): boolean {
  for (const symbol of map.values()) {
    if (symbol.kind !== "member" && symbol.name === name) return true;
  }
  return false;
}

function parseDeclaration(
  rest: string,
): { name: string; label?: string } | null {
  const text = rest.trim();
  if (!text) return null;

  if (text.startsWith('"')) {
    const quoted = new RegExp(`^"([^"]+)"(?:\\s+as\\s+(${IDENT}))?`, "u").exec(text);
    if (!quoted) return null;
    if (quoted[2]) return { name: quoted[2], label: quoted[1] };
    return { name: quoted[1], label: quoted[1] };
  }

  const match = new RegExp(
    `^(${IDENT})(?:\\s+as\\s+(?:"([^"]*)"|(${IDENT})))?`,
    "u",
  ).exec(text);
  if (!match) return null;
  const name = match[1];
  const alias = match[2] ?? match[3];
  if (alias) return { name, label: alias };
  return { name };
}

const MESSAGE_ARROW = "<--|->|-->|<-|->>|<<--|-->>|<<-|->x|<-x|x->|x-->|o->|o-->|->o|->x";
const RELATION_ARROW =
  "--\\|>|<\\|--|\\*--|--\\*|o--|--o|\\.\\.>|<\\.\\.|\\.\\.\\|>|<\\|\\.\\.|-->|<--|\\.\\.|->|<-|-{1,2}(?:left|right|up|down)-{1,2}>|<-(?:left|right|up|down)-";
/** A transition that names the start (`[*]`) or end (`[*]`) pseudo-state. */
const STATE_TERMINAL_ARROW = "-->|->|-{1,2}(?:left|right|up|down)-{1,2}>";

const MESSAGE_RE = new RegExp(
  `^\\s*(${IDENT})\\s*(?:${MESSAGE_ARROW})\\s*(${IDENT})\\s*(?::|$)`,
  "u",
);
const RELATION_RE = new RegExp(
  `(${IDENT})\\s*(?:${RELATION_ARROW})\\s*(${IDENT})`,
  "gu",
);
const STATE_TERMINAL_RE = new RegExp(
  `\\[\\*\\]\\s*(?:${STATE_TERMINAL_ARROW})\\s*(${IDENT})|(${IDENT})\\s*(?:${STATE_TERMINAL_ARROW})\\s*\\[\\*\\]`,
  "gu",
);
const STATE_DESCRIPTION_RE = new RegExp(`^\\s*(${IDENT})\\s*:\\s*\\S`, "u");

const RELATION_KIND_BY_DIAGRAM: Record<string, SymbolKind> = {
  class: "class",
  state: "state",
  object: "object",
  component: "component",
  deployment: "component",
  usecase: "usecase",
};

/**
 * Lightweight PlantUML symbol extraction (zero dependencies, pure function).
 * Covers declarations across diagram kinds plus sequence message endpoints,
 * class members and `!define`/`!procedure`/`!function` macros.
 */
function extractSymbolsUncached(code: string): PlantUmlSymbol[] {
  if (!code.trim()) return [];

  const diagramKind = classifyPlantUml(code);
  const lines = stripPlantUmlComments(code).split("\n");
  const symbols = new Map<string, PlantUmlSymbol>();

  let container: string | null = null;
  let containerDepth = 0;

  lines.forEach((raw, index) => {
    const lineNo = index + 1;
    if (!raw.trim()) return;

    // Preprocessor macros: `!define`, `!procedure`, `!function` and the
    // `!unquoted` variants. Identifiers may contain Unicode letters.
    const define = /^\s*!define\s+([\p{L}_$][\p{L}\p{N}_$]*)/u.exec(raw);
    if (define) {
      addSymbol(symbols, { name: define[1], kind: "define", line: lineNo });
      return;
    }
    const macro =
      /^\s*!(?:unquoted\s+)?(?:procedure|function|method)\s+([\p{L}_$][\p{L}\p{N}_$]*)/u.exec(
        raw,
      );
    if (macro) {
      addSymbol(symbols, { name: macro[1], kind: "define", line: lineNo });
      return;
    }

    // Braces in a state diagram nest states; they are not member lists.
    // Let state declarations and transitions inside a composite state go
    // through the normal state/symbol extraction below.
    if (container && diagramKind !== "state") {
      const opens = (raw.match(/\{/g) ?? []).length;
      const closes = (raw.match(/\}/g) ?? []).length;
      if (opens === 0 && closes > 0) {
        containerDepth -= closes;
        if (containerDepth <= 0) {
          container = null;
          containerDepth = 0;
          return;
        }
      }
      const trimmed = raw.trim();
      if (
        trimmed &&
        trimmed !== "}" &&
        !/^(?:--|\.\.|==|\|\|)/.test(trimmed) &&
        !/^(?:hide|show|class|state|note|skinparam)\b/i.test(trimmed)
      ) {
        // Unicode member names, including methods with parameters: stop at
        // `(` so `getName()` registers as `getName`.
        const member = /^([+\-#~]?\s*[\p{L}_][\p{L}\p{N}_.$]*)/u.exec(trimmed);
        if (member) {
          addSymbol(symbols, {
            name: member[1].replace(/^[+\-#~]\s*/, ""),
            kind: "member",
            line: lineNo,
            container,
          });
        }
      }
      containerDepth += opens;
      if (containerDepth <= 0) container = null;
      return;
    }

    const declaration = DECLARATION_RE.exec(raw);
    if (declaration) {
      const keyword = declaration[1].replace(/\s+/g, " ").toLowerCase();
      const rest = declaration[2];
      if (!RESERVED_FIRST_WORDS.has(rest.trim().split(/\s+/)[0]?.toLowerCase() ?? "")) {
        const parsed = parseDeclaration(rest);
        if (parsed) {
          const kind = DECLARATION_KINDS[keyword] ?? "class";
          addSymbol(symbols, {
            name: parsed.name,
            kind,
            line: lineNo,
            ...(parsed.label ? { label: parsed.label } : {}),
          });
          if (diagramKind !== "state" && CONTAINER_KINDS.has(kind) && /\{\s*$/.test(rest)) {
            container = parsed.name;
            containerDepth = 1;
          }
          return;
        }
      }
    }

    if (diagramKind === "sequence") {
      const message = MESSAGE_RE.exec(raw);
      if (message) {
        for (const name of [message[1], message[2]]) {
          if (!hasSymbolNamed(symbols, name)) {
            addSymbol(symbols, { name, kind: "participant", line: lineNo });
          }
        }
      }
      const single = new RegExp(
        `^\\s*(?:create|destroy|activate|deactivate)\\s+(?:#\\w+\\s+)?(${IDENT})`,
        "u",
      ).exec(raw);
      if (single && !hasSymbolNamed(symbols, single[1])) {
        addSymbol(symbols, { name: single[1], kind: "participant", line: lineNo });
      }
    } else if (diagramKind === "activity") {
      const lane = /^\s*\|(?:#[0-9a-fA-F]+\|)?([^|]+)\|/.exec(raw);
      if (lane) {
        addSymbol(symbols, { name: lane[1].trim(), kind: "lane", line: lineNo });
      }
    } else if (RELATION_KIND_BY_DIAGRAM[diagramKind]) {
      const relationKind = RELATION_KIND_BY_DIAGRAM[diagramKind];
      if (diagramKind === "state") {
        for (const edge of raw.matchAll(STATE_TERMINAL_RE)) {
          const name = edge[1] ?? edge[2];
          if (name && !hasSymbolNamed(symbols, name)) {
            addSymbol(symbols, { name, kind: "state", line: lineNo });
          }
        }
        const firstWord = raw.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
        if (!RESERVED_FIRST_WORDS.has(firstWord)) {
          const description = STATE_DESCRIPTION_RE.exec(raw);
          if (description && !hasSymbolNamed(symbols, description[1])) {
            addSymbol(symbols, { name: description[1], kind: "state", line: lineNo });
          }
        }
      }
      for (const relation of raw.matchAll(RELATION_RE)) {
        for (const name of [relation[1], relation[2]]) {
          if (!name || /^\d+$/.test(name)) continue;
          if (!hasSymbolNamed(symbols, name)) {
            addSymbol(symbols, { name, kind: relationKind, line: lineNo });
          }
        }
      }
    }
  });

  return Array.from(symbols.values());
}

// Completion and hover re-extract the same fence/document text repeatedly
// (e.g. several triggers on one doc version, or unrelated edits elsewhere in
// the note). Results are pure, so a small LRU keyed by the source text is safe.
const SYMBOL_CACHE_LIMIT = 32;
const symbolCache = new Map<string, PlantUmlSymbol[]>();

/** Cached wrapper of the pure symbol extractor. */
export function extractSymbols(code: string): PlantUmlSymbol[] {
  const cached = symbolCache.get(code);
  if (cached) return cached;
  const result = extractSymbolsUncached(code);
  if (symbolCache.size >= SYMBOL_CACHE_LIMIT) {
    const oldest = symbolCache.keys().next().value;
    if (oldest !== undefined) symbolCache.delete(oldest);
  }
  symbolCache.set(code, result);
  return result;
}
