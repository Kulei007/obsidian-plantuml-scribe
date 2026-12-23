import { Extension, Range } from "@codemirror/state";
import {
  Decoration,
  DecorationSet,
  EditorView,
  ViewPlugin,
  ViewUpdate,
} from "@codemirror/view";
import { getCachedPumlFences, stripQuotePrefix } from "./puml-fence";
import {
  TOKEN_CSS_CLASS,
  createTokenizeContext,
  finalizeTokenizeContext,
  tokenizePlantUmlLine,
} from "./plantuml-tokens";
import type { PlantUmlToken } from "./plantuml-tokens";
import { plantUmlFenceLinter } from "./diagnostics";
import type { PlantUmlScribeSettings } from "../settings";
import type PlantUmlScribePlugin from "../main";

function buildDecorations(view: EditorView): DecorationSet {
  const doc = view.state.doc;
  const fences = getCachedPumlFences(doc);
  const ranges: Array<Range<Decoration>> = [];
  if (fences.length === 0 || view.visibleRanges.length === 0) {
    return Decoration.none;
  }

  let firstVisible = Infinity;
  let lastVisible = -1;
  for (const visible of view.visibleRanges) {
    firstVisible = Math.min(firstVisible, doc.lineAt(visible.from).number);
    lastVisible = Math.max(lastVisible, doc.lineAt(visible.to).number);
  }

  for (const fence of fences) {
    if (fence.contentStartLine > fence.contentEndLine) continue;

    const contentFirstLine = fence.contentStartLine + 1; // 1-based
    const contentLastLine = fence.contentEndLine + 1;
    const fromLine = Math.max(contentFirstLine, firstVisible);
    const toLine = Math.min(contentLastLine, lastVisible);
    if (fromLine > toLine) continue;

    // Tokenize from the fence start so block-comment / style / sequence
    // participant and note state carry over.
    let inBlock = false;
    let inStyle = false;
    const context = createTokenizeContext();
    const pending: Array<{ base: number; tokens: PlantUmlToken[] }> = [];
    for (let lineNo = contentFirstLine; lineNo <= toLine; lineNo++) {
      const rawLine = doc.line(lineNo);
      const { prefix, rest } = stripQuotePrefix(rawLine.text, fence.quoteDepth);
      const result = tokenizePlantUmlLine(rest, inBlock, inStyle, context);
      inBlock = result.inBlockComment;
      inStyle = result.inStyleBlock;
      if (lineNo < fromLine) continue;
      pending.push({ base: rawLine.from + prefix.length, tokens: result.tokens });
    }

    // A multi-line note may extend past the visible range. Scan ahead within
    // the fence so its common indentation is known before finalizing tokens.
    if (context.alignmentNote) {
      for (
        let lineNo = toLine + 1;
        lineNo <= contentLastLine && context.alignmentNote;
        lineNo++
      ) {
        const rawLine = doc.line(lineNo);
        const { rest } = stripQuotePrefix(rawLine.text, fence.quoteDepth);
        const result = tokenizePlantUmlLine(rest, inBlock, inStyle, context);
        inBlock = result.inBlockComment;
        inStyle = result.inStyleBlock;
      }
    }
    finalizeTokenizeContext(context);

    for (const entry of pending) {
      for (const token of entry.tokens) {
        ranges.push(
          Decoration.mark({ class: TOKEN_CSS_CLASS[token.type] }).range(
            entry.base + token.from,
            entry.base + token.to,
          ),
        );
      }
    }
  }

  ranges.sort((a, b) => a.from - b.from || a.to - b.to);
  return Decoration.set(ranges, true);
}

/**
 * Editor extension for Markdown notes:
 * - lightweight, fenced-block-only syntax highlighting (visible ranges only)
 * - PlantUML diagnostics (engine error image + static checks) mapped to fence lines
 *
 * Completion inside fences is handled by PlantUmlEditorSuggest (the
 * EditorSuggest API), because Obsidian's Markdown editor does not consume
 * CodeMirror `languageData` autocomplete sources.
 */
export function mdPlantUmlSupport(
  getSettings: () => PlantUmlScribeSettings,
  plugin: PlantUmlScribePlugin,
): Extension {
  const highlighter = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = getSettings().mdHighlightingEnabled
          ? buildDecorations(view)
          : Decoration.none;
      }

      update(update: ViewUpdate) {
        if (!getSettings().mdHighlightingEnabled) {
          this.decorations = Decoration.none;
          return;
        }
        if (update.docChanged || update.viewportChanged) {
          this.decorations = buildDecorations(update.view);
        }
      }
    },
    {
      decorations: (value) => value.decorations,
    },
  );

  return [highlighter, plantUmlFenceLinter(plugin)];
}
