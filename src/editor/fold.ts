import { foldService } from "@codemirror/language";
import type { EditorState, Extension, Text } from "@codemirror/state";

interface FoldRange {
  from: number;
  to: number;
}

type BlockKind =
  | "brace"
  | "group"
  | "activityIf"
  | "activityWhile"
  | "activityRepeat"
  | "activitySwitch"
  | "activityFork"
  | "activitySplit"
  | "box"
  | "legend"
  | "style"
  | "note"
  | "ref"
  | "title"
  | "caption"
  | "header"
  | "footer"
  | "preIf"
  | "preWhile"
  | "preForeach"
  | "preProcedure"
  | "preFunction"
  | "preSub"
  | "preDefinelong"
  | "prePython";

interface Block {
  kind: BlockKind;
  /** 1-based line number where the block opened. */
  line: number;
  /** Line number of the current foldable branch (`else`, `case`, …). */
  section: number | null;
}

/**
 * Blocks whose body is free text: keywords, braces and arrows inside them
 * are content, so nothing but their own terminator is recognized.
 */
const RAW_TEXT_KINDS: ReadonlySet<BlockKind> = new Set<BlockKind>([
  "note",
  "ref",
  "legend",
  "title",
  "caption",
  "header",
  "footer",
  // Python source inside `!python … !endpy` is opaque to PlantUML folding:
  // its indentation and punctuation must not open or close PlantUML blocks.
  "prePython",
]);

interface PatternRule<T> {
  pattern: RegExp;
  value: T;
}

/** Terminator rules. More specific terminators must come before bare `end`. */
const CLOSERS: ReadonlyArray<PatternRule<BlockKind>> = [
  { pattern: /^!endif\b/i, value: "preIf" },
  { pattern: /^!endwhile\b/i, value: "preWhile" },
  { pattern: /^!endfor(?:each)?\b/i, value: "preForeach" },
  { pattern: /^!endprocedure\b/i, value: "preProcedure" },
  { pattern: /^!endfunction\b/i, value: "preFunction" },
  { pattern: /^!endsub\b/i, value: "preSub" },
  { pattern: /^!enddefinelong\b/i, value: "preDefinelong" },
  { pattern: /^!endpy\b/i, value: "prePython" },
  { pattern: /^<\/style\s*>/i, value: "style" },
  { pattern: /^end\s*(?:note|hnote|rnote)\b/i, value: "note" },
  { pattern: /^end\s*ref\b/i, value: "ref" },
  { pattern: /^end\s*legend\b/i, value: "legend" },
  { pattern: /^end\s*box\b/i, value: "box" },
  { pattern: /^end\s*fork\b/i, value: "activityFork" },
  { pattern: /^end\s*split\b/i, value: "activitySplit" },
  { pattern: /^end\s*while\b/i, value: "activityWhile" },
  { pattern: /^end\s*switch\b/i, value: "activitySwitch" },
  { pattern: /^end\s*if\b/i, value: "activityIf" },
  { pattern: /^repeat\s+while\b/i, value: "activityRepeat" },
  { pattern: /^end\s*title\b/i, value: "title" },
  { pattern: /^end\s*caption\b/i, value: "caption" },
  { pattern: /^end\s*header\b/i, value: "header" },
  { pattern: /^end\s*footer\b/i, value: "footer" },
  // Sequence groups (`alt`/`opt`/`loop`/`par`/`group`/`break`/`critical`)
  // close with a bare `end`. `end group` is accepted as a tolerant alias.
  { pattern: /^end(?:\s+group)?$/i, value: "group" },
];

/** Branch delimiters that can start their own fold range. */
const SECTIONS: ReadonlyArray<PatternRule<readonly BlockKind[]>> = [
  { pattern: /^!elseif(?:def|ndef)?\b/i, value: ["preIf"] },
  { pattern: /^!else\b/i, value: ["preIf"] },
  { pattern: /^elseif\b/i, value: ["activityIf"] },
  { pattern: /^else\b/i, value: ["activityIf", "group"] },
  { pattern: /^case\b/i, value: ["activitySwitch"] },
  { pattern: /^fork\s+again\b/i, value: ["activityFork"] },
  { pattern: /^split\s+again\b/i, value: ["activitySplit"] },
  { pattern: /^also\b/i, value: ["group"] },
];

function closerFor(trimmed: string): BlockKind | null {
  for (const rule of CLOSERS) {
    if (rule.pattern.test(trimmed)) return rule.value;
  }
  return null;
}

function sectionFor(trimmed: string): readonly BlockKind[] | null {
  for (const rule of SECTIONS) {
    if (rule.pattern.test(trimmed)) return rule.value;
  }
  return null;
}

/**
 * Strips `/' … '/` block comments (carrying state across lines) and `'`
 * line comments. A `'` starts a line comment at the first non-whitespace
 * character, or after whitespace when followed by whitespace/end of line
 * (so apostrophes inside words like `don't` are kept).
 */
