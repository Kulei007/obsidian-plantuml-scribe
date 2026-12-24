import {
  Editor,
  EditorPosition,
  EditorSuggest,
  EditorSuggestContext,
  EditorSuggestTriggerInfo,
  TFile,
} from "obsidian";
import {
  DIAGRAM_TEMPLATES,
  classifyPlantUml,
} from "../templates";
import { extractSymbols } from "../analysis/symbols";
import {
  ARROWS,
  DIRECTIVES,
  KEYWORDS,
  PRAGMA_VALUES,
  SKINPARAM_BLOCK_KEYS,
  SKINPARAM_KEYS,
  STDLIB_INCLUDES,
  isKnownSkinparamKey,
  isStyleKeyword,
  isStyleSelector,
  keywordsForKind,
  pragmaValuesFor,
  skinparamValuesFor,
  styleCandidatesFor,
  styleValuesFor,
} from "../analysis/plantuml-catalog";
import {
  getPlantUmlBlockContext,
  type PlantUmlBlockContext,
} from "../analysis/plantuml-context";
import { findThemes } from "../analysis/plantuml-themes";
import { isSupportedStdlib, stdlibTargetLib } from "../stdlib/data";
import {
  isArrowQuery,
  matchTrailingArrowToken,
} from "./arrow-input";
import {
  canonicalQuotePrefix,
  FenceLines,
  scanPumlFences,
  stripQuotePrefix,
} from "./puml-fence";
import {
  notePositionItems,
  pragmaItems,
  pragmaValueItems,
  refPositionItems,
  skinparamKeyItems,
  stdlibIncludeItems,
  styleKeywordItems,
  styleValueItems,
  themeMenuItems,
} from "./completion";
import {
  isFilterSessionActive,
  isInsertGuardActive,
  openFloatingMenu,
} from "./floating-menu";
import {
  getLastFocusedView,
  KEYWORD_SNIPPETS,
  keywordSnippet,
  parseSnippetTemplate,
  setActiveSnippet,
  snippetPositions,
  styleSelectorSnippet,
  withLineAffinity,
} from "./snippets";
import {
  arrowDetail,
  directiveDetail,
  getLocale,
  keywordDetail,
  pragmaDetail,
  skinparamDetail,
  styleDetail,
  symbolKindLabel,
  t,
  templateLabel,
} from "../i18n";
import type PlantUmlScribePlugin from "../main";

export interface PlantUmlSuggestion {
  label: string;
  name?: string;
  detail?: string;
  apply?: string;
  /** VSCode-style snippet template with `${n:text}` placeholders. */
  snippet?: string;
  matchText: string;
  priority: number;
  order: number;
}

type SuggestionCategory =
  | "general"
  | "theme"
  | "pragma"
  | "pragmaValue"
  | "include"
  | "skinparamKey"
  | "skinparamValue"
  | "skinparamBlockKey"
  | "skinparamBlockValue"
  | "styleKeyword"
  | "styleValue";

const TRIGGER_WORD_RE = /([\p{L}_@!<][\p{L}\p{N}_/<>.-]*)$/u;
const FENCE_CACHE_TTL_MS = 1000;

const KIND_PRIORITY: Record<string, number> = {
  participant: 10,
  actor: 10,
  class: 10,
  state: 10,
  component: 10,
  usecase: 10,
  node: 12,
  database: 12,
  define: 14,
};

/**
 * Suggestion popup inside ```plantuml fences in Markdown notes.
 * Obsidian does not consume CodeMirror `languageData` autocomplete sources,
 * so completion is implemented through the public EditorSuggest API, which
 * works in both Live Preview and Source mode.
 */
export class PlantUmlEditorSuggest extends EditorSuggest<PlantUmlSuggestion> {
  private fenceCache: {
    path: string;
    lineCount: number;
    stamp: number;
    fences: FenceLines[];
  } | null = null;

  constructor(private readonly plugin: PlantUmlScribePlugin) {
    super(plugin.app);
    this.limit = 50;
  }

