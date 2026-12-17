import { foldService } from "@codemirror/language";
import type { Extension } from "@codemirror/state";

interface FoldPair {
  open: RegExp;
  close: RegExp;
}

const BLOCK_PAIRS: FoldPair[] = [
  { open: /^\s*!if(?:def|ndef)?\b/i, close: /^\s*!endif\b/i },
  { open: /^\s*!procedure\b/i, close: /^\s*!endprocedure\b/i },
  { open: /^\s*!function\b/i, close: /^\s*!endfunction\b/i },
  { open: /^\s*!startsub\b/i, close: /^\s*!endsub\b/i },
  { open: /^\s*legend\b/i, close: /^\s*endlegend\b/i },
  { open: /^\s*box\b/i, close: /^\s*end\s+box\b/i },
  { open: /^\s*fork\b/i, close: /^\s*end\s+fork\b/i },
  { open: /^\s*split\b/i, close: /^\s*end\s+split\b/i },
  { open: /^\s*while\b/i, close: /^\s*endwhile\b/i },
  { open: /^\s*repeat\b/i, close: /^\s*repeat\s+while\b/i },
  { open: /^\s*if\s*\(/i, close: /^\s*endif\b/i },
  { open: /^\s*(?:alt|opt|loop|par|group|break|critical)\b/i, close: /^\s*end\b/i },
];

function countBraces(line: string): { opens: number; closes: number } {
  let opens = 0;
  let closes = 0;
  let inString = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i - 1] !== "\\") {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "'" && (i === 0 || /\s/.test(line[i - 1]))) break;
    if (ch === "{") opens++;
    else if (ch === "}") closes++;
  }
  return { opens, closes };
}

/**
 * PlantUML fold ranges: `{ ... }` blocks (class/state/component bodies,
 * `skinparam x { }`, namespaces …) and keyword blocks (`alt … end`,
 * `!if … !endif`, `legend … endlegend` …).
 */
export const plantUmlFoldService: Extension = foldService.of(
  (state, lineStart) => {
    const doc = state.doc;
    const startLine = doc.lineAt(lineStart);
    const text = startLine.text;
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith("'") || trimmed.startsWith("/'")) {
      return null;
    }

    // 1) Brace blocks.
    const braces = countBraces(text);
    if (braces.opens > braces.closes) {
      let depth = braces.opens - braces.closes;
      for (let lineNo = startLine.number + 1; lineNo <= doc.lines; lineNo++) {
        const line = doc.line(lineNo);
        const delta = countBraces(line.text);
        depth += delta.opens - delta.closes;
        if (depth <= 0) {
          return line.from - 1 > startLine.to
            ? { from: startLine.to, to: line.from - 1 }
            : null;
        }
      }
      return null;
    }

    // 2) Keyword blocks.
    for (const pair of BLOCK_PAIRS) {
      if (!pair.open.test(text)) continue;
      for (let lineNo = startLine.number + 1; lineNo <= doc.lines; lineNo++) {
        const line = doc.line(lineNo);
        if (pair.close.test(line.text)) {
          return line.from - 1 > startLine.to
            ? { from: startLine.to, to: line.from - 1 }
            : null;
        }
      }
      return null;
    }

    return null;
  },
);
