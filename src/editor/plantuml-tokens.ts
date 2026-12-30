import { Extension, Range } from "@codemirror/state";
import {
  Decoration,
  DecorationSet,
  EditorView,
  ViewPlugin,
  ViewUpdate,
} from "@codemirror/view";
import {
  ARROWS,
  DIRECTIVES,
  KEYWORDS,
  SKINPARAM_BLOCK_KEYS,
  SKINPARAM_KEYS,
  SKINPARAM_VALUES,
  STYLE_KEYWORDS,
  STYLE_VALUES,
  isKnownSkinparamKey,
  isStyleKeyword,
} from "../analysis/plantuml-catalog";

export type TokenType =
  | "comment"
  | "string"
  | "header"
  | "directive"
  | "keyword"
  | "participant"
  | "arrow"
  | "divider"
  | "stereotype"
  | "color"
  | "number"
  | "creole"
  | "value";

export interface PlantUmlToken {
  from: number;
  to: number;
  type: TokenType;
}

export const TOKEN_CSS_CLASS: Record<TokenType, string> = {
  comment: "ps-comment",
  string: "ps-string",
  header: "ps-keyword",
  directive: "ps-directive",
  keyword: "ps-keyword",
  participant: "ps-participant",
  arrow: "ps-arrow",
  divider: "ps-divider",
  stereotype: "ps-stereotype",
  color: "ps-color",
  number: "ps-number",
  creole: "ps-nontext",
  value: "ps-value",
};

function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const ARROW_PATTERN = [...ARROWS]
  .sort((a, b) => b.length - a.length)
  .map(escapeRe)
  .join("|");

const KEYWORD_PATTERN = [
  ...new Set([
    ...KEYWORDS,
    ...SKINPARAM_KEYS,
    ...SKINPARAM_BLOCK_KEYS,
    ...DIRECTIVES.map((d) => d.slice(1)),
  ]),
]
  .filter((word) => !word.startsWith("!"))
  .sort((a, b) => b.length - a.length)
  .map((word) => escapeRe(word).replace(/\s+/g, "\\s+"))
  .join("|");

const STYLE_KEYWORD_PATTERN = [
  ...new Set([...STYLE_KEYWORDS, ...SKINPARAM_BLOCK_KEYS]),
]
  .sort((a, b) => b.length - a.length)
  .map((word) => escapeRe(word).replace(/\s+/g, "\\s+"))
  .join("|");

const STYLE_VALUE_PATTERN = [
  ...new Set([
    ...Object.values(STYLE_VALUES).flat(),
    ...Object.values(SKINPARAM_VALUES).flat(),
  ]),
]
  .filter((value) => /^[A-Za-z][\w-]*$/.test(value))
  .sort((a, b) => b.length - a.length)
  .map(escapeRe)
  .join("|");

function buildMasterRe(styleMode: boolean): RegExp {
  const parts = [
    `(?<string>"(?:[^"\\\\]|\\\\.)*")`,
    `(?<stereotype><<[^<>\\n]+>>)`,
    `(?<creole><\\/?(?:b|i|u|s|w|sub|sup|code|color|back|size|font|img|latex)(?::[^<>\\n]*)?\\s*\\/?>)`,
    `(?<creoleEsc>\\\\[nrt\\\\])`,
    `(?<color>#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F]))`,
    `(?<directive>!\\$?[A-Za-z_]\\w*|%[A-Za-z_]\\w*(?=\\())`,
    `(?<header>@(?:start|end)[A-Za-z]+)`,
    `(?<divider>==[^=\\n]*==)`,
    `(?<arrow>${ARROW_PATTERN})`,
  ];
  if (styleMode) {
    parts.push(
      `(?<styleTag><\\/?style\\b[^>]*>)`,
      // User-defined style classes (`.aaa { ... }`) inside <style> blocks.
      `(?<styleClass>\\.[\\p{L}_][\\p{L}\\p{N}_-]*)`,
      `(?<styleKeyword>(?<![\\w-])(?:${STYLE_KEYWORD_PATTERN})(?![\\w-]))`,
      `(?<styleValue>(?<![\\w-])(?:${STYLE_VALUE_PATTERN})(?![\\w-]))`,
    );
  }
  parts.push(
    `(?<keyword>(?<![\\w-])(?:${KEYWORD_PATTERN})(?![\\w-]))`,
    `(?<number>\\b\\d+(?:\\.\\d+)?\\b)`,
  );
  return new RegExp(parts.join("|"), "giu");
}