  override onTrigger(
    cursor: EditorPosition,
    editor: Editor,
    file: TFile | null,
  ): EditorSuggestTriggerInfo | null {
    if (!this.plugin.settings.mdCompletionEnabled) return null;
    if (!file) return null;
    // Suppress the popup right after a floating-menu selection completed a word.
    if (isInsertGuardActive()) return null;
    // A filterable floating menu owns completion while it is open/filtering;
    // avoid a second stacked suggestion popup.
    if (isFilterSessionActive()) return null;

    const before = editor.getLine(cursor.line).slice(0, cursor.ch);
    const trimmed = before.trimStart();
    if (trimmed.startsWith("'") || trimmed.startsWith("/'")) return null;
    if (!this.findEnclosingFence(editor, file, cursor.line)) return null;

    // Typing `=` / `==` alone on a sequence line offers the divider snippet.
    const dividerMatch = /^([ \t]*)(=+)$/.exec(before);
    if (dividerMatch) {
      if (this.getFenceKind(editor, file, cursor.line) !== "sequence") {
        return null;
      }
      return {
        start: {
          line: cursor.line,
          ch: cursor.ch - dividerMatch[2].length,
        },
        end: cursor,
        query: dividerMatch[2],
      };
    }

    // Skip label/string areas where word completion is noise.
    if ((before.match(/"/g) ?? []).length % 2 === 1) return null;

    // Typing arrow characters (`->`, `-->`, `<--`, `..>`, `o->`, …) filters
    // the arrow candidates instead of closing the popup.
    const arrowToken = matchTrailingArrowToken(before);
    if (arrowToken) {
      return {
        start: { line: cursor.line, ch: cursor.ch - arrowToken.length },
        end: cursor,
        query: arrowToken,
      };
    }

    const match = TRIGGER_WORD_RE.exec(before);
    if (!match) return null;

    const word = match[1];
    return {
      start: { line: cursor.line, ch: cursor.ch - word.length },
      end: cursor,
      query: word,
    };
  }

  private lineBeforeWord(context: EditorSuggestContext): string {
    const lineText = context.editor.getLine(context.start.line) ?? "";
    return lineText
      .slice(0, context.start.ch)
      .replace(/^(?:[ \t]*>[ \t]?)*/, "");
  }

  private blockContextFor(
    context: EditorSuggestContext,
  ): PlantUmlBlockContext {
    const fence = this.findEnclosingFence(
      context.editor,
      context.file,
      context.start.line,
    );
    if (!fence) {
      return {
        inStyleBlock: false,
        styleBraceDepth: 0,
        styleSelector: null,
        skinparamBlock: null,
      };
    }
    const lines: string[] = [];
    for (let i = fence.contentStartLine; i < context.start.line; i++) {
      lines.push(
        stripQuotePrefix(context.editor.getLine(i), fence.quoteDepth).rest,
      );
    }
    return getPlantUmlBlockContext(lines, lines.length);
  }

  private categoryFor(context: EditorSuggestContext): SuggestionCategory {
    const beforeWord = this.lineBeforeWord(context);
    const blockCtx = this.blockContextFor(context);
    if (blockCtx.inStyleBlock) {
      const styleValue = /^\s*([A-Za-z][\w-]*)\s+$/.exec(beforeWord);
      if (styleValue && styleValuesFor(styleValue[1]).length > 0) {
        return "styleValue";
      }
      return "styleKeyword";
    }
    if (/^\s*!theme\s+$/i.test(beforeWord)) return "theme";
    if (/^\s*!pragma\s+$/i.test(beforeWord)) return "pragma";
    const pragmaValue = /^\s*!pragma\s+([\w-]+)\s+$/i.exec(beforeWord);
    if (pragmaValue && pragmaValuesFor(pragmaValue[1]).length > 0) {
      return "pragmaValue";
    }
    if (/^\s*!include(?:_once|_many)?\s+$/i.test(beforeWord)) return "include";
    if (/^\s*skinparam\s+$/i.test(beforeWord)) return "skinparamKey";
    if (/^\s*skinparam\s+\w+\s+$/i.test(beforeWord)) return "skinparamValue";
    if (blockCtx.skinparamBlock !== null) {
      const blockValue = /^\s*([A-Za-z][\w-]*)\s+$/.exec(beforeWord);
      if (
        blockValue &&
        (isKnownSkinparamKey(blockValue[1]) ||
          isStyleKeyword(blockValue[1]))
      ) {
        return "skinparamBlockValue";
      }
      if (/^\s*$/.test(beforeWord)) return "skinparamBlockKey";
    }
    return "general";
  }

  private rank(
    candidates: PlantUmlSuggestion[],
    query: string,
  ): PlantUmlSuggestion[] {
    const lower = query.toLowerCase();
    return candidates
      .map((candidate) => ({
        candidate,
        score:
          candidate.label.toLowerCase().startsWith(lower) ||
          candidate.matchText.startsWith(lower)
            ? 0
            : 1,
      }))
      .filter(
        ({ candidate, score }) =>
          score === 0 || candidate.matchText.includes(lower),
      )
      .sort(
        (a, b) =>
          a.score - b.score ||
          a.candidate.priority - b.candidate.priority ||
          a.candidate.order - b.candidate.order,
      )
      .map(({ candidate }) => candidate)
      .slice(0, this.limit);
  }

  override getSuggestions(context: EditorSuggestContext): PlantUmlSuggestion[] {
    const category = this.categoryFor(context);

    if (/^=+$/.test(context.query)) {
      const kind = this.getFenceKind(
        context.editor,
        context.file,
        context.start.line,
      );
      if (kind === "sequence") {
        return [
          {
            label: "==",
            detail: t("completion.divider"),
            snippet: "== ${1:Text} ==",
            matchText: "==",
            priority: 0,
            order: 0,
          },
        ];
      }
      return [];
    }

    if (isArrowQuery(context.query)) {
      return this.rank(
        ARROWS.map((arrow, index) => ({
          label: arrow,
          detail: arrowDetail(arrow),
          matchText: arrow,
          priority: 0,
          order: index,
        })),
        context.query,
      );
    }

    if (category === "theme") {
      return findThemes(context.query).map((theme, index) => ({
        label: theme.name,
        name: theme.displayName,
        detail: t("completion.themeDetail"),
        matchText: `${theme.name} ${theme.displayName}`.toLowerCase(),
        priority: 0,
        order: index,
      }));
    }

    if (category === "pragma") {
      return this.rank(
        PRAGMA_VALUES.map((item, index) => ({
          label: item.value,
          name: pragmaDetail(item.value),
          detail: t("completion.pragmaValue"),
          matchText: item.value.toLowerCase(),
          priority: 0,
          order: index,
        })),
        context.query,
      );
    }

    if (category === "pragmaValue") {
      const beforeWord = this.lineBeforeWord(context);
      const nameMatch = /^\s*!pragma\s+([\w-]+)\s+$/i.exec(beforeWord);
      const values = nameMatch ? pragmaValuesFor(nameMatch[1]) : [];
      return this.rank(
        values.map((value, index) => ({
          label: value,
          detail: t("completion.pragmaValue"),
          matchText: value.toLowerCase(),
          priority: 0,
          order: index,
        })),
        context.query,
      );
    }

    if (category === "include") {
      const zh = getLocale() === "zh-cn";
      return this.rank(
        STDLIB_INCLUDES.map((item, index) => {
          const supported = isSupportedStdlib(stdlibTargetLib(item.path));
          return {
            label: item.path,
            name: zh ? item.zh : item.en,
            detail: supported
              ? t("completion.includeC4")
              : t("completion.includeStdlib"),
            matchText: item.path.toLowerCase(),
            priority: supported ? 0 : 5,
            order: index,
          };
        }),
        context.query,
      );
    }

    if (category === "skinparamKey") {
      return this.rank(
        SKINPARAM_KEYS.map((key, index) => ({
          label: key,
          detail: skinparamDetail(key),
          matchText: key.toLowerCase(),
          priority: 0,
          order: index,
        })),
        context.query,
      );
    }

    if (category === "skinparamValue" || category === "skinparamBlockValue") {
      const beforeWord = this.lineBeforeWord(context);
      const keyMatch = (
        category === "skinparamBlockValue"
          ? /^\s*([A-Za-z][\w-]*)\s+$/
          : /^\s*skinparam\s+(\w+)\s+$/i
      ).exec(beforeWord);
      const key = keyMatch?.[1] ?? "";
      const values = skinparamValuesFor(key);
      return this.rank(
        values.map((value, index) => ({
          label: value,
          detail: t("completion.skinparamValue"),
          matchText: value.toLowerCase(),
          priority: 0,
          order: index,
        })),
        context.query,
      );
    }

    if (category === "skinparamBlockKey") {
      return this.rank(
        SKINPARAM_BLOCK_KEYS.map((key, index) => ({
          label: key,
          detail: skinparamDetail(key),
          matchText: key.toLowerCase(),
          priority: 0,
          order: index,
        })),
        context.query,
      );
    }

    if (category === "styleValue") {
      const beforeWord = this.lineBeforeWord(context);
      const keyMatch = /^\s*([A-Za-z][\w-]*)\s+$/.exec(beforeWord);
      const values = keyMatch ? styleValuesFor(keyMatch[1]) : [];
      return this.rank(
        values.map((value, index) => ({
          label: value,
          detail: t("completion.skinparamValue"),
          matchText: value.toLowerCase(),
          priority: 0,
          order: index,
        })),
        context.query,
      );
    }

    if (category === "styleKeyword") {
      const blockCtx = this.blockContextFor(context);
      const candidates = styleCandidatesFor(blockCtx.styleSelector);
      const preferProperties = blockCtx.styleSelector !== null;
      const selectors: PlantUmlSuggestion[] = candidates.selectors.map(
        (key, index) => ({
          label: key,
          detail: styleDetail(key),
          snippet: styleSelectorSnippet(key),
          matchText: key.toLowerCase(),
          priority: preferProperties ? 1 : 0,
          order: index,
        }),
      );
      const properties: PlantUmlSuggestion[] = candidates.properties.map(
        (key, index) => ({
          label: key,
          detail: styleDetail(key),
          matchText: key.toLowerCase(),
          priority: preferProperties ? 0 : 1,
          order: index,
        }),
      );
      return this.rank([...selectors, ...properties], context.query);
    }

    const before = this.lineBeforeWord(context);
    const atLineStart = before.trim() === "";

    const candidates: PlantUmlSuggestion[] = [];

    if (atLineStart) {
      DIAGRAM_TEMPLATES.forEach((template, index) => {
        const label = templateLabel(template);
        candidates.push({
          label: template.start,
          name: label,
          detail: t("completion.templateDetail"),
          apply: `${template.start}\n${template.body}\n${template.end}`,
          matchText: `${label} ${template.label} ${template.start}`.toLowerCase(),
          priority: 30,
          order: index,
        });
      });
    }

    const fenceCode =
      this.getFenceCode(context.editor, context.file, context.start.line) ?? "";
    const kind = classifyPlantUml(fenceCode);
    const symbols = fenceCode ? extractSymbols(fenceCode) : [];
    const keywordNames = new Set([...KEYWORDS, ...DIRECTIVES]);
    const seen = new Set<string>();

    symbols.forEach((symbol, index) => {
      if (symbol.kind === "member") return;
      if (seen.has(symbol.name) || keywordNames.has(symbol.name)) return;
      seen.add(symbol.name);
      candidates.push({
        label: symbol.name,
        name: symbol.label,
        detail: t("completion.symbolDetail", {
          kind: symbolKindLabel(symbol.kind),
          line: symbol.line,
        }),
        matchText: symbol.name.toLowerCase(),
        priority: KIND_PRIORITY[symbol.kind] ?? 20,
        order: index,
      });
    });

    if (context.query.startsWith("!")) {
      DIRECTIVES.forEach((directive, index) => {
        candidates.push({
          label: directive,
          detail: directiveDetail(directive),
          snippet: KEYWORD_SNIPPETS[directive],
          matchText: directive.toLowerCase(),
          priority: 40,
          order: index,
        });
      });
    } else {
      keywordsForKind(kind).forEach((keyword, index) => {
        candidates.push({
          label: keyword,
          detail: keywordDetail(keyword),
          snippet: keywordSnippet(keyword, kind),
          matchText: keyword.toLowerCase(),
          priority: 50,
          order: index,
        });
      });
    }

    return this.rank(candidates, context.query);
  }

  override renderSuggestion(value: PlantUmlSuggestion, el: HTMLElement): void {
    el.addClass("ps-suggest");
    const row = el.createDiv({ cls: "ps-suggest-row" });
    row.createSpan({ cls: "ps-suggest-label", text: value.label });
    if (value.name) {
      row.createSpan({ cls: "ps-suggest-name", text: value.name });
    }
    if (value.detail) {
      el.createDiv({ cls: "ps-suggest-type", text: value.detail });
    }
  }

  override selectSuggestion(
    value: PlantUmlSuggestion,
    _evt: MouseEvent | KeyboardEvent,
  ): void {
    const context = this.context;
    if (!context) return;

    const category = this.categoryFor(context);
    if (
      category !== "general" &&
      category !== "styleKeyword" &&
      category !== "pragma"
    ) {
      context.editor.replaceRange(value.label, context.start, context.end);
      return;
    }

    let insert = value.apply ?? value.label;

    if (insert.includes("\n")) {
      const fence = this.findEnclosingFence(
        context.editor,
        context.file,
        context.start.line,
      );
      const depth = fence?.quoteDepth ?? 0;
      if (depth > 0) {
        const prefix = canonicalQuotePrefix(depth);
        insert = insert
          .split("\n")
          .map((line) =>
            line.length > 0 ? `${prefix}${line}` : prefix.trimEnd(),
          )
          .join("\n");
      }
    }

    const view = getLastFocusedView();
    const caretAfter = (text: string) => {
      context.editor.replaceRange(text, context.start, context.end);
      const caret = {
        line: context.start.line,
        ch: context.start.ch + text.length,
      };
      context.editor.setSelection(caret, caret);
      if (!view) return null;
      const line = view.state.doc.line(
        Math.min(caret.line + 1, view.state.doc.lines),
      );
      return line.from + caret.ch;
    };

    // Word-chained keyword flows (the Markdown side drives them through the
    // editor API + the plugin's floating menus).
    if (category === "pragma") {
      const pos = caretAfter(`${value.label} `);
      if (pos !== null) {
        const items = pragmaValueItems(value.label);
        if (items.length > 0) {
          openFloatingMenu(view!, pos, items, {
            tabApplies: true,
            filterable: true,
          });
        }
      }
      return;
    }
    if (category === "styleKeyword") {
      if (value.snippet) {
        const lineText = context.editor.getLine(context.start.line) ?? "";
        const parsed = parseSnippetTemplate(
          withLineAffinity(value.snippet, lineText),
        );
        context.editor.replaceRange(parsed.text, context.start, context.end);
        const slots = snippetPositions(context.start, parsed);
        setActiveSnippet(slots, view);
        if (slots[0]) {
          const caret = {
            line: slots[0].line,
            ch: slots[0].ch,
          };
          context.editor.setSelection(caret, caret);
          if (view) {
            const docLine = view.state.doc.line(
              Math.min(slots[0].line + 1, view.state.doc.lines),
            );
            const pos = docLine.from + slots[0].ch;
            openFloatingMenu(
              view,
              pos,
              styleKeywordItems(
                this.plugin.app,
                true,
                styleCandidatesFor(value.label),
              ),
              { tabApplies: true, filterable: true },
            );
          }
        }
        return;
      }
      if (isStyleSelector(value.label)) {
        const lineText = context.editor.getLine(context.start.line) ?? "";
        const parsed = parseSnippetTemplate(
          withLineAffinity(styleSelectorSnippet(value.label), lineText),
        );
        context.editor.replaceRange(parsed.text, context.start, context.end);
        return;
      }
      const pos = caretAfter(`${value.label} `);
      if (pos !== null) {
        const items = styleValueItems(value.label, this.plugin.app);
        if (items.length > 0) {
          if (items.length === 1 && items[0].run && items[0].insert === "") {
            items[0].run(view!, pos);
          } else {
            openFloatingMenu(view!, pos, items, { tabApplies: true });
          }
        }
      }
      return;
    }
    if (value.label === "note") {
      const pos = caretAfter("note ");
      if (pos !== null) {
        openFloatingMenu(view!, pos, notePositionItems(), {
          tabApplies: true,
          filterable: true,
        });
      }
      return;
    }
    if (value.label === "ref") {
      const pos = caretAfter("ref ");
      if (pos !== null) {
        openFloatingMenu(view!, pos, refPositionItems(), {
          tabApplies: true,
          filterable: true,
        });
      }
      return;
    }
    if (value.label === "skinparam") {
      const pos = caretAfter("skinparam ");
      if (pos !== null) {
        openFloatingMenu(view!, pos, skinparamKeyItems(this.plugin.app), {
          tabApplies: true,
          filterable: true,
        });
      }
      return;
    }
    if (value.label === "!theme") {
      const pos = caretAfter("!theme ");
      if (pos !== null) {
        openFloatingMenu(view!, pos, themeMenuItems(), {
          tabApplies: true,
          filterable: true,
        });
      }
      return;
    }
    if (value.label === "!include") {
      const pos = caretAfter("!include ");
      if (pos !== null) {
        openFloatingMenu(view!, pos, stdlibIncludeItems(), {
          tabApplies: true,
          filterable: true,
        });
      }
      return;
    }
    if (value.label === "!pragma") {
      const pos = caretAfter("!pragma ");
      if (pos !== null) {
        openFloatingMenu(view!, pos, pragmaItems(), {
          tabApplies: true,
          filterable: true,
        });
      }
      return;
    }

    // Snippets: insert the template with the current line's indentation and
    // select its first placeholder; Tab/Shift-Tab move between placeholders.
    if (value.snippet) {
      const lineText = context.editor.getLine(context.start.line) ?? "";
      const parsed = parseSnippetTemplate(
        withLineAffinity(value.snippet, lineText),
      );
      context.editor.replaceRange(parsed.text, context.start, context.end);
      const slots = snippetPositions(context.start, parsed);
      setActiveSnippet(slots, getLastFocusedView());
      if (slots[0]) {
        context.editor.setSelection(
          { line: slots[0].line, ch: slots[0].ch },
          { line: slots[0].line, ch: slots[0].ch + slots[0].length },
        );
      }
      return;
    }

    context.editor.replaceRange(insert, context.start, context.end);
  }

  private getFences(editor: Editor, file: TFile | null): FenceLines[] {
    const path = file?.path ?? "";
    const lineCount = editor.lineCount();
    const now = Date.now();
    const cached = this.fenceCache;

    if (
      cached &&
      cached.path === path &&
      cached.lineCount === lineCount &&
      now - cached.stamp < FENCE_CACHE_TTL_MS
    ) {
      return cached.fences;
    }

    const lines: string[] = [];
    for (let i = 0; i < lineCount; i++) {
      lines.push(editor.getLine(i));
    }

    const fences = scanPumlFences(lines);
    this.fenceCache = { path, lineCount, stamp: now, fences };
    return fences;
  }

  private findEnclosingFence(
    editor: Editor,
    file: TFile | null,
    line: number,
  ): FenceLines | null {
    return (
      this.getFences(editor, file).find(
        (fence) =>
          line >= fence.contentStartLine && line <= fence.contentEndLine,
      ) ?? null
    );
  }

  private getFenceCode(
    editor: Editor,
    file: TFile | null,
    line: number,
  ): string | null {
    const fence = this.findEnclosingFence(editor, file, line);
    if (!fence) return null;

    const lines: string[] = [];
    for (let i = fence.contentStartLine; i <= fence.contentEndLine; i++) {
      lines.push(stripQuotePrefix(editor.getLine(i), fence.quoteDepth).rest);
    }
    return lines.join("\n");
  }

  private getFenceKind(
    editor: Editor,
    file: TFile | null,
    line: number,
  ): string {
    return classifyPlantUml(this.getFenceCode(editor, file, line) ?? "");
  }
}
