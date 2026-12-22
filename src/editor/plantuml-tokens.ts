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
    `(?<creole><\\/?(?:b|i|u|s|w|sub|sup|code|color|back|size|font|img|r|latex)(?::[^<>\\n]*)?\\s*\\/?>)`,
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
      `(?<styleKeyword>(?<![\\w-])(?:${STYLE_KEYWORD_PATTERN})(?![\\w-]))`,
      `(?<styleValue>(?<![\\w-])(?:${STYLE_VALUE_PATTERN})(?![\\w-]))`,
    );
  }
  parts.push(
    `(?<keyword>(?<![\\w-])(?:${KEYWORD_PATTERN})(?![\\w-]))`,
    `(?<number>\\b\\d+(?:\\.\\d+)?\\b)`,
  );
  return new RegExp(parts.join("|"), "gi");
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
  if (groups.styleKeyword !== undefined) return "keyword";
  if (groups.styleValue !== undefined) return "value";
  if (groups.keyword !== undefined) return "keyword";
  if (groups.number !== undefined) return "number";
  return null;
}

/** Highlights skinparam / style values as `value` tokens. */
function appendValueTokens(
  line: string,
  comments: Array<[number, number]>,
  tokens: PlantUmlToken[],
): void {
  if (!line.trim()) return;
  const chars = line.split("");
  for (const [from, to] of comments) {
    for (let i = Math.max(0, from); i < to && i < chars.length; i++) {
      chars[i] = " ";
    }
  }
  const masked = chars.join("");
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

export function tokenizePlantUmlLine(
  line: string,
  inBlockComment: boolean,
  inStyleBlock = false,
): { tokens: PlantUmlToken[]; inBlockComment: boolean; inStyleBlock: boolean } {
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

  appendValueTokens(line, scan.comments, tokens);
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
  for (const line of lines) {
    const result = tokenizePlantUmlLine(line, inBlock, inStyle);
    inBlock = result.inBlockComment;
    inStyle = result.inStyleBlock;
    for (const token of result.tokens) {
      tokens.push({
        from: offset + token.from,
        to: offset + token.to,
        type: token.type,
      });
    }
    offset += line.length + 1;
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
  for (let lineNo = 1; lineNo <= lastVisible; lineNo++) {
    const line = doc.line(lineNo);
    const result = tokenizePlantUmlLine(line.text, inBlock, inStyle);
    inBlock = result.inBlockComment;
    inStyle = result.inStyleBlock;
    if (lineNo < firstVisible) continue;
    for (const token of result.tokens) {
      ranges.push(
        Decoration.mark({ class: TOKEN_CSS_CLASS[token.type] }).range(
          line.from + token.from,
          line.from + token.to,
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
