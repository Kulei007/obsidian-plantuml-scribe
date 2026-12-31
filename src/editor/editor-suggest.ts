import {
  Editor,
  EditorPosition,
  EditorSuggest,
  EditorSuggestContext,
  EditorSuggestTriggerInfo,
  TFile,
} from "obsidian";
import { DIAGRAM_TEMPLATES, classifyPlantUml } from "../templates";
import { PlantUmlSymbol } from "../analysis/symbols";
import {
  ARROWS,
  DIRECTIVES,
  KEYWORDS,
  SKINPARAM_BLOCK_KEYS,
  isStyleSelector,
  keywordsForKind,
  styleCandidatesFor,
} from "../analysis/plantuml-catalog";
import {
  getPlantUmlBlockContext,
  isInBlockCommentBefore,
  type PlantUmlBlockContext,
} from "../analysis/plantuml-context";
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
  floatingNotePositionItems,
  notePositionItems,
  pragmaItems,
  pragmaValueItems,
  refPositionItems,
  skinparamKeyItems,
  skinparamValueItems,
  stdlibIncludeItems,
  styleKeywordItems,
  styleValueItems,
  themeMenuItems,
  vaultFilePaths,
} from "./completion";
import {
  isFilterSessionActive,
  isInsertGuardActive,
  type FloatingMenuItem,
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
  keywordDetail,
  skinparamDetail,
  styleDetail,
  symbolKindLabel,
  t,
  templateLabel,
} from "../i18n";
import {
  HIDE_TAG_TAILS,
  HIDE_TARGETS,
  localIncludeCandidates,
  localThemeDirCandidates,
  rankCandidates,
  resolveCompletionQuery,
  type CompletionQuery,
} from "./completion-core";
import { activityArrowCandidates } from "./activity-syntax";
import { openColorMenu } from "./color-menu";
import { extractCustomStyleClasses } from "../analysis/style-tags";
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
  /** Selecting this entry opens the color picker (no text is inserted). */
  colorPicker?: boolean;
}

const TRIGGER_WORD_RE = /([\p{L}_@!<./][\p{L}\p{N}_/<>.:-]*)$/u;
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
 * works in both Live Preview and Source mode. Context resolution and ranking
 * are shared with the `.puml` CM6 completion source via completion-core.
 */
export class PlantUmlEditorSuggest extends EditorSuggest<PlantUmlSuggestion> {
  private fenceCache: {
    path: string;
    lineCount: number;
    stamp: number;
    fences: FenceLines[];
  } | null = null;
  private symbolCache: { key: string; symbols: PlantUmlSymbol[] } | null = null;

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

    const fence = this.findEnclosingFence(editor, file, cursor.line);
    if (!fence) return null;

    const codeBefore = this.codeBeforeAt(editor, fence, cursor.line, cursor.ch);

    // Typing `=` / `==` alone on a sequence line offers the divider snippet.
    const dividerMatch = /^([ \t]*)(=+)$/.exec(codeBefore);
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

    // Multi-line block comments (`/' … '/`) own no completion: track the state
    // across lines, not just the current line prefix.
    const blockCtx = this.blockContextAt(editor, fence, cursor.line);
    if (
      blockCtx.inBlockComment ||
      isInBlockCommentBefore(codeBefore, blockCtx.inBlockComment)
    ) {
      return null;
    }

