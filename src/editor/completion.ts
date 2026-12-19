import {
  Completion,
  CompletionContext,
  CompletionResult,
} from "@codemirror/autocomplete";
import type { EditorView } from "@codemirror/view";
import type { App } from "obsidian";
import {
  ARROWS,
  DIRECTIVES,
  KEYWORDS,
  KEYWORD_INFO,
  PRAGMA_VALUES,
  SKINPARAM_KEYS,
  SKINPARAM_VALUES,
  SPECIAL_KEYWORDS,
  STDLIB_INCLUDES,
  isColorSkinparam,
  keywordsForKind,
} from "../analysis/plantuml-catalog";
import { findThemes } from "../analysis/plantuml-themes";
import {
  isSupportedStdlib,
  stdlibTargetLib,
} from "../stdlib/data";
import { extractSymbols, PlantUmlSymbol, SymbolKind } from "../analysis/symbols";
import {
  DIAGRAM_TEMPLATES,
  classifyPlantUml,
  type DiagramTemplate,
} from "../templates";
import {
  arrowDetail,
  directiveDetail,
  getLocale,
  keywordDetail,
  pragmaDetail,
  skinparamDetail,
  symbolKindLabel,
  t,
  templateLabel,
} from "../i18n";
import {
  FloatingMenuItem,
  isFilterSessionActive,
  openFloatingMenu,
} from "./floating-menu";
import {
  getCachedPumlFences,
  stripQuotePrefix,
} from "./puml-fence";
import {
  KEYWORD_SNIPPETS,
  keywordSnippet,
  snippetCompletionWithIndent,
} from "./snippets";
import { openColorMenu } from "./color-menu";

const KIND_TO_COMPLETION: Record<SymbolKind, string> = {
  participant: "variable",
  actor: "variable",
  boundary: "variable",
  control: "variable",
  entity: "type",
  database: "type",
  collections: "variable",
  queue: "variable",
  class: "class",
  abstract: "class",
  interface: "interface",
  enum: "enum",
  struct: "class",
  annotation: "class",
  exception: "class",
  metaclass: "class",
  stereotype: "class",
  usecase: "class",
  component: "class",
  node: "namespace",
  artifact: "property",
  cloud: "namespace",
  folder: "namespace",
  frame: "namespace",
  storage: "type",
  card: "class",
  agent: "class",
  rectangle: "namespace",
  file: "property",
  stack: "type",
  package: "namespace",
  namespace: "namespace",
  state: "enum",
  object: "class",
  map: "type",
  member: "property",
  define: "constant",
  lane: "namespace",
};

type NamedCompletion = Completion & { name?: string };

export function notePositionItems(): FloatingMenuItem[] {
  const detail = t("completion.notePosition");
  const multiName = t("completion.noteMultiLine");
  const single = (label: string, snippet: string): FloatingMenuItem => ({
    label,
    insert: label,
    detail,
    snippet,
  });
  const multi = (label: string, snippet: string): FloatingMenuItem => ({
    label,
    insert: label,
    name: multiName,
    detail,
    snippet,
  });
  return [
    single("left of", "left of ${1:A}: ${2:text}"),
    multi("left of", "left of ${1:A}\n  ${2:text}\nend note"),
    single("right of", "right of ${1:A}: ${2:text}"),
    multi("right of", "right of ${1:A}\n  ${2:text}\nend note"),
    single("over", "over ${1:A}: ${2:text}"),
    multi("over", "over ${1:A}\n  ${2:text}\nend note"),
    single("top of", "top of ${1:A}: ${2:text}"),
    multi("top of", "top of ${1:A}\n  ${2:text}\nend note"),
    single("bottom of", "bottom of ${1:A}: ${2:text}"),
    multi("bottom of", "bottom of ${1:A}\n  ${2:text}\nend note"),
  ];
}

