import { stripPlantUmlComments } from "../templates";

export interface PlantUmlBlockContext {
  inStyleBlock: boolean;
  /** Brace nesting depth inside the `<style>` block at the cursor line. */
  styleBraceDepth: number;
  /** Innermost enclosing style selector block (e.g. `participant`), if any. */
  styleSelector: string | null;
  /** Name of the enclosing `skinparam xxx { ... }` block, if any. */
  skinparamBlock: string | null;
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
  const limit = Math.max(0, Math.min(lineIndex, lines.length));

  for (let i = 0; i < limit; i++) {
    const raw = lines[i];
    // Ignore tag-like text inside comments, e.g. a note that documents
    // `<style>` usage must not make later directives look like style rules.
    const cleaned = stripPlantUmlComments(raw);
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
  };
}
