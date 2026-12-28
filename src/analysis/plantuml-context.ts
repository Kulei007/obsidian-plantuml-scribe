export interface PlantUmlBlockContext {
  inStyleBlock: boolean;
  /** Brace nesting depth inside the `<style>` block at the cursor line. */
  styleBraceDepth: number;
  /** Innermost enclosing style selector block (e.g. `participant`), if any. */
  styleSelector: string | null;
  /** Name of the enclosing `skinparam xxx { ... }` block, if any. */
  skinparamBlock: string | null;
  /** Whether the cursor line starts inside a `/' ... '/` block comment. */
  inBlockComment: boolean;
}

export interface PlantUmlCommentScan {
  /** Line text with comments replaced by spaces. */
  cleaned: string;
  /** Block-comment state at the end of the line. */
  inBlockComment: boolean;
}

/**
 * Strips PlantUML comments from a single line while carrying the multi-line
 * `/' ... '/` block-comment state. Single-quote line comments follow the same
 * rule as `stripPlantUmlComments`: a `'` at the line start or after whitespace,
 * followed by whitespace or end of line.
 */
export function stripPlantUmlCommentsWithState(
  line: string,
  inBlockComment: boolean,
): PlantUmlCommentScan {
  let out = "";
  let state = inBlockComment;
  let i = 0;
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
    if (line[i] === "/" && line[i + 1] === "'") {
      out += " ";
      state = true;
      i += 2;
      continue;
    }
    if (
      line[i] === "'" &&
      (i === 0 || /\s/.test(line[i - 1])) &&
      (i + 1 >= line.length || /\s/.test(line[i + 1]))
    ) {
      break;
    }
    out += line[i];
    i++;
  }
  return { cleaned: out, inBlockComment: state };
}

/**
 * Whether the text before the cursor is inside a block comment. Pass the
 * `inBlockComment` state at the start of the current line (as returned by
 * `getPlantUmlBlockContext` for that line).
 */
export function isInBlockCommentBefore(
  before: string,
  lineStartsInBlockComment: boolean,
): boolean {
  return stripPlantUmlCommentsWithState(before, lineStartsInBlockComment)
    .inBlockComment;
}

/**
 * Detects whether completion at `lineIndex` (0-based within `lines`) is
 * inside a `<style> … </style>` block or a `skinparam xxx { … }` block.
 * Only lines before `lineIndex` are scanned.
 */
export function getPlantUmlBlockContext(
  lines: string[],
  lineIndex: number,
): PlantUmlBlockContext {
  let inStyle = false;
  let styleDepth = 0;
  let styleStack: Array<string | null> = [];
  let skinDepth = 0;
  let blockName: string | null = null;
  let inBlockComment = false;
  const limit = Math.max(0, Math.min(lineIndex, lines.length));

  for (let i = 0; i < limit; i++) {
    const raw = lines[i];
    // Ignore tag-like text inside comments, e.g. a note that documents
    // `<style>` usage must not make later directives look like style rules.
    const scan = stripPlantUmlCommentsWithState(raw, inBlockComment);
    inBlockComment = scan.inBlockComment;
    const cleaned = scan.cleaned;
    const tagRe = /<\/?style\b[^>]*>/gi;
    let tag: RegExpExecArray | null;
    while ((tag = tagRe.exec(cleaned)) !== null) {
      inStyle = !/^<\//.test(tag[0]);
      if (!inStyle) {
        styleDepth = 0;
        styleStack = [];
      }
    }

    let delta = 0;
    for (const ch of cleaned) {
      if (ch === "{") delta++;
      else if (ch === "}") delta--;
    }

    if (inStyle) {
      const styleText = cleaned.replace(/<\/?style\b[^>]*>/gi, " ");
      let styleDelta = 0;
      let pendingSelector: string | null = null;
      const firstBrace = styleText.indexOf("{");
      if (firstBrace >= 0) {
        const namePart = styleText.slice(0, firstBrace).trim();
        const tokens = namePart
          .replace(/,$/, "")
          .split(/[\s,]+/)
          .filter(Boolean);
        pendingSelector = tokens.length > 0 ? tokens[tokens.length - 1] : null;
      }
      for (const ch of styleText) {
        if (ch === "{") {
          styleStack.push(pendingSelector);
          pendingSelector = null;
          styleDelta++;
        } else if (ch === "}") {
          styleStack.pop();
          styleDelta--;
        }
      }
      styleDepth = Math.max(0, styleDepth + styleDelta);
    }

    if (skinDepth === 0) {
      const open = /^\s*skinparam\s+(?:([A-Za-z_][\w-]*)\s*)?\{/i.exec(
        cleaned,
      );
      if (open) {
        const depth = Math.max(1, delta);
        if (depth > 0) {
          skinDepth = depth;
          blockName = open[1] ?? "";
        }
      }
    } else {
      skinDepth += delta;
      if (skinDepth <= 0) {
        skinDepth = 0;
        blockName = null;
      }
    }
  }

  return {
    inStyleBlock: inStyle,
    styleBraceDepth: inStyle ? styleDepth : 0,
    styleSelector:
      inStyle && styleStack.length > 0
        ? styleStack[styleStack.length - 1]
        : null,
    skinparamBlock: skinDepth > 0 ? blockName : null,
    inBlockComment,
  };
}