const MASTER_RE = buildMasterRe(false);
const STYLE_MASTER_RE = buildMasterRe(true);

export interface CommentScan {
  inBlock: boolean;
  comments: Array<[number, number]>;
  codeRanges: Array<[number, number]>;
}

/**
 * Splits one line into comment ranges (`'` line comments, `/' ... '/` block
 * comments) and the remaining code ranges, ignoring comment markers inside
 * double-quoted strings.
 */
export function scanLineComments(line: string, inBlock: boolean): CommentScan {
  const comments: Array<[number, number]> = [];
  const codeRanges: Array<[number, number]> = [];
  let i = 0;
  let start = 0;

  if (inBlock) {
    const close = line.indexOf("'/");
    if (close < 0) {
      return { inBlock: true, comments: [[0, line.length]], codeRanges };
    }
    comments.push([0, close + 2]);
    i = close + 2;
    start = i;
    inBlock = false;
  }

  while (i < line.length) {
    const ch = line[i];
    if (ch === '"' && line[i - 1] !== "\\") {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '"' && line[j - 1] !== "\\") {
          j++;
          break;
        }
        j++;
      }
      i = j;
      continue;
    }
    if (ch === "/" && line[i + 1] === "'") {
      if (i > start) codeRanges.push([start, i]);
      const close = line.indexOf("'/", i + 2);
      if (close < 0) {
        comments.push([i, line.length]);
        inBlock = true;
        start = line.length;
        break;
      }
      comments.push([i, close + 2]);
      i = close + 2;
      start = i;
      continue;
    }
    if (ch === "'" && (i === 0 || /\s/.test(line[i - 1]))) {
      if (i > start) codeRanges.push([start, i]);
      comments.push([i, line.length]);
      start = line.length;
      break;
    }
    i++;
  }
  if (start < line.length) codeRanges.push([start, line.length]);
  return { inBlock, comments, codeRanges };
}

function tokenTypeOf(groups: Record<string, string | undefined>): TokenType | null {
  if (groups.string !== undefined) return "string";
  if (groups.stereotype !== undefined) return "stereotype";
  if (groups.creole !== undefined || groups.creoleEsc !== undefined) return "creole";
  if (groups.color !== undefined) return "color";
  if (groups.directive !== undefined) return "directive";
  if (groups.header !== undefined) return "header";
  if (groups.divider !== undefined) return "divider";
  if (groups.arrow !== undefined) return "arrow";
  if (groups.styleTag !== undefined) return "keyword";
  if (groups.styleClass !== undefined) return "keyword";
  if (groups.styleKeyword !== undefined) return "keyword";
  if (groups.styleValue !== undefined) return "value";
  if (groups.keyword !== undefined) return "keyword";
  if (groups.number !== undefined) return "number";
  return null;
}

/**
 * Cross-line state used to highlight sequence-diagram participants.
 * `participants` names are only remembered for diagnostics/tests; the
 * highlighting itself is position based so implicit (undeclared) participants
 * used as message endpoints are highlighted too.
 */
export interface PlantUmlTokenizeContext {
  /** Lower-cased participant names/aliases declared in the current diagram. */
  participants: Set<string>;
  /** Inside a multi-line `note … end note` / `ref … end ref` body. */
  inNote: boolean;
  /** The current diagram showed constructs of a non-sequence diagram kind. */
  nonSequence: boolean;
  /**
   * Open multi-line note/ref block collecting its lines. PlantUML removes
   * the common leading indentation of a note block before looking for
   * alignment tags (`<l>`, `<c>`, `<r>`, `<left>`, `<center>`, `<right>`),
   * so the tags can only be recognised once the whole block is known.
   */
  alignmentNote: AlignmentNoteBlock | null;
}