export function skinparamValueItems(
  key: string,
  app?: App,
): FloatingMenuItem[] {
  const detail = t("completion.skinparamValue");
  const values = SKINPARAM_VALUES[key];
  if (values) {
    return values.map((value) => ({ label: value, insert: value, detail }));
  }
  if (isColorSkinparam(key) && app) {
    return [
      {
        label: t("completion.colorPickerItem"),
        insert: "",
        detail: t("completion.colorDetail"),
        run: (view, pos) => {
          openColorMenu({ app, view, pos, showManualHash: false });
        },
      },
    ];
  }
  return [];
}

export function skinparamKeyItems(app?: App): FloatingMenuItem[] {
  return SKINPARAM_KEYS.map((key) => {
    const item: FloatingMenuItem = {
      label: key,
      insert: `${key} `,
      detail: skinparamDetail(key),
    };
    const values = skinparamValueItems(key, app);
    if (values.length > 0) item.values = values;
    return item;
  });
}

export function themeMenuItems(): FloatingMenuItem[] {
  return findThemes("").map((theme) => ({
    label: theme.name,
    insert: theme.name,
    name: theme.displayName,
    detail: t("completion.themeDetail"),
  }));
}

export function stdlibIncludeItems(): FloatingMenuItem[] {
  const zh = getLocale() === "zh-cn";
  return STDLIB_INCLUDES.map((item) => {
    const supported = isSupportedStdlib(stdlibTargetLib(item.path));
    return {
      label: item.path,
      insert: item.path,
      name: zh ? item.zh : item.en,
      detail: supported
        ? t("completion.includeC4")
        : t("completion.includeStdlib"),
    };
  });
}

export function pragmaItems(): FloatingMenuItem[] {
  return PRAGMA_VALUES.map((item) => ({
    label: item.value,
    insert: item.value,
    name: pragmaDetail(item.value),
    detail: t("completion.pragmaValue"),
  }));
}

function insertTextAndOpen(
  view: EditorView,
  pos: number,
  text: string,
  items: FloatingMenuItem[],
): void {
  view.dispatch({
    changes: { from: pos, insert: text },
    selection: { anchor: pos + text.length },
  });
  view.focus();
  openFloatingMenu(view, pos + text.length, items, {
    tabApplies: true,
    filterable: true,
  });
}

/** Inserts `note ` at the cursor and offers the placement candidates. */
export function insertNoteMenu(view: EditorView, pos: number): void {
  insertTextAndOpen(view, pos, "note ", notePositionItems());
}

export function insertSkinparamMenu(
  view: EditorView,
  pos: number,
  app?: App,
): void {
  insertTextAndOpen(view, pos, "skinparam ", skinparamKeyItems(app));
}

export function insertThemeMenu(view: EditorView, pos: number): void {
  insertTextAndOpen(view, pos, "!theme ", themeMenuItems());
}

export function insertIncludeMenu(view: EditorView, pos: number): void {
  insertTextAndOpen(view, pos, "!include ", stdlibIncludeItems());
}

export function insertPragmaMenu(view: EditorView, pos: number): void {
  insertTextAndOpen(view, pos, "!pragma ", pragmaItems());
}

function keywordMenuItem(
  keyword: string,
  app?: App,
  kind?: string,
): FloatingMenuItem {
  const base: FloatingMenuItem = {
    label: keyword,
    insert: keyword,
    detail: keywordDetail(keyword),
  };
  switch (keyword) {
    case "note":
      return { ...base, run: (view, pos) => insertNoteMenu(view, pos) };
    case "skinparam":
      return { ...base, run: (view, pos) => insertSkinparamMenu(view, pos, app) };
    default: {
      const snippet = keywordSnippet(keyword, kind);
      return snippet ? { ...base, snippet } : base;
    }
  }
}

const DIVIDER_SNIPPET = "== ${1:Text} ==";

/** Sequence diagram divider (`== text ==`) as a floating-menu item. */
export function dividerMenuItem(): FloatingMenuItem {
  return {
    label: "==",
    insert: "==",
    detail: t("completion.divider"),
    snippet: DIVIDER_SNIPPET,
  };
}

function dividerCompletion(): Completion {
  const base: Completion = {
    label: "==",
    type: "keyword",
    detail: t("completion.divider"),
  };
  return snippetCompletionWithIndent(DIVIDER_SNIPPET, base);
}