    // Skip label/string areas where word completion is noise.
    if ((codeBefore.match(/"/g) ?? []).length % 2 === 1) return null;

    const query = resolveCompletionQuery(codeBefore, blockCtx);

    // Stereotype tags (`<<aaa`) look like the `<<` arrow characters to the
    // arrow matcher, so they must be claimed before arrow filtering.
    if (
      query &&
      (query.category === "stereotypeTag" ||
        query.category === "hideTarget" ||
        query.category === "hideTail" ||
        query.category === "styleClass" ||
        query.category === "activityArrow")
    ) {
      // Obsidian auto-closes `[` with `]` in Markdown editors. When the
      // cursor sits just before that auto-inserted bracket (`-[d|]`), accept
      // the arrow candidate over it so no stray `]` is left behind.
      let end = cursor;
      if (
        query.category === "activityArrow" &&
        !query.prefix.includes("]") &&
        (editor.getLine(cursor.line) ?? "").charAt(cursor.ch) === "]"
      ) {
        end = { line: cursor.line, ch: cursor.ch + 1 };
      }
      return {
        start: { line: cursor.line, ch: cursor.ch - query.prefix.length },
        end,
        query: query.prefix,
      };
    }

    // Typing arrow characters (`->`, `-->`, `<--`, `..>`, `o->`, …) filters
    // the arrow candidates instead of closing the popup.
    const arrowToken = matchTrailingArrowToken(codeBefore);
    if (arrowToken) {
      return {
        start: { line: cursor.line, ch: cursor.ch - arrowToken.length },
        end: cursor,
        query: arrowToken,
      };
    }

    // Contextual completion (skinparam key/value, theme/include paths,
    // members, targets after arrows, …) resolved by the shared core.
    if (query) {
      return {
        start: { line: cursor.line, ch: cursor.ch - query.prefix.length },
        end: cursor,
        query: query.prefix,
      };
    }

    const match = TRIGGER_WORD_RE.exec(codeBefore);
    if (!match) return null;

    const word = match[1];
    return {
      start: { line: cursor.line, ch: cursor.ch - word.length },
      end: cursor,
      query: word,
    };
  }

  /** Text on the cursor line up to `ch`, with the blockquote prefix removed. */
  private codeBeforeAt(
    editor: Editor,
    fence: FenceLines,
    line: number,
    ch: number,
  ): string {
    const text = editor.getLine(line) ?? "";
    const { prefix } = stripQuotePrefix(text, fence.quoteDepth);
    const end = Math.max(prefix.length, Math.min(ch, text.length));
    return text.slice(prefix.length, end);
  }

  /** Enclosing style / skinparam / block-comment state at the start of `line`. */
  private blockContextAt(
    editor: Editor,
    fence: FenceLines,
    line: number,
  ): PlantUmlBlockContext {
    const lines: string[] = [];
    for (let i = fence.contentStartLine; i < line; i++) {
      lines.push(stripQuotePrefix(editor.getLine(i) ?? "", fence.quoteDepth).rest);
    }
    return getPlantUmlBlockContext(lines, lines.length);
  }

  /** Completion query for the text before `context.start` (replaces prefix). */
  private queryAt(context: EditorSuggestContext): CompletionQuery | null {
    const fence = this.findEnclosingFence(
      context.editor,
      context.file,
      context.start.line,
    );
    if (!fence) return null;
    const before = this.codeBeforeAt(
      context.editor,
      fence,
      context.start.line,
      context.start.ch,
    );
    const blockCtx = this.blockContextAt(
      context.editor,
      fence,
      context.start.line,
    );
    return resolveCompletionQuery(before, blockCtx);
  }

  /**
   * Completion query for the text up to the suggestion's `end` (the cursor).
   * Contexts whose prefix includes punctuation (`.aaa` style classes and
   * `<<aaa>>` stereotype tags) only resolve when that punctuation is present.
   */
  private queryAtEnd(context: EditorSuggestContext): CompletionQuery | null {
    const fence = this.findEnclosingFence(
      context.editor,
      context.file,
      context.end.line,
    );
    if (!fence) return null;
    const before = this.codeBeforeAt(
      context.editor,
      fence,
      context.end.line,
      context.end.ch,
    );
    const blockCtx = this.blockContextAt(
      context.editor,
      fence,
      context.end.line,
    );
    return resolveCompletionQuery(before, blockCtx);
  }

  /** Symbols of every PlantUML fence in the note plus local `!include` files. */
  private allSymbols(editor: Editor, file: TFile | null): PlantUmlSymbol[] {
    const fences = this.getFences(editor, file);
    if (fences.length === 0) return [];
    const lines: string[] = [];
    for (let i = 0; i < editor.lineCount(); i++) {
      lines.push(editor.getLine(i) ?? "");
    }
    const parts: string[] = [];
    for (const fence of fences) {
      const code: string[] = [];
      for (let i = fence.contentStartLine; i <= fence.contentEndLine; i++) {
        code.push(stripQuotePrefix(lines[i] ?? "", fence.quoteDepth).rest);
      }
      parts.push(code.join("\n"));
    }
    const combined = parts.join("\n");
    const sourcePath = file?.path ?? "";
    const key = `${sourcePath}|${this.plugin.includeCacheVersion}|${combined}`;
    if (this.symbolCache && this.symbolCache.key === key) {
      return this.symbolCache.symbols;
    }
    const symbols = this.plugin.symbolsForSource(combined, sourcePath);
    this.symbolCache = { key, symbols };
    return symbols;
  }

  /**
   * Custom style classes (`.aaa`) from every PlantUML fence in the note and
   * from locally included files.
   */
  private customStyleClasses(editor: Editor, file: TFile | null): string[] {
    const fences = this.getFences(editor, file);
    if (fences.length === 0) return [];
    const parts: string[] = [];
    for (const fence of fences) {
      const code: string[] = [];
      for (let i = fence.contentStartLine; i <= fence.contentEndLine; i++) {
        code.push(stripQuotePrefix(editor.getLine(i) ?? "", fence.quoteDepth).rest);
      }
      parts.push(code.join("\n"));
    }
    const combined = parts.join("\n");
    return this.plugin.customStyleClassesForSource
      ? this.plugin.customStyleClassesForSource(combined, file?.path ?? "")
      : extractCustomStyleClasses(combined);
  }

  private stereotypeSuggestions(
    context: EditorSuggestContext,
    typed: string,
  ): PlantUmlSuggestion[] {
    const names = this.customStyleClasses(context.editor, context.file);
    const candidates: PlantUmlSuggestion[] = names.map((name, index) => ({
      label: `<<${name}>>`,
      detail: t("completion.stereotypeTag"),
      apply: `<<${name}>>`,
      matchText: `<<${name}>>`.toLowerCase(),
      priority: 0,
      order: index,
    }));
    return rankCandidates(candidates, typed.trim(), this.limit);
  }

  /** Floating-menu item list → ranked EditorSuggest candidates. */
  private menuSuggestions(
    items: FloatingMenuItem[],
    prefix: string,
  ): PlantUmlSuggestion[] {
    const candidates: PlantUmlSuggestion[] = items.map((item, index) => ({
      label: item.label,
      name: item.name,
      detail: item.detail,
      apply: item.label,
      matchText: `${item.label} ${item.name ?? ""}`.toLowerCase(),
      priority: 0,
      order: index,
    }));
    return rankCandidates(candidates, prefix, this.limit);
  }

  /** Value items: enum values are inserted, the color picker opens the picker. */
  private valueSuggestions(
    items: FloatingMenuItem[],
    prefix: string,
  ): PlantUmlSuggestion[] {
    const candidates: PlantUmlSuggestion[] = items.map((item, index) => ({
      label: item.label,
      name: item.name,
      detail: item.detail,
      apply: item.run ? "" : item.label,
      colorPicker: Boolean(item.run),
      matchText: item.label.toLowerCase(),
      priority: 0,
      order: index,
    }));
    return rankCandidates(candidates, prefix, this.limit);
  }

  private suggestionsForQuery(
    query: CompletionQuery,
    typedPrefix: string,
    context: EditorSuggestContext,
  ): PlantUmlSuggestion[] {
    const app = this.plugin.app;
    const sourcePath = context.file?.path ?? "";
    switch (query.category) {
      case "theme":
        return this.menuSuggestions(themeMenuItems(), typedPrefix);
      case "themePath": {
        const items: PlantUmlSuggestion[] = localThemeDirCandidates(
          vaultFilePaths(app),
          sourcePath,
          typedPrefix,
        )
          .slice(0, 40)
          .map((candidate, index) => ({
            label: candidate.label,
            detail: t("completion.themeDirDetail"),
            apply: candidate.label,
            matchText: candidate.label.toLowerCase(),
            priority: 0,
            order: index,
          }));
        return items.slice(0, this.limit);
      }
      case "include": {
        const local: PlantUmlSuggestion[] = localIncludeCandidates(
          vaultFilePaths(app),
          sourcePath,
          typedPrefix,
        )
          .slice(0, 30)
          .map((candidate, index) => ({
            label: candidate.label,
            name: candidate.path,
            detail: t("completion.localFileDetail"),
            apply: candidate.label,
            matchText: candidate.label.toLowerCase(),
            priority: 0,
            order: index,
          }));
        const useStdlib = typedPrefix === "" || typedPrefix.startsWith("<");
        const stdlib = useStdlib
          ? this.menuSuggestions(stdlibIncludeItems(), typedPrefix)
          : [];
        return [...local, ...stdlib].slice(0, this.limit);
      }
      case "pragmaName":
        return this.menuSuggestions(pragmaItems(), typedPrefix);
      case "pragmaValue":
        return this.menuSuggestions(
          pragmaValueItems(query.key ?? ""),
          typedPrefix,
        );
      case "skinparamKey":
        return this.menuSuggestions(skinparamKeyItems(app), typedPrefix);
      case "skinparamValue":
      case "skinparamBlockValue":
        return this.valueSuggestions(
          skinparamValueItems(query.key ?? "", app),
          typedPrefix,
        );
      case "styleValue":
        return this.valueSuggestions(
          styleValueItems(query.key ?? "", app),
          typedPrefix,
        );
      case "skinparamBlockKey": {
        const candidates: PlantUmlSuggestion[] = SKINPARAM_BLOCK_KEYS.map(
          (key, index) => ({
            label: key,
            detail: skinparamDetail(key),
            apply: key,
            matchText: key.toLowerCase(),
            priority: 0,
            order: index,
          }),
        );
        return rankCandidates(candidates, typedPrefix, this.limit);
      }
      case "styleBlockOpener":
        return rankCandidates(
          [
            {
              label: "{",
              detail: t("completion.styleBlock"),
              snippet: "{\n${1}\n}",
              matchText: "{",
              priority: 0,
              order: 0,
            },
          ],
          typedPrefix,
          this.limit,
        );
      case "styleClass": {
        const names = this.customStyleClasses(context.editor, context.file);
        const candidates: PlantUmlSuggestion[] = names.map((name, index) => ({
          label: `.${name}`,
          detail: t("completion.styleClassDetail"),
          matchText: `.${name}`.toLowerCase(),
          priority: 0,
          order: index,
        }));
        const typedClass = /^\.([\p{L}\p{N}_-]+)$/u.exec(typedPrefix);
        const typedName = typedClass ? typedClass[1] : null;
        if (
          typedName !== null &&
          !names.some((name) => name.toLowerCase() === typedName.toLowerCase())
        ) {
          // A brand-new class name still completes to a closed `.name { … }` block.
          candidates.push({
            label: `.${typedName}`,
            detail: t("completion.styleClassNew"),
            matchText: `.${typedName}`.toLowerCase(),
            priority: 1,
            order: names.length,
          });
        }
        return rankCandidates(candidates, typedPrefix, this.limit);
      }
      case "stereotypeTag":
        return this.stereotypeSuggestions(context, typedPrefix);
      case "hideTarget": {
        if (typedPrefix.trim().startsWith("<<")) {
          return this.stereotypeSuggestions(context, typedPrefix);
        }
        const candidates: PlantUmlSuggestion[] = HIDE_TARGETS.map(
          (target, index) => ({
            label: target,
            detail: t("completion.hideTarget"),
            matchText: target.toLowerCase(),
            priority: 0,
            order: index,
          }),
        );
        const lower = typedPrefix.trim().toLowerCase();
        return rankCandidates(candidates, typedPrefix, this.limit).filter(
          (candidate) => candidate.label.toLowerCase() !== lower,
        );
      }
      case "hideTail": {
        const candidates: PlantUmlSuggestion[] = HIDE_TAG_TAILS.map(
          (tail, index) => ({
            label: tail,
            detail: t("completion.hideTail"),
            matchText: tail.toLowerCase(),
            priority: 0,
            order: index,
          }),
        );
        const lower = typedPrefix.trim().toLowerCase();
        return rankCandidates(candidates, typedPrefix, this.limit).filter(
          (candidate) => candidate.label.toLowerCase() !== lower,
        );
      }
      case "styleKeyword": {
        const fence = this.findEnclosingFence(
          context.editor,
          context.file,
          context.start.line,
        );
        const blockCtx = fence
          ? this.blockContextAt(context.editor, fence, context.start.line)
          : {
              inStyleBlock: false,
              styleBraceDepth: 0,
              styleSelector: null,
              skinparamBlock: null,
              inBlockComment: false,
            };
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
        return rankCandidates(
          [...selectors, ...properties],
          typedPrefix,
          this.limit,
        );
      }
      case "member": {
        const symbols = this.allSymbols(context.editor, context.file);
        const wanted = (query.container ?? "").toLowerCase();
        const seen = new Set<string>();
        const candidates: PlantUmlSuggestion[] = [];
        symbols.forEach((symbol, index) => {
          if (symbol.kind !== "member") return;
          if ((symbol.container ?? "").toLowerCase() !== wanted) return;
          if (seen.has(symbol.name)) return;
          seen.add(symbol.name);
          candidates.push({
            label: symbol.name,
            detail: t("completion.symbolDetail", {
              kind: symbolKindLabel(symbol.kind),
              line: symbol.line,
            }),
            matchText: symbol.name.toLowerCase(),
            priority: 0,
            order: index,
          });
        });
        return rankCandidates(candidates, typedPrefix, this.limit);
      }
      case "symbolTarget": {
        const symbols = this.allSymbols(context.editor, context.file);
        const keywordNames = new Set([...KEYWORDS, ...DIRECTIVES]);
        const seen = new Set<string>();
        const seenLabels = new Set<string>();
        const candidates: PlantUmlSuggestion[] = [];
        symbols.forEach((symbol, index) => {
          if (symbol.kind === "member") return;
          if (seen.has(symbol.name) || keywordNames.has(symbol.name)) return;
          seen.add(symbol.name);
          const detail = t("completion.symbolDetail", {
            kind: symbolKindLabel(symbol.kind),
            line: symbol.line,
          });
          candidates.push({
            label: symbol.name,
            name: symbol.label,
            detail,
            apply: symbol.name,
            matchText: `${symbol.name} ${symbol.label ?? ""}`.toLowerCase(),
            priority: KIND_PRIORITY[symbol.kind] ?? 20,
            order: index,
          });
          const display = (symbol.label ?? "").trim();
          if (
            display &&
            display !== symbol.name &&
            !keywordNames.has(display) &&
            !seen.has(display) &&
            !seenLabels.has(display)
          ) {
            seenLabels.add(display);
            candidates.push({
              label: display,
              name: symbol.name,
              detail,
              apply: symbol.name,
              matchText: `${display} ${symbol.name}`.toLowerCase(),
              priority: KIND_PRIORITY[symbol.kind] ?? 20,
              order: index,
            });
          }
        });
        return rankCandidates(candidates, typedPrefix, this.limit);
      }
      case "activityArrow": {
        const candidates: PlantUmlSuggestion[] =
          activityArrowCandidates(typedPrefix).map((label, index) => ({
            label,
            detail: t("completion.activityArrow"),
            apply: label,
            matchText: label.toLowerCase(),
            priority: 0,
            order: index,
          }));
        return rankCandidates(candidates, typedPrefix, this.limit);
      }
      default:
        return [];
    }
  }

  override getSuggestions(context: EditorSuggestContext): PlantUmlSuggestion[] {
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

    // Typed prefixes that include punctuation must be inspected with the
    // punctuation present; `queryAt` starts at `context.start` and would see
    // only the blank text before `.` or `<<`.
    const endQuery = this.queryAtEnd(context);
    if (
      endQuery &&
      (endQuery.category === "styleClass" ||
        endQuery.category === "stereotypeTag" ||
        endQuery.category === "hideTarget" ||
        endQuery.category === "hideTail" ||
        endQuery.category === "activityArrow")
    ) {
      return this.suggestionsForQuery(endQuery, context.query, context);
    }

    if (isArrowQuery(context.query)) {
      return rankCandidates(
        ARROWS.map((arrow, index): PlantUmlSuggestion => ({
          label: arrow,
          detail: arrowDetail(arrow),
          matchText: arrow,
          priority: 0,
          order: index,
        })),
        context.query,
        this.limit,
      );
    }

    // Contextual categories share text resolution with the `.puml` source.
    const baseQuery = this.queryAt(context);
    if (baseQuery) {
      const results = this.suggestionsForQuery(
        baseQuery,
        context.query,
        context,
      );
      if (results.length > 0 || baseQuery.category !== "member") {
        return results;
      }
      // Member position without known members falls back to general completion.
    }

    const lineText = context.editor.getLine(context.start.line) ?? "";
    const fence = this.findEnclosingFence(
      context.editor,
      context.file,
      context.start.line,
    );
    const quotePrefixLength = fence
      ? stripQuotePrefix(lineText, fence.quoteDepth).prefix.length
      : 0;
    const before = lineText
      .slice(quotePrefixLength, Math.max(quotePrefixLength, context.start.ch));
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
    const symbols = fenceCode ? this.allSymbols(context.editor, context.file) : [];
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
        matchText: `${symbol.name} ${symbol.label ?? ""}`.toLowerCase(),
        priority: KIND_PRIORITY[symbol.kind] ?? 20,
        order: index,
      });
      const display = (symbol.label ?? "").trim();
      if (
        display &&
        display !== symbol.name &&
        !keywordNames.has(display) &&
        !seen.has(display)
      ) {
        seen.add(display);
        candidates.push({
          label: display,
          name: symbol.name,
          detail: t("completion.symbolDetail", {
            kind: symbolKindLabel(symbol.kind),
            line: symbol.line,
          }),
          apply: symbol.name,
          matchText: `${display} ${symbol.name}`.toLowerCase(),
          priority: KIND_PRIORITY[symbol.kind] ?? 20,
          order: index,
        });
      }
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

    return rankCandidates(candidates, context.query, this.limit);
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

    const query = this.queryAtEnd(context);
    const category = query?.category ?? "general";
    const view = getLastFocusedView();

    // `<style>` selector + `{`: insert an indented block and put the caret on
    // its inner line, matching the `.puml` popup's brace insertion.
    if (query !== null && category === "styleBlockOpener") {
      const lineText = context.editor.getLine(context.start.line) ?? "";
      const fence = this.findEnclosingFence(
        context.editor,
        context.file,
        context.start.line,
      );
      const quotePrefix = fence
        ? stripQuotePrefix(lineText, fence.quoteDepth).prefix
        : "";
      const baseIndent = /^[ \t]*/.exec(lineText.slice(quotePrefix.length))?.[0] ?? "";
      const innerIndent = `${baseIndent}  `;
      const insert = `{\n${quotePrefix}${innerIndent}\n${quotePrefix}${baseIndent}}`;
      context.editor.replaceRange(insert, context.start, context.end);
      const caret = {
        line: context.start.line + 1,
        ch: quotePrefix.length + innerIndent.length,
      };
      context.editor.setSelection(caret, caret);
      return;
    }

    // Custom style class selector (`.aaa`): insert an indented block with the
    // caret on its inner line, matching `.puml`'s style selector completion.
    if (query !== null && category === "styleClass") {
      const lineText = context.editor.getLine(context.start.line) ?? "";
      const fence = this.findEnclosingFence(
        context.editor,
        context.file,
        context.start.line,
      );
      const quotePrefix = fence
        ? stripQuotePrefix(lineText, fence.quoteDepth).prefix
        : "";
      const baseIndent = /^[ \t]*/.exec(lineText.slice(quotePrefix.length))?.[0] ?? "";
      const innerIndent = `${baseIndent}  `;
      const label = (value.apply ?? value.label).trim();
      const head = `${label} {`;
      const insert = `${head}\n${quotePrefix}${innerIndent}\n${quotePrefix}${baseIndent}}`;
      context.editor.replaceRange(insert, context.start, context.end);
      const caret = {
        line: context.start.line + 1,
        ch: quotePrefix.length + innerIndent.length,
      };
      context.editor.setSelection(caret, caret);
      return;
    }

    // Contextual candidates replace exactly the typed prefix.
    if (
      query !== null &&
      category !== "styleKeyword" &&
      category !== "pragmaName"
    ) {
      const text = value.apply ?? value.label;
      context.editor.replaceRange(text, context.start, context.end);
      if (text.length > 0) {
        const caret = {
          line: context.start.line,
          ch: context.start.ch + text.length,
        };
        context.editor.setSelection(caret, caret);
      }

      if (value.colorPicker) {
        if (!view) return;
        const docLine = view.state.doc.line(
          Math.min(context.start.line + 1, view.state.doc.lines),
        );
        openColorMenu({
          app: this.plugin.app,
          view,
          pos: docLine.from + context.start.ch,
          showManualHash: false,
        });
        // Opening the swatch menu does not edit the document, so the suggest
        // popover would otherwise stay open behind it after picking a color.
        this.close();
        return;
      }

      // Selecting a skinparam key chains into its value candidates (enum
      // values or the color picker), mirroring the `.puml` popup behavior.
      if (category === "skinparamKey" || category === "skinparamBlockKey") {
        const caret = {
          line: context.start.line,
          ch: context.start.ch + text.length,
        };
        context.editor.setSelection(caret, caret);
        context.editor.replaceRange(" ", caret, caret);
        const after = { line: caret.line, ch: caret.ch + 1 };
        context.editor.setSelection(after, after);
        if (view) {
          const items = skinparamValueItems(text, this.plugin.app);
          if (items.length > 0) {
            const docLine = view.state.doc.line(
              Math.min(after.line + 1, view.state.doc.lines),
            );
            const pos = docLine.from + after.ch;
            if (
              items.length === 1 &&
              items[0].run &&
              items[0].insert === ""
            ) {
              items[0].run(view, pos);
            } else {
              openFloatingMenu(view, pos, items, {
                tabApplies: true,
                filterable: true,
              });
            }
          }
        }
      }
      return;
    }

    // Keyword placeholder chaining (`!pragma <name> ` → value menu).
    if (query !== null && category === "pragmaName") {
      const insertText = `${value.apply ?? value.label} `;
      context.editor.replaceRange(insertText, context.start, context.end);
      const caret = {
        line: context.start.line,
        ch: context.start.ch + insertText.length,
      };
      context.editor.setSelection(caret, caret);
      if (view) {
        const docLine = view.state.doc.line(
          Math.min(caret.line + 1, view.state.doc.lines),
        );
        const pos = docLine.from + caret.ch;
        const items = pragmaValueItems(value.apply ?? value.label);
        if (items.length > 0) {
          openFloatingMenu(view, pos, items, {
            tabApplies: true,
            filterable: true,
          });
        }
      }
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
            openFloatingMenu(view!, pos, items, {
              tabApplies: true,
              filterable: true,
            });
          }
        }
      }
      return;
    }

    if (value.label === "note") {
      const kind = this.getFenceKind(
        context.editor,
        context.file,
        context.start.line,
      );
      const pos = caretAfter("note ");
      if (pos !== null) {
        openFloatingMenu(view!, pos, notePositionItems(kind), {
          tabApplies: true,
          filterable: true,
        });
      }
      return;
    }
    if (value.label === "floating note") {
      const pos = caretAfter("floating note");
      if (pos !== null) {
        openFloatingMenu(view!, pos, floatingNotePositionItems(), {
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