function stripComments(
  line: string,
  inBlockComment: boolean,
): { cleaned: string; inBlockComment: boolean } {
  let out = "";
  let state = inBlockComment;
  let inString = false;
  let i = 0;
  let firstNonWhitespace = -1;
  for (let j = 0; j < line.length; j++) {
    if (!/\s/.test(line[j])) {
      firstNonWhitespace = j;
      break;
    }
  }
  while (i < line.length) {
    if (state) {
      const close = line.indexOf("'/", i);
      if (close === -1) {
        out += " ";
        break;
      }
      out += " ";
      state = false;
      i = close + 2;
      continue;
    }
    const ch = line[i];
    if (ch === '"' && line[i - 1] !== "\\") {
      inString = !inString;
      out += ch;
      i++;
      continue;
    }
    if (ch === "/" && line[i + 1] === "'" && !inString) {
      out += " ";
      state = true;
      i += 2;
      continue;
    }
    if (ch === "'" && !inString) {
      const startsLine = i === firstNonWhitespace;
      const inlineComment =
        i > 0 &&
        /\s/.test(line[i - 1]) &&
        (i + 1 >= line.length || /\s/.test(line[i + 1]));
      if (startsLine || inlineComment) break;
    }
    out += ch;
    i++;
  }
  return { cleaned: out, inBlockComment: state };
}

/** Counts `{` / `}` outside double-quoted strings. */
function countBraces(text: string): { opens: number; closes: number } {
  let opens = 0;
  let closes = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && text[i - 1] !== "\\") {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") opens++;
    else if (ch === "}") closes++;
  }
  return { opens, closes };
}

/** Whether the line contains a message arrow (`->` / `<-`) outside strings. */
function hasArrow(text: string): boolean {
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && text[i - 1] !== "\\") {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (
      (ch === "-" && text[i + 1] === ">") ||
      (ch === "<" && text[i + 1] === "-")
    ) {
      return true;
    }
  }
  return false;
}

/** Whether a colon appears outside double-quoted strings. */
function hasTopLevelColon(text: string): boolean {
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && text[i - 1] !== "\\") {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === ":") return true;
  }
  return false;
}

/** Whether the innermost non-brace block is an activity diagram construct. */
function inActivityContext(stack: readonly Block[]): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    const kind = stack[i].kind;
    if (kind === "brace") continue;
    return (
      kind === "activityIf" ||
      kind === "activityWhile" ||
      kind === "activityRepeat" ||
      kind === "activitySwitch" ||
      kind === "activityFork" ||
      kind === "activitySplit"
    );
  }
  return false;
}