export function createTokenizeContext(): PlantUmlTokenizeContext {
  return {
    participants: new Set<string>(),
    inNote: false,
    nonSequence: false,
    alignmentNote: null,
  };
}

/** Highlights skinparam / style values as `value` tokens. */
function appendValueTokens(masked: string, tokens: PlantUmlToken[]): void {
  if (!masked.trim()) return;
  let valueStart = -1;
  const command = /^\s*skinparam\s+([A-Za-z][\w-]*)\s+(\S.*)$/i.exec(masked);
  if (command) {
    valueStart = command[0].length - command[2].length;
  } else {
    const assignment = /^\s*([A-Za-z][\w-]*)\s+(\S.*)$/.exec(masked);
    if (assignment) {
      const key = assignment[1];
      if (isKnownSkinparamKey(key) || isStyleKeyword(key)) {
        valueStart = assignment[0].length - assignment[2].length;
      }
    }
  }
  if (valueStart < 0) return;

  const wordRe = /[A-Za-z][\w-]*/g;
  const valueText = masked.slice(valueStart);
  let match: RegExpExecArray | null;
  while ((match = wordRe.exec(valueText)) !== null) {
    const from = valueStart + match.index;
    const to = from + match[0].length;
    if (tokens.some((token) => token.from < to && token.to > from)) continue;
    tokens.push({ from, to, type: "value" });
  }
}

const PARTICIPANT_DECL = "participant|actor|boundary|control|entity|database|collections|collection|queue";
const PARTICIPANT_DECL_RE = new RegExp(
  `^(${PARTICIPANT_DECL})(?=\\s|$)(.*)$`,
  "i",
);
const CREATE_PARTICIPANT_RE = new RegExp(
  `^create\\s+(${PARTICIPANT_DECL})(?=\\s|$)(.*)$`,
  "i",
);

/**
 * Sequence message arrow. Covers solid/dashed arrows, open arrow heads, the
 * o/x terminators, color/direction modifiers (`-[#red]->`, `-up->`) and the
 * `->(10)` delay form. The arrow must still contain one of `< > x o (` to be
 * accepted, so a lone dash inside a name/relation is not treated as a message.
 */
const MESSAGE_ARROW =
  `(?:<{1,2}|o|x)?-{1,2}(?:\\[[^\\]\\n]*\\])?` +
  `(?:up|down|left|right|u|d|l|r)?-{0,2}` +
  `(?:>>|>[xo]?|x|o)?(?:\\([^)\\n]*\\))?(?:<{1,2})?`;
const MESSAGE_ENDPOINT = `(?:"(?:[^"\\\\]|\\\\.)*"|[^\\s"<>:,;()[\\]{}#+]+?)`;
const MESSAGE_RE = new RegExp(
  `^(${MESSAGE_ENDPOINT})\\s*(${MESSAGE_ARROW})\\s*` +
    `(${MESSAGE_ENDPOINT.replace(
      "+?)$",
      "+)$",
    )})(?:\\s*(?:\\+\\+|--|!)\\s*(?:#[\\w-]+)?)?\\s*(?::.*)?$`,
);

function addParticipantToken(
  tokens: PlantUmlToken[],
  from: number,
  to: number,
): void {
  if (to <= from) return;
  for (const token of tokens) {
    if (token.from < to && token.to > from) {
      // Strings (quoted names), keywords and plain numbers inside a
      // participant position are replaced; everything else (comments,
      // creole, arrows, colors, …) wins and cancels the participant token.
      const replaceable =
        token.type === "string" ||
        token.type === "keyword" ||
        token.type === "number";
      if (!replaceable || token.from < from || token.to > to) return;
    }
  }
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i];
    if (token.from >= from && token.to <= to) tokens.splice(i, 1);
  }
  tokens.push({ from, to, type: "participant" });
}

function findQuoteEnd(text: string, start: number): number {
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === "\\") {
      i += 2;
      continue;
    }
    if (text[i] === '"') return i + 1;
    i++;
  }
  return -1;
}

function unescapeQuoted(text: string): string {
  return text.replace(/\\(.)/g, "$1");
}

function registerParticipant(
  context: PlantUmlTokenizeContext,
  name: string,
): void {
  const key = name.trim().toLowerCase();
  if (key) context.participants.add(key);
}

