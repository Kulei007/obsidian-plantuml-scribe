import {
  isColorSkinparam,
  isStyleKeyword,
  isStyleProperty,
  isStyleSelector,
  pragmaValuesFor,
  skinparamValuesFor,
  styleValuesFor,
} from "../analysis/plantuml-catalog";
import type { PlantUmlBlockContext } from "../analysis/plantuml-context";

/**
 * Shared, editor-independent completion context for both engines:
 * the CodeMirror 6 completion source used by `.puml` views and the Obsidian
 * `EditorSuggest` used inside Markdown fences.
 */
export type CompletionCategory =
  | "theme"
  | "themePath"
  | "include"
  | "pragmaName"
  | "pragmaValue"
  | "styleBlockOpener"
  | "styleClass"
  | "styleKeyword"
  | "styleValue"
  | "stereotypeTag"
  | "hideTarget"
  | "hideTail"
  | "activityArrow"
  | "skinparamKey"
  | "skinparamValue"
  | "skinparamBlockKey"
  | "skinparamBlockValue"
  | "member"
  | "symbolTarget"
  | "divider";

export interface CompletionQuery {
  category: CompletionCategory;
  /** Partially typed word at the cursor (may be empty after a space). */
  prefix: string;
  /** Enclosing key: pragma name / skinparam key / style property. */
  key?: string;
  /** Container name for member completion (`A.` / `A::`). */
  container?: string;
  /** Enumerated values for value categories (empty when free-form). */
  values?: string[];
  /** Value context expects a color (color picker candidate). */
  color?: boolean;
}

/** First-argument targets for `hide` / `show` visibility commands. */
export const HIDE_TARGETS = [
  "stereotype",
  "members",
  "fields",
  "methods",
  "circle",
  "@unlinked",
  "footbox",
  "empty members",
  "empty fields",
  "empty methods",
  "empty description",
];

/** Second-argument options after `hide <<tag>> ` / `show <<tag>> `. */
export const HIDE_TAG_TAILS = ["stereotype", "circle", "members", "fields", "methods"];

const STEREOTYPE_TAIL_RE = /<<\s*(?:[\p{L}_][\p{L}\p{N}_-]*)?$/u;

const ARROW_TOKENS = [
  "-->>",
  "<<--",
  "-->left-->",
  "<--left--",
  "-->right-->",
  "<--right--",
  "-left->",
  "->right-",
  "-up->",
  "->down-",
  "<-left-",
  "<-right-",
  "<-up-",
  "<-down-",
  "-down->",
  "<-down-",
  "--|>",
  "<|--",
  "<|..",
  "..|>",
  "..>",
  "<..",
  "->>",
  "->x",
  "x->",
  "->o",
  "o->",
  "-->",
  "<--",
  "->",
  "<-",
  "*--",
  "--*",
  "o--",
  "--o",
  "..",
  "--",
]
  .slice()
  .sort((a, b) => b.length - a.length)
  .map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

const ARROW_END_RE = new RegExp(`(?:^|\\s)(?:${ARROW_TOKENS.join("|")})\\s*$`);
const ARROW_WORD_RE = new RegExp(
  `(?:^|\\s)(?:${ARROW_TOKENS.join("|")})\\s+([\\p{L}\\p{N}_][\\p{L}\\p{N}_.$-]*)$`,
  "u",
);
const NOTE_TARGET_RE =
  /^\s*(?:note|ref)\s+(?:left of|right of|over|top of|bottom of)\s+(?:[^:]*,\s*)?([\p{L}\p{N}_][\p{L}\p{N}_.$-]*)$/u;
const MEMBER_RE =
  /^\s*([\p{L}\p{N}_][\p{L}\p{N}_$-]*)(\.|::)\s*([\p{L}\p{N}_]*)$/u;

