import type { App } from "obsidian";
import { Extension, Range } from "@codemirror/state";
import {
  Decoration,
  DecorationSet,
  EditorView,
  ViewPlugin,
  ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import { parseHexLiteral } from "../colors";
import { t } from "../i18n";
import { openColorMenu } from "./color-menu";
import { getCachedPumlFences, stripQuotePrefix } from "./puml-fence";
import { scanLineComments } from "./plantuml-tokens";

export interface ColorLiteral {
  index: number;
  length: number;
  text: string;
  hex: string;
  alpha: number;
  eightDigit: boolean;
  /** CSS background used by the inline swatch. */
  fill: string;
}

const COLOR_RE =
  /(?<![0-9A-Za-z_#])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-fA-F])/g;
// Group/partition headers, refs and return messages take their color directly
// after the keyword (`alt#DAE8FC`, `ref#E1D5E7`, `return#FF0000`), which
// COLOR_RE intentionally skips as an identifier tail.
const KEYWORD_COLOR_RE =
  /^[ \t]*(?:alt|opt|loop|par|par2|break|critical|group|partition|ref|return)[ \t]*(#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3}))(?![0-9a-fA-F])/gim;

/** Finds hex color literals (`#RGB`, `#RRGGBB`, `#RRGGBBAA`) in one line. */
export function findColorLiterals(text: string): ColorLiteral[] {
  const results: ColorLiteral[] = [];
  const seen = new Set<number>();
  const pushLiteral = (index: number, raw: string): void => {
    if (seen.has(index)) return;
    const parsed = parseHexLiteral(raw);
    if (!parsed) return;
    seen.add(index);
    results.push({
      index,
      length: raw.length,
      text: raw,
      hex: parsed.hex,
      alpha: parsed.alpha,
      eightDigit: parsed.eightDigit,
      fill: raw,
    });
  };
  COLOR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = COLOR_RE.exec(text)) !== null) {
    const raw = match[0];
    pushLiteral(match.index, raw);
  }
  KEYWORD_COLOR_RE.lastIndex = 0;
  while ((match = KEYWORD_COLOR_RE.exec(text)) !== null) {
    const raw = match[1];
    pushLiteral(match.index + match[0].length - raw.length, raw);
  }
  return results.sort((a, b) => a.index - b.index);
}

class ColorSwatchWidget extends WidgetType {
  constructor(
    private readonly literal: ColorLiteral,
    private readonly pos: number,
    private readonly app: App,
  ) {
    super();
  }

  override eq(other: WidgetType): boolean {
    if (!(other instanceof ColorSwatchWidget)) return false;
    return (
      other.pos === this.pos &&
      other.app === this.app &&
      other.literal.text === this.literal.text &&
      other.literal.hex === this.literal.hex &&
      other.literal.alpha === this.literal.alpha &&
      other.literal.eightDigit === this.literal.eightDigit
    );
  }

  override toDOM(view: EditorView): HTMLElement {
    const { literal } = this;
    const swatch = createSpan({ cls: "ps-inline-swatch" });
    swatch.style.backgroundColor = literal.fill;
    const label = t("color.editSwatch");
    swatch.setAttribute("role", "button");
    swatch.setAttribute("aria-label", label);
    swatch.setAttribute("title", label);

    swatch.addEventListener("mousedown", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    swatch.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const from = this.pos;
      view.focus();
      openColorMenu({
        app: this.app,
        view,
        pos: from,
        replaceRange: { from, to: from + literal.length },
        initialColor: literal.hex.toUpperCase(),
        currentAlpha: literal.alpha,
        eightDigit: literal.eightDigit,
        showManualHash: false,
      });
    });
    return swatch;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

function addLineDecorations(
  ranges: Array<Range<Decoration>>,
  text: string,
  base: number,
  app: App,
): void {
  const scan = scanLineComments(text, false);
  for (const [rangeFrom, rangeTo] of scan.codeRanges) {
    const slice = text.slice(rangeFrom, rangeTo);
    for (const literal of findColorLiterals(slice)) {
      const pos = base + rangeFrom + literal.index;
      ranges.push(
        Decoration.widget({
          widget: new ColorSwatchWidget(literal, pos, app),
          side: -1,
        }).range(pos),
      );
    }
  }
}

function buildFenceDecorations(view: EditorView, app: App): DecorationSet {
  const doc = view.state.doc;
  const ranges: Array<Range<Decoration>> = [];
  const seen = new Set<number>();

  for (const fence of getCachedPumlFences(doc)) {
    if (fence.contentStartLine > fence.contentEndLine) continue;
    const firstContent = fence.contentStartLine + 1;
    const lastContent = fence.contentEndLine + 1;

    for (const visible of view.visibleRanges) {
      const firstVisible = doc.lineAt(visible.from).number;
      const lastVisible = doc.lineAt(visible.to).number;
      const fromLine = Math.max(firstContent, firstVisible);
      const toLine = Math.min(lastContent, lastVisible);

      for (let lineNo = fromLine; lineNo <= toLine; lineNo++) {
        if (seen.has(lineNo)) continue;
        seen.add(lineNo);
        const line = doc.line(lineNo);
        const { prefix, rest } = stripQuotePrefix(line.text, fence.quoteDepth);
        addLineDecorations(ranges, rest, line.from + prefix.length, app);
      }
    }
  }

  return Decoration.set(ranges, true);
}

function buildDocumentDecorations(view: EditorView, app: App): DecorationSet {
  const doc = view.state.doc;
  const ranges: Array<Range<Decoration>> = [];
  const seen = new Set<number>();

  for (const visible of view.visibleRanges) {
    const first = doc.lineAt(visible.from).number;
    const last = doc.lineAt(visible.to).number;
    for (let lineNo = first; lineNo <= last; lineNo++) {
      if (seen.has(lineNo)) continue;
      seen.add(lineNo);
      const line = doc.line(lineNo);
      addLineDecorations(ranges, line.text, line.from, app);
    }
  }

  return Decoration.set(ranges, true);
}

function swatchPlugin(build: (view: EditorView) => DecorationSet): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = build(view);
      }

      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = build(update.view);
        }
      }
    },
    {
      decorations: (value) => value.decorations,
    },
  );
}

/** Inline color swatches inside ```plantuml fences of Markdown notes. */
export function mdColorSwatches(app: App): Extension {
  return swatchPlugin((view) => buildFenceDecorations(view, app));
}

/** Inline color swatches for the whole `.puml` document. */
export function pumlColorSwatches(app: App): Extension {
  return swatchPlugin((view) => buildDocumentDecorations(view, app));
}