/** Removes trailing `<<stereotype>>`, `#color` and `$tag` decorations. */
function stripDeclarationSuffix(name: string): string {
  return name
    .replace(/(?:\s+(?:<<[^<>]*>>|#\S+|\$[\w-]+))+\s*$/, "")
    .trim();
}

/**
 * Parses the part after a participant declaration keyword:
 * `"Long Name" as CCU`, `CCU as "Long Name"`, `CCU`, `CCU <<person>>`.
 */
function parseParticipantDeclaration(
  tail: string,
  base: number,
  tokens: PlantUmlToken[],
  context: PlantUmlTokenizeContext,
): void {
  let i = 0;
  while (i < tail.length && /\s/.test(tail[i])) i++;
  if (i >= tail.length) return;

  let nameFrom = i;
  let nameTo = -1;
  let name = "";
  if (tail[i] === '"') {
    const end = findQuoteEnd(tail, i);
    if (end < 0) return;
    nameTo = end;
    name = unescapeQuoted(tail.slice(i + 1, end - 1));
    i = end;
  } else {
    const asMatch = /\s+as\s+/i.exec(tail.slice(i));
    const end = asMatch ? i + asMatch.index : tail.length;
    name = stripDeclarationSuffix(tail.slice(i, end));
    if (!name) return;
    nameFrom = i;
    nameTo = i + name.length;
    i = end;
  }

  addParticipantToken(tokens, base + nameFrom, base + nameTo);
  registerParticipant(context, name);

  let j = i;
  while (j < tail.length && /\s/.test(tail[j])) j++;
  if (!/^as(?=\s|$)/i.test(tail.slice(j))) return;
  j += 2;
  while (j < tail.length && /\s/.test(tail[j])) j++;
  if (j >= tail.length) return;

  let aliasFrom = j;
  let aliasTo: number;
  let alias: string;
  if (tail[j] === '"') {
    const end = findQuoteEnd(tail, j);
    if (end < 0) return;
    aliasTo = end;
    alias = unescapeQuoted(tail.slice(j + 1, end - 1));
  } else {
    const match = /^[^\s<>#]+/.exec(tail.slice(j));
    if (!match) return;
    alias = match[0];
    aliasTo = j + alias.length;
  }
  addParticipantToken(tokens, base + aliasFrom, base + aliasTo);
  registerParticipant(context, alias);
}

/** Parses a comma separated participant list (e.g. after `note over`). */
function parseParticipantList(
  text: string,
  base: number,
  tokens: PlantUmlToken[],
  context: PlantUmlTokenizeContext,
): void {
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "," || /\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "#") {
      const color = /^#[^\s,]+/.exec(text.slice(i));
      i += color ? color[0].length : 1;
      continue;
    }
    if (ch === '"') {
      const end = findQuoteEnd(text, i);
      if (end < 0) break;
      const name = unescapeQuoted(text.slice(i + 1, end - 1));
      addParticipantToken(tokens, base + i, base + end);
      registerParticipant(context, name);
      i = end;
      continue;
    }
    const match = /^[^\s,#]+/.exec(text.slice(i));
    if (!match) {
      i++;
      continue;
    }
    const name = match[0];
    addParticipantToken(tokens, base + i, base + i + name.length);
    registerParticipant(context, name);
    i += name.length;
  }
}

/**
 * Adds `participant` tokens for sequence-diagram participant positions:
 * declarations, message endpoints, multi-participant notes/refs and the
 * single-participant commands (activate/deactivate/destroy/create).
 * Message bodies, notes' text and multi-line note/ref bodies are never visited.
 */
function appendParticipantTokens(
  masked: string,
  tokens: PlantUmlToken[],
  context: PlantUmlTokenizeContext,
  styleLine: boolean,
): void {
  if (styleLine) return;
  const trimmed = masked.trim();
  if (!trimmed) return;
  const lead = masked.length - masked.trimStart().length;

  if (/^@(?:start|end)[A-Za-z]/i.test(trimmed)) {
    context.participants.clear();
    context.inNote = false;
    context.nonSequence =
      /^@start/i.test(trimmed) && !/^@startuml\b/i.test(trimmed);
    return;
  }

  if (context.inNote) {
    if (/^end\s+(?:note|ref)\b/i.test(trimmed)) context.inNote = false;
    return;
  }

  if (context.nonSequence) return;

  // 1. `A -> B : text` (also handles implicit/undeclared participants).
  const message = MESSAGE_RE.exec(trimmed);
  if (message) {
    const left = message[1];
    const arrow = message[2];
    const right = message[3];
    if (/[<>xo(]/.test(arrow)) {
      // `left`/`arrow`/`right` are trimmed slices; the arrow may be preceded by
      // spaces, so locate it instead of assuming it starts at `left.length`.
      const arrowFrom = trimmed.indexOf(arrow, left.length);
      let rightFrom =
        (arrowFrom >= 0 ? arrowFrom : left.length) + arrow.length;
      while (rightFrom < trimmed.length && /\s/.test(trimmed[rightFrom])) {
        rightFrom++;
      }
      addParticipantToken(tokens, lead, lead + left.length);
      addParticipantToken(
        tokens,
        lead + rightFrom,
        lead + rightFrom + right.length,
      );
      registerParticipant(context, left.replace(/^"|"$/g, ""));
      registerParticipant(context, right.replace(/^"|"$/g, ""));
      return;
    }
  }

  // 2. `note over A, B : …`, `note left/right of A : …`, `ref over A, B : …`.
  let command = /^note\s+(?:(?:left|right|top|bottom)\s+of|over)\s+(.+)$/i.exec(
    trimmed,
  );
  let isRef = false;
  if (!command) {
    command = /^ref\s+over\s+(.+)$/i.exec(trimmed);
    isRef = true;
  }
  if (command) {
    const tail = command[1];
    const colon = findNoteColon(tail);
    const names = colon >= 0 ? tail.slice(0, colon) : tail;
    parseParticipantList(names, lead + trimmed.length - tail.length, tokens, context);
    if (colon < 0) context.inNote = true;
    else if (isRef) context.inNote = false;
    return;
  }

  // 3. Participant declarations (`participant`, `actor`, `boundary`, … and
  //    `create participant B` variants).
  let declaration = PARTICIPANT_DECL_RE.exec(trimmed);
  if (!declaration) declaration = CREATE_PARTICIPANT_RE.exec(trimmed);
  if (declaration) {
    const tail = declaration[declaration.length - 1];
    parseParticipantDeclaration(
      tail,
      lead + trimmed.length - tail.length,
      tokens,
      context,
    );
    return;
  }

  // 4. `activate A`, `deactivate A`, `destroy A`, `create A` (#color optional).
  const single =
    /^(activate|deactivate|destroy|create)\s+([^\s#]+)(?:\s+#[\w-]+)?\s*$/i.exec(
      trimmed,
    );
  if (single) {
    const name = single[2];
    if (name.startsWith('"')) {
      const end = findQuoteEnd(name, 0);
      if (end > 0) {
        const base = lead + trimmed.length - single[2].length;
        addParticipantToken(tokens, base, base + end);
        registerParticipant(context, unescapeQuoted(name.slice(1, end - 1)));
      }
    } else {
      const base = lead + trimmed.indexOf(name, single[1].length);
      addParticipantToken(tokens, base, base + name.length);
      registerParticipant(context, name);
    }
    return;
  }
  if (/^return\b/i.test(trimmed)) return;

  // 5. Remember non-sequence diagram kinds so class/state/activity relations
  //    are not mistaken for sequence messages or declarations.
  if (
    /^(?:class|interface|enum|annotation|exception|metaclass|stereotype|struct|state|usecase|component|node|artifact|cloud|frame|storage|folder|object|map)\b/i.test(
      trimmed,
    ) ||
    /^(?:start|stop|if|while|fork|split|partition)\b/i.test(trimmed) ||
    /<\|--|--\|>|\*--|--\*|\bo--|--o\b|\.\.\|>|<\|\.\./.test(trimmed)
  ) {
    context.nonSequence = true;
  }
}

interface AlignmentNoteLine {
  raw: string;
  masked: string;
  tokens: PlantUmlToken[];
}

interface AlignmentNoteBlock {
  kind: "note" | "ref";
  lines: AlignmentNoteLine[];
}

/**
 * Creole alignment tags are only recognised by PlantUML when they open a
 * note/ref text line (after the block's common indentation is removed),
 * optionally preceded by other opening emphasis/font tags on that line.
 * Closings (`</c>`), upper-case tags, mid-line tags and a second alignment
 * tag on the same line are literal text in PlantUML and are left unhighlighted.
 */
const ALIGNMENT_TAG_RE = /^<(?:l|c|r|left|center|right)>/;
const ALIGNMENT_PREFIX_TAG_RE =
  /^<(?:b|i|u|s|w|color|back|size|font)(?::[^<>\n]*)?>/;

interface AlignmentTagRange {
  from: number;
  to: number;
}

function alignmentTagAt(text: string, start: number): AlignmentTagRange | null {
  let i = start;
  for (;;) {
    const align = ALIGNMENT_TAG_RE.exec(text.slice(i));
    if (align) return { from: i, to: i + align[0].length };
    const prefix = ALIGNMENT_PREFIX_TAG_RE.exec(text.slice(i));
    if (!prefix) return null;
    i += prefix[0].length;
  }
}

function addAlignmentToken(
  tokens: PlantUmlToken[],
  tag: AlignmentTagRange,
): void {
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i];
    if (token.from >= tag.to || token.to <= tag.from) continue;
    // Inline note text is also visited by the generic `value` pass (e.g.
    // `note over A : <c>center` yields a `value:c` token inside the tag).
    // The alignment tag is the more specific token and wins over it.
    if (token.type === "value") {
      tokens.splice(i, 1);
      continue;
    }
    return;
  }
  tokens.push({ from: tag.from, to: tag.to, type: "creole" });
}

function leadingWhitespace(text: string): string {
  const match = /^[ \t]*/.exec(text);
  return match ? match[0] : "";
}

/**
 * Note/ref text on a single line (`note over A : text`, `ref over A : text`).
 * Leading whitespace after the colon is allowed and literal `\n` escapes start
 * a new note line for the engine, so alignment tags may follow them.
 */
function addAlignmentTokensToNoteText(
  text: string,
  start: number,
  end: number,
  tokens: PlantUmlToken[],
): void {
  let segmentStart = start;
  for (;;) {
    let segmentEnd = segmentStart;
    while (segmentEnd < end) {
      if (
        text[segmentEnd] === "\\" &&
        segmentEnd + 1 < end &&
        text[segmentEnd + 1] === "n"
      ) {
        break;
      }
      segmentEnd++;
    }
    let i = segmentStart;
    while (i < segmentEnd && (text[i] === " " || text[i] === "\t")) i++;
    const segment = text.slice(0, segmentEnd);
    const tag = alignmentTagAt(segment, i);
    if (tag) addAlignmentToken(tokens, tag);
    if (segmentEnd >= end) break;
    segmentStart = segmentEnd + 2;
  }
}

function findNoteColon(text: string): number {
  let inQuote = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && text[i - 1] !== "\\") {
      inQuote = !inQuote;
    } else if (ch === ":" && !inQuote) {
      return i;
    }
  }
  return -1;
}

function startsMultiLineNote(trimmed: string, keyword: string): boolean {
  if (keyword === "ref") return /^ref\s+over\b/i.test(trimmed);
  // `note "label" as N` is an inline labelled note, not a multi-line block.
  if (/^note\s+"(?:[^"\\]|\\.)*"\s+as\s+\S+/i.test(trimmed)) return false;
  return /^note\b/i.test(trimmed);
}