/**
 * Resolves the text before the cursor on the current line into a completion
 * category. `blockCtx` is `getPlantUmlBlockContext(priorLines, priorLines.length)`
 * so `inStyleBlock`, `skinparamBlock` and block-comment state describe the
 * cursor line. Returns null when the line is not a contextual position; engines
 * then fall back to general keyword/symbol completion.
 *
 * Comments are not handled here: callers must first return no suggestions when
 * `blockCtx.inBlockComment || isInBlockCommentBefore(before, blockCtx.inBlockComment)`.
 */
export function resolveCompletionQuery(
  before: string,
  blockCtx: PlantUmlBlockContext,
): CompletionQuery | null {
  if (blockCtx.inStyleBlock) {
    // Custom style class selector reference, e.g. `.warn` inside `note { … }`.
    const styleClass = /^\s*(\.[\p{L}\p{N}_-]*)$/u.exec(before);
    if (styleClass) {
      return { category: "styleClass", prefix: styleClass[1] };
    }
    const withValue = /^\s*([A-Za-z_][\w-]*)\s+([\w-]*)$/.exec(before);
    if (withValue) {
      const key = withValue[1];
      const values = styleValuesFor(key);
      const color = values.length === 0 && /color|background/i.test(key);
      if (values.length > 0 || color || isStyleProperty(key)) {
        return {
          category: "styleValue",
          key,
          prefix: withValue[2],
          values,
          color,
        };
      }
    }
    const single = /^\s*([A-Za-z_][\w-]*)\s*$/.exec(before);
    if (single && isStyleSelector(single[1])) {
      return { category: "styleBlockOpener", key: single[1], prefix: "" };
    }
    const prefix = /([\p{L}\p{N}_-]*)$/u.exec(before)?.[1] ?? "";
    return { category: "styleKeyword", prefix };
  }

  if (blockCtx.skinparamBlock !== null) {
    if (/^\s*\}\s*$/.test(before)) return null;
    const withValue = /^\s*([A-Za-z_][\w-]*)\s+([\w-]*)$/.exec(before);
    if (withValue) {
      const key = withValue[1];
      const values = skinparamValuesFor(key);
      const color = values.length === 0 && isColorSkinparam(key);
      return {
        category: "skinparamBlockValue",
        key,
        prefix: withValue[2],
        values,
        color,
      };
    }
    const keyPrefix = /^\s*([A-Za-z_][\w-]*)?$/.exec(before);
    if (keyPrefix) {
      return { category: "skinparamBlockKey", prefix: keyPrefix[1] ?? "" };
    }
    return null;
  }

  let match: RegExpExecArray | null;

  // `hide` / `show` visibility command arguments and `hide <<tag>> ` tails.
  if ((match = /^\s*(?:hide|show)\s+(<<\s*(?:[\p{L}_][\p{L}\p{N}_-]*)?)$/u.exec(before)) !== null) {
    return { category: "stereotypeTag", prefix: match[1] };
  }
  if ((match = /^\s*(?:hide|show)\s+<<[^<>]+>>\s+([\p{L}@\w-]*)$/u.exec(before)) !== null) {
    return { category: "hideTail", prefix: match[1] };
  }
  if ((match = /^\s*(?:hide|show)\s+([\p{L}@]?[\p{L}\p{N}@ _-]*)$/u.exec(before)) !== null) {
    return { category: "hideTarget", prefix: match[1] };
  }

  // `!theme <name> from <dir>` — local theme directory completion.
  if ((match = /^\s*!theme\s+\S+\s+from\s+(\S*)$/.exec(before)) !== null) {
    return { category: "themePath", prefix: match[1] };
  }
  if ((match = /^\s*!theme\s+([\w-]*)$/.exec(before)) !== null) {
    return { category: "theme", prefix: match[1] };
  }

  if ((match = /^\s*!pragma\s+([\w-]+)\s+([\w-]*)$/.exec(before)) !== null) {
    const values = pragmaValuesFor(match[1]);
    if (values.length > 0) {
      return { category: "pragmaValue", key: match[1], prefix: match[2], values };
    }
    return null;
  }
  if ((match = /^\s*!pragma\s+([\w-]*)$/.exec(before)) !== null) {
    return { category: "pragmaName", prefix: match[1] };
  }

  if (
    (match = /^\s*!include(?:_once|_many)?\s+(\S*)$/.exec(before)) !== null
  ) {
    return { category: "include", prefix: match[1] };
  }

  if ((match = /^\s*skinparam\s+([A-Za-z_][\w-]*)\s+([\w-]*)$/.exec(before)) !== null) {
    const key = match[1];
    const values = skinparamValuesFor(key);
    const color = values.length === 0 && isColorSkinparam(key);
    return { category: "skinparamValue", key, prefix: match[2], values, color };
  }
  if ((match = /^\s*skinparam\s+([\w-]*)$/.exec(before)) !== null) {
    return { category: "skinparamKey", prefix: match[1] };
  }

  // Activity diagram styled arrow, e.g. `-[dashed` / `-[#green,` /
  // `-[#green,dashed]`. The prefix keeps the leading `-[` so adapters replace
  // the whole in-progress arrow.
  const activityArrow =
    /(?:^|\s)(-\[[^\]\n]*)$/.exec(before) ??
    /(?:^|\s)(-\[[^\]\n]*\]-?)$/.exec(before);
  if (activityArrow) {
    return { category: "activityArrow", prefix: activityArrow[1] };
  }

  // A custom style tag being typed on drawing code: `note "Hi" as N <<war`.
  // The prefix keeps the leading `<<` so adapters replace it entirely.
  if ((match = STEREOTYPE_TAIL_RE.exec(before)) !== null) {
    return { category: "stereotypeTag", prefix: match[0] };
  }

  if ((match = MEMBER_RE.exec(before)) !== null) {
    return { category: "member", container: match[1], prefix: match[3] };
  }

  if ((match = NOTE_TARGET_RE.exec(before)) !== null) {
    return { category: "symbolTarget", prefix: match[1] };
  }
  if (ARROW_END_RE.test(before)) {
    return { category: "symbolTarget", prefix: "" };
  }
  if ((match = ARROW_WORD_RE.exec(before)) !== null) {
    return { category: "symbolTarget", prefix: match[1] };
  }

  if (/^\s*=+\s*$/.test(before)) {
    return { category: "divider", prefix: before.trim() };
  }

  return null;
}

