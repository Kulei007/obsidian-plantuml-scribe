export const INDENT_UNIT = "  ";

const CLOSING_RE =
  /^(?:\}|end(?:\s+(?:box|fork|split|group|legend|note))?|endif|endwhile|endlegend)\s*$/i;

// Sequence blocks closed by `end` and brace blocks (`group X {` in activity).
const SEQUENCE_OPEN_RE = /^(?:alt|opt|loop|par|group|critical|break|box|legend)\b/i;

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