function finalizeAlignmentNote(block: AlignmentNoteBlock): void {
  const nonBlank = block.lines.filter((line) => line.raw.trim().length > 0);
  if (nonBlank.length === 0) return;
  let common = leadingWhitespace(nonBlank[0].raw);
  for (const line of nonBlank) {
    const ws = leadingWhitespace(line.raw);
    let n = 0;
    while (n < common.length && n < ws.length && common[n] === ws[n]) n++;
    common = common.slice(0, n);
  }
  for (const line of block.lines) {
    if (line.raw.trim().length > 0) {
      const tag = alignmentTagAt(line.masked, common.length);
      if (tag) addAlignmentToken(line.tokens, tag);
    }
    line.tokens.sort((a, b) => a.from - b.from || a.to - b.to);
  }
}

/** Closes a pending multi-line note block at the end of input. */
export function finalizeTokenizeContext(context: PlantUmlTokenizeContext): void {
  if (context.alignmentNote) {
    finalizeAlignmentNote(context.alignmentNote);
    context.alignmentNote = null;
  }
}

function appendAlignmentTokens(
  rawLine: string,
  masked: string,
  tokens: PlantUmlToken[],
  context: PlantUmlTokenizeContext,
  styleLine: boolean,
): void {
  if (styleLine) return;
  if (/^\s*@(?:start|end)[A-Za-z]+\b/i.test(masked)) {
    finalizeTokenizeContext(context);
    return;
  }

  const block = context.alignmentNote;
  if (block) {
    if (/^\s*end\s+(?:note|ref)\b/i.test(masked)) {
      finalizeAlignmentNote(block);
      context.alignmentNote = null;
    } else {
      block.lines.push({ raw: rawLine, masked, tokens });
    }
    return;
  }

  const start = masked.search(/\S/);
  if (start < 0) return;
  const trimmed = masked.slice(start);
  const keyword = /^(note|ref)\b/i.exec(trimmed);
  if (keyword) {
    const kind: "note" | "ref" =
      keyword[1].toLowerCase() === "ref" ? "ref" : "note";
    // `note "label" as N` forms are not treated as Creole alignment blocks:
    // only plain `note ... : text` / `ref over ... : text` are verified.
    const labelledNote =
      kind === "note" &&
      /^note\s+"(?:[^"\\]|\\.)*"\s+as\s+\S+/i.test(trimmed);
    const colon = findNoteColon(trimmed);
    if (colon >= 0) {
      if (!labelledNote) {
        addAlignmentTokensToNoteText(
          masked,
          start + colon + 1,
          masked.length,
          tokens,
        );
      }
      return;
    }
    if (startsMultiLineNote(trimmed, kind)) {
      context.alignmentNote = { kind, lines: [] };
    }
    return;
  }

  // Outside a note block, highlight only a tag at the very start of the line
  // (column 0) so direct line tokenization still understands e.g. `<c>text`.
  if (start === 0) {
    const tag = alignmentTagAt(masked, 0);
    if (tag) addAlignmentToken(tokens, tag);
  }
}