/** Lookup for style keywords (kept here so callers share the same predicate). */
export function isKnownStyleKeyword(name: string): boolean {
  return isStyleKeyword(name);
}

/** Lookup for style properties (exported for adapter symmetry). */
export function isKnownStyleProperty(name: string): boolean {
  return isStyleProperty(name);
}

/* ------------------------------------------------------------------------- */
/* Local vault path candidates (include / theme from)                        */
/* ------------------------------------------------------------------------- */

/** Relative vault path (`./...` or `../...`) from a source file to a target. */
export function relativeVaultPath(
  sourceFilePath: string,
  targetPath: string,
): string {
  const dir = sourceFilePath ? sourceFilePath.split("/").slice(0, -1) : [];
  const target = targetPath.split("/");
  let common = 0;
  while (
    common < dir.length &&
    common < target.length - 1 &&
    dir[common] === target[common]
  ) {
    common++;
  }
  const up = dir.length - common;
  const rest = target.slice(common).join("/");
  return up > 0 ? "../".repeat(up) + rest : "./" + rest;
}

export interface LocalPathCandidate {
  label: string;
  path: string;
}

const INCLUDEABLE_EXT_RE = /\.(puml|iuml|plantuml)$/i;

/** Local `.puml`/`.iuml` files matching a partially typed `!include` target. */
export function localIncludeCandidates(
  vaultFiles: string[],
  sourceFilePath: string,
  prefix: string,
): LocalPathCandidate[] {
  const want = prefix.toLowerCase();
  const out: LocalPathCandidate[] = [];
  const seen = new Set<string>();
  for (const path of vaultFiles) {
    if (!INCLUDEABLE_EXT_RE.test(path)) continue;
    const rel = relativeVaultPath(sourceFilePath, path);
    const root = "/" + path;
    const forms = [rel, rel.replace(/^\.\//, ""), root];
    const matched = forms.some((form) => form.toLowerCase().startsWith(want));
    if (!matched) continue;
    const label = want.startsWith("/") ? root : rel;
    if (seen.has(label)) continue;
    seen.add(label);
    out.push({ label, path });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

/** Vault directories matching a partially typed `!theme ... from <dir>` path. */
export function localThemeDirCandidates(
  vaultFiles: string[],
  sourceFilePath: string,
  prefix: string,
): LocalPathCandidate[] {
  const want = prefix.toLowerCase();
  const dirs = new Set<string>();
  for (const path of vaultFiles) {
    const parts = path.split("/");
    parts.pop();
    while (parts.length > 0) {
      dirs.add(parts.join("/"));
      parts.pop();
    }
  }
  const out: LocalPathCandidate[] = [];
  for (const dir of [...dirs].sort()) {
    const rel = relativeVaultPath(sourceFilePath, dir + "/x");
    const stripped = rel.replace(/\/x$/, "");
    const forms = [stripped, stripped.replace(/^\.\//, "")];
    if (!forms.some((form) => form.toLowerCase().startsWith(want))) continue;
    out.push({ label: stripped, path: dir });
  }
  return out;
}

export interface LocalIncludeRef {
  path: string;
  from: string | null;
}

/** Local `!include` targets referenced by a PlantUML document. */
export function extractLocalIncludeRefs(code: string): LocalIncludeRef[] {
  const out: LocalIncludeRef[] = [];
  const seen = new Set<string>();
  for (const raw of code.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("'") || line.startsWith("/'")) continue;
    const match = /^!include(?:_once|_many)?\s+(.+?)\s*$/i.exec(line);
    if (!match) continue;
    const target = match[1].trim().replace(/^"(.*)"$/, "$1");
    if (
      !target ||
      target.startsWith("<") ||
      /^[a-z][a-z0-9+.-]*:\/\//i.test(target) ||
      seen.has(target)
    ) {
      continue;
    }
    seen.add(target);
    out.push({ path: target, from: null });
  }
  return out;
}

/* ------------------------------------------------------------------------- */
/* Candidate ranking shared by the Markdown suggestion list                  */
/* ------------------------------------------------------------------------- */

export interface RankableCandidate {
  label: string;
  /** Secondary text searched as well (e.g. display label of an alias). */
  matchText?: string;
  priority?: number;
  order?: number;
}

export interface RankedCandidate<T extends RankableCandidate> {
  item: T;
  rank: number;
}

/**
 * Case-insensitive prefix-first ranking: prefix matches before substring
 * matches, then priority (higher first), then insertion order. Used to keep
 * the Markdown suggestion list consistent with the documented strategy.
 */
export function rankCandidates<T extends RankableCandidate>(
  candidates: T[],
  query: string,
  limit = 50,
): T[] {
  const q = query.toLowerCase();
  const ranked: Array<RankedCandidate<T>> = [];
  for (const item of candidates) {
    if (item.label.startsWith("__")) continue;
    const haystack = (item.matchText ?? item.label).toLowerCase();
    let rank = -1;
    if (!q) rank = 1;
    else if (item.label.toLowerCase().startsWith(q)) rank = 0;
    else if (haystack.startsWith(q)) rank = 0;
    else if (haystack.includes(q)) rank = 1;
    if (rank < 0 && item.label && !q) rank = 1;
    if (rank < 0 && !q) continue;
    if (rank < 0) {
      // Labels holding several words (e.g. "over A") also support word-prefix.
      const words = item.label.toLowerCase().split(/[\s,]+/);
      if (words.some((word) => word.startsWith(q))) rank = 2;
    }
    if (rank < 0) continue;
    ranked.push({ item, rank });
  }
  ranked.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const pa = a.item.priority ?? 0;
    const pb = b.item.priority ?? 0;
    if (pa !== pb) return pb - pa;
    const oa = a.item.order ?? 0;
    const ob = b.item.order ?? 0;
    return oa - ob;
  });
  return ranked.slice(0, limit).map((entry) => entry.item);
}