function directiveMenuItem(directive: string, app?: App): FloatingMenuItem {
  const base: FloatingMenuItem = {
    label: directive,
    insert: directive,
    detail: directiveDetail(directive),
  };
  switch (directive) {
    case "!theme":
      return { ...base, run: (view, pos) => insertThemeMenu(view, pos) };
    case "!include":
      return { ...base, run: (view, pos) => insertIncludeMenu(view, pos) };
    case "!pragma":
      return { ...base, run: (view, pos) => insertPragmaMenu(view, pos) };
    default: {
      const snippet = KEYWORD_SNIPPETS[directive];
      return snippet ? { ...base, snippet } : base;
    }
  }
}

function templateBlockText(template: DiagramTemplate): string {
  return `${template.start}\n${template.body}\n${template.end}`;
}

/**
 * Code-area floating menu items for Markdown notes (four-key trigger):
 * symbols → keywords → directives → arrows → templates (at line start).
 */
export function floatingCodeItems(
  view: EditorView,
  pos: number,
  app?: App,
): FloatingMenuItem[] {
  const doc = view.state.doc;
  const fence = getCachedPumlFences(doc).find(
    (item) => pos >= item.contentFrom && pos <= item.contentTo,
  );
  if (!fence) return [];

  const line = doc.lineAt(pos);
  const { prefix } = stripQuotePrefix(line.text, fence.quoteDepth);
  const atLineStart = line.text.slice(prefix.length, pos - line.from).trim() === "";

  const lines: string[] = [];
  for (let i = fence.contentStartLine; i <= fence.contentEndLine; i++) {
    lines.push(stripQuotePrefix(doc.line(i + 1).text, fence.quoteDepth).rest);
  }
  const fenceCode = lines.join("\n");
  const kind = classifyPlantUml(fenceCode);

  const items: FloatingMenuItem[] = [];
  const keywordNames = new Set([...KEYWORDS, ...DIRECTIVES]);
  const seen = new Set<string>();
  for (const symbol of extractSymbols(fenceCode)) {
    if (symbol.kind === "member") continue;
    if (seen.has(symbol.name) || keywordNames.has(symbol.name)) continue;
    seen.add(symbol.name);
    items.push({
      label: symbol.name,
      insert: symbol.name,
      name: symbol.label,
      detail: t("completion.symbolDetail", {
        kind: symbolKindLabel(symbol.kind),
        line: symbol.line,
      }),
    });
  }

  keywordsForKind(kind).forEach((keyword) =>
    items.push(keywordMenuItem(keyword, app, kind)),
  );
  if (kind === "sequence") items.push(dividerMenuItem());
  DIRECTIVES.forEach((directive) => items.push(directiveMenuItem(directive, app)));
  ARROWS.forEach((arrow) => {
    items.push({ label: arrow, insert: arrow, detail: arrowDetail(arrow) });
  });

  // Templates go last so a quick Enter accept picks a word, not a template.
  if (atLineStart) {
    const quote = "> ".repeat(fence.quoteDepth);
    for (const template of DIAGRAM_TEMPLATES) {
      const block = templateBlockText(template);
      const insert =
        fence.quoteDepth > 0
          ? block
              .split("\n")
              .map((line) =>
                line.length > 0 ? `${quote}${line}` : quote.trimEnd(),
              )
              .join("\n")
          : block;
      items.push({
        label: template.start,
        insert,
        name: templateLabel(template),
        detail: t("completion.templateDetail"),
      });
    }
  }

  return items;
}

function specialCompletionOption(
  keyword: string,
  app?: App,
): Completion | null {
  const detail = keywordDetail(keyword);
  const applyWith = (
    text: string,
    items: () => FloatingMenuItem[],
  ): Completion => ({
    label: keyword,
    type: "keyword",
    detail,
    apply: (view, _completion, from, to) => {
      view.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: from + text.length },
      });
      view.focus();
      openFloatingMenu(view, from + text.length, items(), {
        tabApplies: true,
        filterable: true,
      });
    },
  });

  switch (keyword) {
    case "note":
      return applyWith("note ", notePositionItems);
    case "skinparam":
      return applyWith("skinparam ", () => skinparamKeyItems(app));
    case "!theme":
      return applyWith("!theme ", themeMenuItems);
    case "!include":
      return applyWith("!include ", stdlibIncludeItems);
    case "!pragma":
      return applyWith("!pragma ", pragmaItems);
    default:
      return null;
  }
}