export function tokenizePlantUmlLine(
  line: string,
  inBlockComment: boolean,
  inStyleBlock = false,
  context?: PlantUmlTokenizeContext,
): { tokens: PlantUmlToken[]; inBlockComment: boolean; inStyleBlock: boolean } {
  const scanContext = context ?? createTokenizeContext();
  const scan = scanLineComments(line, inBlockComment);
  const tokens: PlantUmlToken[] = [];

  for (const [from, to] of scan.comments) {
    if (to > from) tokens.push({ from, to, type: "comment" });
  }

  const styleLine = inStyleBlock || /<\/?style\b/i.test(line);
  const masterRe = styleLine ? STYLE_MASTER_RE : MASTER_RE;

  for (const [rangeFrom, rangeTo] of scan.codeRanges) {
    const slice = line.slice(rangeFrom, rangeTo);
    masterRe.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = masterRe.exec(slice)) !== null) {
      if (match[0].length === 0) {
        masterRe.lastIndex++;
        continue;
      }
      const type = tokenTypeOf(match.groups ?? {});
      if (type) {
        tokens.push({
          from: rangeFrom + match.index,
          to: rangeFrom + match.index + match[0].length,
          type,
        });
      }
    }
  }

  // Blank out comments while keeping all character offsets stable.
  const maskedChars = line.split("");
  for (const [from, to] of scan.comments) {
    for (let i = Math.max(0, from); i < to && i < maskedChars.length; i++) {
      maskedChars[i] = " ";
    }
  }
  const masked = maskedChars.join("");
  // Participant positions claim their ranges before the generic value pass so
  // declarations such as `actor Alice` are not swallowed as skinparam values.
  appendParticipantTokens(masked, tokens, scanContext, styleLine);
  appendValueTokens(masked, tokens);
  appendAlignmentTokens(line, masked, tokens, scanContext, styleLine);
  tokens.sort((a, b) => a.from - b.from || a.to - b.to);

  let nextStyleBlock = inStyleBlock;
  const tagRe = /<\/?style\b[^>]*>/gi;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = tagRe.exec(line)) !== null) {
    nextStyleBlock = !/^<\//.test(tagMatch[0]);
  }

  return {
    tokens,
    inBlockComment: scan.inBlock,
    inStyleBlock: nextStyleBlock,
  };
}