function openerKindFor(
  trimmed: string,
  stack: readonly Block[],
): BlockKind | null {
  if (/^!if(?:def|ndef)?\b/i.test(trimmed)) return "preIf";
  if (/^!while\b/i.test(trimmed)) return "preWhile";
  if (/^!foreach\b/i.test(trimmed)) return "preForeach";
  if (/^!(?:unquoted\s+)?procedure\b/i.test(trimmed)) return "preProcedure";
  if (/^!(?:unquoted\s+)?function\b/i.test(trimmed)) return "preFunction";
  if (/^!startsub\b/i.test(trimmed)) return "preSub";
  if (/^!definelong\b/i.test(trimmed)) return "preDefinelong";
  if (/^!python\b/i.test(trimmed)) return "prePython";
  if (/^<style\b/i.test(trimmed) && !/<\/style\s*>/i.test(trimmed)) {
    return "style";
  }
  if (/^(?:note|hnote|rnote)\b/i.test(trimmed)) {
    // Single-line notes (`note left of A : text`) and floating alias notes
    // (`note "text" as N`) have no `end note` terminator.
    if (hasTopLevelColon(trimmed)) return null;
    if (/^(?:note|hnote|rnote)\s+"/i.test(trimmed)) return null;
    return "note";
  }
  if (/^ref\b/i.test(trimmed) && !hasTopLevelColon(trimmed)) return "ref";
  // Multi-line title/caption/header/footer openers are bare keyword lines
  // (optionally with an alignment before header/footer); text on the same
  // line is the single-line form and is never folded.
  if (/^title$/i.test(trimmed)) return "title";
  if (/^caption$/i.test(trimmed)) return "caption";
  if (/^(?:(?:left|right|center)\s+)?header$/i.test(trimmed)) return "header";
  if (/^(?:(?:left|right|center)\s+)?footer$/i.test(trimmed)) return "footer";
  if (/^legend\b/i.test(trimmed)) return "legend";
  if (/^box\b/i.test(trimmed)) return "box";
  if (/^fork\b(?!\s+again\b)/i.test(trimmed)) return "activityFork";
  if (/^split\b(?!\s+again\b)/i.test(trimmed)) return "activitySplit";
  if (/^while\b/i.test(trimmed)) return "activityWhile";
  if (/^repeat\b(?!\s+while\b)/i.test(trimmed)) return "activityRepeat";
  if (/^if\s*\(/i.test(trimmed)) return "activityIf";
  if (/^switch\b/i.test(trimmed)) return "activitySwitch";
  const groupKeyword = /^(alt|opt|loop|par|group|break|critical)\b/i.exec(
    trimmed,
  );
  if (groupKeyword) {
    // In an activity diagram `break` is a single-line terminator, not a
    // `break … end` group.
    if (
      groupKeyword[1].toLowerCase() === "break" &&
      inActivityContext(stack)
    ) {
      return null;
    }
    return "group";
  }
  return null;
}

function buildFoldMap(doc: Text): Map<number, FoldRange> {
  const folds = new Map<number, FoldRange>();
  const stack: Block[] = [];
  let inBlockComment = false;

  const addFold = (startLine: number, endLine: number): void => {
    if (endLine <= startLine) return;
    const from = doc.line(startLine).to;
    const to = doc.line(endLine).from - 1;
    if (to > from) folds.set(startLine, { from, to });
  };

  const findLastKind = (kinds: readonly BlockKind[]): number => {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (kinds.includes(stack[i].kind)) return i;
    }
    return -1;
  };

  for (let lineNo = 1; lineNo <= doc.lines; lineNo++) {
    const raw = doc.line(lineNo).text;
    const scan = stripComments(raw, inBlockComment);
    inBlockComment = scan.inBlockComment;
    const cleaned = scan.cleaned;
    const trimmed = cleaned.trim();
    if (!trimmed) continue;

    const top = stack[stack.length - 1];
    if (top && RAW_TEXT_KINDS.has(top.kind)) {
      // Only this block's own terminator can end its free-text body.
      if (closerFor(trimmed) === top.kind) {
        addFold(top.line, lineNo);
        stack.pop();
      }
      continue;
    }

    // Activity action labels and message/transition lines are plain text
    // for folding purposes; braces/arrows inside their labels must not
    // disturb the structural stack.
    if (/^:/.test(trimmed) || hasArrow(cleaned)) continue;

    // Single-line notes (`note left of A : text`, `note "text" as N`) and
    // single-line refs are opaque text as well; punctuation inside them must
    // not open brace or keyword blocks.
    if (/^(?:note|hnote|rnote)\b/i.test(trimmed)) {
      if (
        hasTopLevelColon(trimmed) ||
        /^(?:note|hnote|rnote)\s+"/i.test(trimmed)
      ) {
        continue;
      }
    }
    if (/^ref\b/i.test(trimmed) && hasTopLevelColon(trimmed)) continue;

    const braces = countBraces(cleaned);
    if (braces.opens > 0 || braces.closes > 0) {
      let inString = false;
      for (let i = 0; i < cleaned.length; i++) {
        const ch = cleaned[i];
        if (ch === '"' && cleaned[i - 1] !== "\\") {
          inString = !inString;
          continue;
        }
        if (inString) continue;
        if (ch === "{") {
          stack.push({ kind: "brace", line: lineNo, section: null });
        } else if (ch === "}") {
          const idx = findLastKind(["brace"]);
          if (idx !== -1) {
            addFold(stack[idx].line, lineNo);
            // Drop the matched brace and any dangling inner blocks.
            stack.length = idx;
          }
        }
      }
    }
    // A line that opens a brace is a brace block (e.g. `class A {`,
    // `group Title {`), not a keyword block opener.
    if (braces.opens > braces.closes) continue;

    const closer = closerFor(trimmed);
    if (closer) {
      const idx = findLastKind([closer]);
      if (idx !== -1) {
        const block = stack[idx];
        addFold(block.line, lineNo);
        if (block.section !== null) addFold(block.section, lineNo);
        // Close the matched block and drop dangling blocks nested inside it.
        stack.length = idx;
      }
      continue;
    }

    const sectionKinds = sectionFor(trimmed);
    if (sectionKinds) {
      const idx = findLastKind(sectionKinds);
      if (idx !== -1) {
        const block = stack[idx];
        if (block.section !== null) addFold(block.section, lineNo);
        block.section = lineNo;
        // Any unclosed blocks from the previous branch cannot span a branch
        // delimiter; discard them so the delimiter attaches to this block.
        stack.length = idx + 1;
      }
      continue;
    }

    const opener = openerKindFor(trimmed, stack);
    if (opener) {
      stack.push({ kind: opener, line: lineNo, section: null });
    }
  }

  return folds;
}

const foldCache = new WeakMap<Text, Map<number, FoldRange>>();

function foldMapFor(doc: Text): Map<number, FoldRange> {
  let folds = foldCache.get(doc);
  if (!folds) {
    folds = buildFoldMap(doc);
    foldCache.set(doc, folds);
  }
  return folds;
}

export function plantUmlFoldRange(
  state: EditorState,
  lineStart: number,
): { from: number; to: number } | null {
  const doc = state.doc;
  const lineNumber = doc.lineAt(lineStart).number;
  return foldMapFor(doc).get(lineNumber) ?? null;
}

/**
 * PlantUML fold ranges: nested `{ ... }` bodies, multi-line notes/refs/
 * legends/titles, `<style> … </style>`, preprocessor blocks, sequence and
 * activity groups, and foldable branches (`else`, `case`, …).
 */
export const plantUmlFoldService: Extension = foldService.of(
  (state, lineStart) => plantUmlFoldRange(state, lineStart),
);