function keywordOptions(app: App | undefined, kind: string): Completion[] {
  return keywordsForKind(kind).flatMap((keyword) => {
    if (SPECIAL_KEYWORDS.has(keyword)) {
      const option = specialCompletionOption(keyword, app);
      return option ? [option] : [];
    }
    const base: Completion = {
      label: keyword,
      type: "keyword",
      detail: keywordDetail(keyword),
    };
    const template = keywordSnippet(keyword, kind);
    return [template ? snippetCompletionWithIndent(template, base) : base];
  });
}

function directiveOptions(app?: App): Completion[] {
  return DIRECTIVES.flatMap((directive) => {
    if (SPECIAL_KEYWORDS.has(directive)) {
      const option = specialCompletionOption(directive, app);
      return option ? [option] : [];
    }
    const base: Completion = {
      label: directive,
      type: "keyword",
      detail: directiveDetail(directive),
    };
    const template = KEYWORD_SNIPPETS[directive];
    return [template ? snippetCompletionWithIndent(template, base) : base];
  });
}

function arrowOptions(): Completion[] {
  return ARROWS.map((label) => ({
    label,
    type: "operator",
    detail: arrowDetail(label),
  }));
}

function templateOptions(): NamedCompletion[] {
  return DIAGRAM_TEMPLATES.map((template) => ({
    label: template.start,
    name: templateLabel(template),
    type: "class",
    detail: t("completion.templateDetail"),
    apply: templateBlockText(template),
  }));
}

function symbolOptions(symbols: PlantUmlSymbol[]): Completion[] {
  const keywordNames = new Set([...KEYWORDS, ...DIRECTIVES]);
  const seen = new Set<string>();
  const options: NamedCompletion[] = [];

  for (const symbol of symbols) {
    if (symbol.kind === "member") continue;
    if (seen.has(symbol.name) || keywordNames.has(symbol.name)) continue;
    seen.add(symbol.name);
    options.push({
      label: symbol.name,
      name: symbol.label,
      type: KIND_TO_COMPLETION[symbol.kind],
      detail: t("completion.symbolDetail", {
        kind: symbolKindLabel(symbol.kind),
        line: symbol.line,
      }),
    });
  }

  return options;
}

function nameOptions(
  items: Array<{ label: string; name?: string; value: string }>,
  detail: string,
): NamedCompletion[] {
  return items.map((item) => {
    const option: NamedCompletion = {
      label: item.label,
      type: "constant",
      detail,
      apply: item.value,
    };
    if (item.name) option.name = item.name;
    return option;
  });
}

/**
 * CM6 completion source for the `.puml` view. Context-aware for
 * `!theme` / `skinparam` / `!pragma` / `!include` and falls back to
 * keywords, directives, arrows, symbols and templates.
 */
