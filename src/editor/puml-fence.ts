import { EditorState, Text } from "@codemirror/state";

/** 0-based line indexes. */
export interface FenceLines {
  startLine: number;
  endLine: number;
  contentStartLine: number;
  contentEndLine: number;
  /** How many blockquote markers (">") the fence is nested inside. */
  quoteDepth: number;
}

/** Fence lines plus absolute document offsets. */
export interface PumlFence extends FenceLines {
  from: number;
  to: number;
  contentFrom: number;
  contentTo: number;
}

/** Code block language identifiers handled as PlantUML. */
export const PUML_FENCE_LANGUAGES = new Set(["plantuml", "puml"]);

const OPEN_FENCE_RE = /^((?:[ \t]*>[ \t]?)*)[ \t]*(`{3,}|~{3,})[ \t]*([^\s`]*)/;

function countQuoteMarkers(prefix: string): number {
  let depth = 0;
  for (const char of prefix) {
    if (char === ">") depth++;
  }
  return depth;
}

export function canonicalQuotePrefix(depth: number): string {
  return "> ".repeat(depth);
}

/** Splits a line into its blockquote prefix and the remaining content. */
export function splitQuotePrefix(text: string): { prefix: string; rest: string } {
  const match = /^(?:[ \t]*>[ \t]?)*/.exec(text);
  const prefix = match ? match[0] : "";
  return { prefix, rest: text.slice(prefix.length) };
}

/** Strips up to `depth` blockquote markers from a line. */
export function stripQuotePrefix(
  text: string,
  depth: number,
): { prefix: string; rest: string } {
  if (depth <= 0) return { prefix: "", rest: text };

  const match = new RegExp(`^(?:[ \\t]*>[ \\t]?){0,${depth}}`).exec(text);
  const prefix = match ? match[0] : "";
  return { prefix, rest: text.slice(prefix.length) };
}

/**
 * Line-based fence scanner. It intentionally avoids depending on the Markdown
 * syntax tree, which keeps it stable across Obsidian/CodeMirror upgrades.
 * Fences inside blockquotes ("> ```plantuml") and indented list items are
 * supported; the closing fence must sit at the same blockquote depth.
 */
export function scanPumlFences(lines: string[]): FenceLines[] {
  const fences: FenceLines[] = [];
  let i = 0;

  while (i < lines.length) {
    const open = OPEN_FENCE_RE.exec(lines[i]);
    if (!open || !PUML_FENCE_LANGUAGES.has(open[3].toLowerCase())) {
      i++;
      continue;
    }

    const quoteDepth = countQuoteMarkers(open[1]);
    const marker = open[2][0];
    const minLength = open[2].length;
    const closeRe = new RegExp(
      `^(?:[ \\t]*>[ \\t]?){${quoteDepth}}[ \\t]*${marker}{${minLength},}[ \\t]*$`,
    );

    let end = -1;
    for (let j = i + 1; j < lines.length; j++) {
      if (closeRe.test(lines[j])) {
        end = j;
        break;
      }
    }

    const closed = end !== -1;
    const endLine = closed ? end : lines.length - 1;

    fences.push({
      startLine: i,
      endLine,
      contentStartLine: i + 1,
      contentEndLine: closed ? end - 1 : lines.length - 1,
      quoteDepth,
    });

    i = endLine + 1;
  }

  return fences;
}

export function getPumlFences(doc: Text): PumlFence[] {
  const lines: string[] = [];
  for (let i = 1; i <= doc.lines; i++) {
    lines.push(doc.line(i).text);
  }

  return scanPumlFences(lines).map((fence) => {
    const start = doc.line(fence.startLine + 1);
    const end = doc.line(fence.endLine + 1);
    const hasContent = fence.contentStartLine <= fence.contentEndLine;
    const contentStart = hasContent ? doc.line(fence.contentStartLine + 1) : null;
    const contentEnd = hasContent ? doc.line(fence.contentEndLine + 1) : null;

    return {
      ...fence,
      from: start.from,
      to: end.to,
      contentFrom: contentStart ? contentStart.from : start.to,
      contentTo: contentEnd ? contentEnd.to : start.to,
    };
  });
}

// Text instances are immutable, so a WeakMap keyed by the document keeps the
// scan result valid for every query against the same document version.
const fenceCache = new WeakMap<Text, PumlFence[]>();

export function getCachedPumlFences(doc: Text): PumlFence[] {
  const cached = fenceCache.get(doc);
  if (cached) return cached;

  const fences = getPumlFences(doc);
  fenceCache.set(doc, fences);
  return fences;
}

export function findPumlFenceAt(doc: Text, pos: number): PumlFence | null {
  return (
    getCachedPumlFences(doc).find(
      (fence) => pos >= fence.from && pos <= fence.to,
    ) ?? null
  );
}

export function isInPlantUmlContent(state: EditorState, pos: number): boolean {
  return getCachedPumlFences(state.doc).some(
    (fence) => pos >= fence.contentFrom && pos <= fence.contentTo,
  );
}

/** Fence content lines with the blockquote prefix stripped. */
export function fenceCodeLines(doc: Text, fence: FenceLines): string[] {
  const lines: string[] = [];
  for (
    let i = fence.contentStartLine;
    i <= fence.contentEndLine;
    i++
  ) {
    lines.push(stripQuotePrefix(doc.line(i + 1).text, fence.quoteDepth).rest);
  }
  return lines;
}