/** Tokenizes a whole PlantUML snippet (each token has document offsets). */
export function tokenizePlantUml(code: string): PlantUmlToken[] {
  const tokens: PlantUmlToken[] = [];
  const lines = code.split("\n");
  let offset = 0;
  let inBlock = false;
  let inStyle = false;
  const context = createTokenizeContext();
  // Alignment tags inside multi-line notes are only known once the block's
  // common indentation has been seen, so hold the per-line tokens until the
  // whole snippet has been tokenized and converted to absolute offsets.
  const pending: Array<{ offset: number; tokens: PlantUmlToken[] }> = [];
  for (const line of lines) {
    const result = tokenizePlantUmlLine(line, inBlock, inStyle, context);
    inBlock = result.inBlockComment;
    inStyle = result.inStyleBlock;
    pending.push({ offset, tokens: result.tokens });
    offset += line.length + 1;
  }
  finalizeTokenizeContext(context);
  for (const entry of pending) {
    for (const token of entry.tokens) {
      tokens.push({
        from: entry.offset + token.from,
        to: entry.offset + token.to,
        type: token.type,
      });
    }
  }
  return tokens;
}

function buildDecorations(view: EditorView): DecorationSet {
  const doc = view.state.doc;
  const ranges: Array<Range<Decoration>> = [];
  if (view.visibleRanges.length === 0) return Decoration.none;

  const firstVisible = doc.lineAt(view.visibleRanges[0].from).number;
  let lastVisible = firstVisible;
  for (const visible of view.visibleRanges) {
    lastVisible = Math.max(lastVisible, doc.lineAt(visible.to).number);
  }

  let inBlock = false;
  let inStyle = false;
  const context = createTokenizeContext();
  const pending: Array<{ from: number; tokens: PlantUmlToken[] }> = [];
  for (let lineNo = 1; lineNo <= lastVisible; lineNo++) {
    const line = doc.line(lineNo);
    const result = tokenizePlantUmlLine(line.text, inBlock, inStyle, context);
    inBlock = result.inBlockComment;
    inStyle = result.inStyleBlock;
    if (lineNo < firstVisible) continue;
    pending.push({ from: line.from, tokens: result.tokens });
  }

  // Alignment tags in a multi-line note are only valid once the block's
  // common indentation is known. If the visible range ends inside such a
  // block, scan ahead just enough to close it, then finalize its tokens.
  if (context.alignmentNote) {
    const lineCount = doc.lines;
    for (
      let lineNo = lastVisible + 1;
      lineNo <= lineCount && context.alignmentNote;
      lineNo++
    ) {
      const line = doc.line(lineNo);
      const result = tokenizePlantUmlLine(line.text, inBlock, inStyle, context);
      inBlock = result.inBlockComment;
      inStyle = result.inStyleBlock;
    }
  }
  finalizeTokenizeContext(context);

  for (const entry of pending) {
    for (const token of entry.tokens) {
      ranges.push(
        Decoration.mark({ class: TOKEN_CSS_CLASS[token.type] }).range(
          entry.from + token.from,
          entry.from + token.to,
        ),
      );
    }
  }

  ranges.sort((a, b) => a.from - b.from);
  return Decoration.set(ranges, true);
}

/** Syntax highlighting for the `.puml` view (visible lines only). */
export function plantUmlSyntaxHighlight(): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildDecorations(view);
      }

      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = buildDecorations(update.view);
        }
      }
    },
    {
      decorations: (value) => value.decorations,
    },
  );
}
