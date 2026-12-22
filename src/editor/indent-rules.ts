import type { Text } from "@codemirror/state";

export const INDENT_UNIT = "  ";

const CLOSING_RE =
  /^(?:\}|end(?:\s+(?:box|fork|split|group|legend|note))?|endif|endwhile|endlegend)\s*$/i;

// Sequence blocks closed by `end` and brace blocks (`group X {` in activity).
const SEQUENCE_OPEN_RE = /^(?:alt|opt|loop|par|group|critical|break|box|legend|fork|split)\b/i;

// Activity (new syntax) blocks whose body lives on the following lines.
const ACTIVITY_OPEN_RE =
  /^(?:if\b.*\bthen\b|elseif\b.*\bthen\b|else\s*\(|while\b.*\bis\b|fork(?:\s+again)?\b|split\b|partition\b|repeat\b|swimlane\b)/i;

/**
 * Indentation for the new line created by pressing Enter after
 * `beforeCursor` (text from the line start to the cursor):
 * - block openers (`{`, `alt/opt/loop/par/group/...`, activity blocks) indent
 *   one unit;
 * - closing lines (`}`, `end`, `endif`, `endwhile`, ...) outdent one unit;
 * - everything else keeps the current line's indentation.
 */
export function nextLineIndent(beforeCursor: string): string {
  const indent = /^[ \t]*/.exec(beforeCursor)?.[0] ?? "";
  const body = beforeCursor.trim();
  if (!body) return indent;

  if (CLOSING_RE.test(body)) {
    return indent.replace(/(?: {2}|\t)$/, "");
  }
  if (
    SEQUENCE_OPEN_RE.test(body) ||
    ACTIVITY_OPEN_RE.test(body) ||
    /\{\s*$/.test(body)
  ) {
    return `${indent}${INDENT_UNIT}`;
  }
  return indent;
}

function leadingIndent(text: string): string {
  return /^[ \t]*/.exec(text)?.[0] ?? "";
}

function braceCounts(text: string): { opens: number; closes: number } {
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
    if (ch === "'" && (i === 0 || /\s/.test(text[i - 1]))) break;
    if (ch === "{") opens++;
    else if (ch === "}") closes++;
  }
  return { opens, closes };
}

/**
 * Finds the indentation of the line that opened the block closed by the
 * current closing line, so the next line aligns with that opener (e.g. the
 * `}` of a `root { … }` block inside `<style>` returns the indentation of
 * `root`). Returns null when no matching opener is found.
 */
function findMatchingOpenerIndent(
  doc: Text,
  lineNumber: number,
  body: string,
): string | null {
  if (/^\}/.test(body)) {
    let depth = 1;
    for (let n = lineNumber - 1; n >= 1; n--) {
      const text = doc.line(n).text;
      const { opens, closes } = braceCounts(text);
      depth += closes - opens;
      if (depth <= 0) return leadingIndent(text);
    }
    return null;
  }

  if (/^endif$/i.test(body)) {
    let depth = 1;
    for (let n = lineNumber - 1; n >= 1; n--) {
      const text = doc.line(n).text;
      if (/^\s*endif\b/i.test(text)) depth++;
      else if (/^\s*if\b.*\bthen\b/i.test(text)) {
        depth--;
        if (depth <= 0) return leadingIndent(text);
      }
    }
    return null;
  }

  if (/^endwhile$/i.test(body)) {
    let depth = 1;
    for (let n = lineNumber - 1; n >= 1; n--) {
      const text = doc.line(n).text;
      if (/^\s*endwhile\b/i.test(text)) depth++;
      else if (/^\s*while\b.*\bis\b/i.test(text)) {
        depth--;
        if (depth <= 0) return leadingIndent(text);
      }
    }
    return null;
  }

  if (/^endlegend$/i.test(body)) {
    let depth = 1;
    for (let n = lineNumber - 1; n >= 1; n--) {
      const text = doc.line(n).text;
      if (/^\s*endlegend\b/i.test(text)) depth++;
      else if (/^\s*legend\b/i.test(text)) {
        depth--;
        if (depth <= 0) return leadingIndent(text);
      }
    }
    return null;
  }

  if (/^end\s+note$/i.test(body)) {
    let depth = 1;
    for (let n = lineNumber - 1; n >= 1; n--) {
      const text = doc.line(n).text;
      if (/^\s*end\s+note\b/i.test(text)) depth++;
      else if (/^\s*(?:note|hnote|rnote)\b[^:"]*$/i.test(text)) {
        depth--;
        if (depth <= 0) return leadingIndent(text);
      }
    }
    return null;
  }

  if (/^end\b/i.test(body)) {
    let depth = 1;
    for (let n = lineNumber - 1; n >= 1; n--) {
      const text = doc.line(n).text;
      if (/^\s*end\b/i.test(text)) depth++;
      else if (SEQUENCE_OPEN_RE.test(text.trimStart())) {
        depth--;
        if (depth <= 0) return leadingIndent(text);
      }
    }
    return null;
  }

  return null;
}

/**
 * Document-aware Enter indentation: closing lines align the next line with
 * their matching opener (so `}` after `root { … }` inside `<style>` keeps the
 * indentation of `root`, while a closing line written one level deeper than
 * its opener still outdents). Falls back to {@link nextLineIndent}.
 */
export function nextLineIndentForDoc(doc: Text, pos: number): string {
  const line = doc.lineAt(pos);
  const before = line.text.slice(0, pos - line.from);
  const body = before.trim();
  if (CLOSING_RE.test(body)) {
    const openerIndent = findMatchingOpenerIndent(doc, line.number, body);
    if (openerIndent !== null) return openerIndent;
  }
  return nextLineIndent(before);
}