export function completePlantUml(
  context: CompletionContext,
  symbols: PlantUmlSymbol[] = [],
  app?: App,
): CompletionResult | null {
  // A filterable floating menu (chained flows) already owns the popup.
  if (isFilterSessionActive()) return null;

  const doc = context.state.doc;
  const line = doc.lineAt(context.pos);
  const before = line.text.slice(0, context.pos - line.from);
  const trimmed = before.trimStart();

  if (trimmed.startsWith("'") || trimmed.startsWith("/'")) return null;
  if ((before.match(/"/g) ?? []).length % 2 === 1) return null;

  const themeContext = /^\s*!theme\s+([\w-]*)$/.exec(before);
  if (themeContext) {
    const prefix = themeContext[1];
    return {
      from: context.pos - prefix.length,
      options: nameOptions(
        findThemes(prefix).map((theme) => ({
          label: theme.name,
          name: theme.displayName,
          value: theme.name,
        })),
        t("completion.themeDetail"),
      ),
      validFor: /^[\w-]*$/,
    };
  }

  const pragmaContext = /^\s*!pragma\s+([\w-]*)$/.exec(before);
  if (pragmaContext) {
    const prefix = pragmaContext[1];
    return {
      from: context.pos - prefix.length,
      options: nameOptions(
        PRAGMA_VALUES.map((item) => ({
          label: item.value,
          name: pragmaDetail(item.value),
          value: item.value,
        })),
        t("completion.pragmaValue"),
      ),
      validFor: /^[\w-]*$/,
    };
  }

  const includeContext = /^\s*!include(?:_once|_many)?\s+(\S*)$/.exec(before);
  if (includeContext) {
    const prefix = includeContext[1];
    const zh = getLocale() === "zh-cn";
    const options: NamedCompletion[] = STDLIB_INCLUDES.map((item) => {
      const supported = isSupportedStdlib(stdlibTargetLib(item.path));
      const option: NamedCompletion = {
        label: item.path,
        type: "constant",
        detail: supported
          ? t("completion.includeC4")
          : t("completion.includeStdlib"),
        apply: item.path,
      };
      option.name = zh ? item.zh : item.en;
      return option;
    });
    return {
      from: context.pos - prefix.length,
      options,
      validFor: /^\S*$/,
    };
  }

  const skinparamContext = /^\s*skinparam\s+(\w*)$/.exec(before);
  if (skinparamContext) {
    const prefix = skinparamContext[1];
    return {
      from: context.pos - prefix.length,
      options: SKINPARAM_KEYS.map((key) => ({
        label: key,
        type: "property",
        detail: skinparamDetail(key),
      })),
      validFor: /^\w*$/,
    };
  }

  const skinparamValueContext = /^\s*skinparam\s+(\w+)\s+(\w*)$/.exec(before);
  if (skinparamValueContext) {
    const key = skinparamValueContext[1];
    const prefix = skinparamValueContext[2];
    const values = SKINPARAM_VALUES[key] ?? [];
    if (values.length > 0) {
      return {
        from: context.pos - prefix.length,
        options: values.map((value) => ({
          label: value,
          type: "constant",
          detail: t("completion.skinparamValue"),
        })),
        validFor: /^\w*$/,
      };
    }
    return null;
  }

  const kind = classifyPlantUml(context.state.doc.toString());

  // Typing `=` / `==` alone on a sequence line offers the divider snippet.
  const dividerMatch = /=+$/.exec(before);
  if (
    kind === "sequence" &&
    dividerMatch &&
    before.trim() === dividerMatch[0]
  ) {
    return {
      from: context.pos - dividerMatch[0].length,
      options: [dividerCompletion()],
      validFor: /^=*$/,
    };
  }

  const word = context.matchBefore(/[@!]?[\w<>|.*#+^{}~=-]*/);
  if (!word) return null;
  if (word.from === word.to && !context.explicit) return null;

  const atLineStart = before.trim() === "";
  const isDirectiveWord = word.text.startsWith("!");

  if (isDirectiveWord) {
    return {
      from: word.from,
      options: directiveOptions(app),
      validFor: /^[@!]?[\w<>|.*#+^{}~=-]*$/,
    };
  }

  const options = [
    ...keywordOptions(app, kind),
    ...(kind === "sequence" ? [dividerCompletion()] : []),
    ...arrowOptions(),
    ...symbolOptions(symbols),
    ...(atLineStart ? templateOptions() : []),
  ];

  return {
    from: word.from,
    options,
    validFor: /^[@!]?[\w<>|.*#+^{}~=-]*$/,
  };
}

/** Completion source that resolves symbols lazily on each trigger. */
export function createPlantUmlCompletionSource(
  getSymbols: () => PlantUmlSymbol[],
  app?: App,
) {
  return (context: CompletionContext): CompletionResult | null =>
    completePlantUml(context, getSymbols(), app);
}

/** Keywords export for reuse (tests / helpers). */
export const PLANTUML_KEYWORDS = KEYWORDS;
export const PLANTUML_KEYWORD_INFO = KEYWORD_INFO;
