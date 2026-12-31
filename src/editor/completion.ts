import {
  Completion,
  CompletionContext,
  CompletionResult,
  startCompletion,
} from "@codemirror/autocomplete";
import type { EditorView } from "@codemirror/view";
import type { Text } from "@codemirror/state";
import type { App } from "obsidian";
import {
  ARROWS,
  DIRECTIVES,
  KEYWORDS,
  KEYWORD_INFO,
  PRAGMA_VALUES,
  SKINPARAM_BLOCK_KEYS,
  SKINPARAM_KEYS,
  SPECIAL_KEYWORDS,
  STDLIB_INCLUDES,
  STYLE_PROPERTY_INFO,
  STYLE_SELECTOR_INFO,
  isColorSkinparam,
  keywordsForKind,
  pragmaValuesFor,
  skinparamValuesFor,
  styleCandidatesFor,
  styleValuesFor,
} from "../analysis/plantuml-catalog";
import {
  getPlantUmlBlockContext,
  isInBlockCommentBefore,
  type PlantUmlBlockContext,
} from "../analysis/plantuml-context";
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
  styleDetail,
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
  fenceCodeLines,
  getCachedPumlFences,
  stripQuotePrefix,
} from "./puml-fence";
import {
  KEYWORD_SNIPPETS,
  keywordSnippet,
  snippetCompletionWithIndent,
} from "./snippets";
import { openColorMenu } from "./color-menu";
import {
  HIDE_TAG_TAILS,
  HIDE_TARGETS,
  localIncludeCandidates,
  localThemeDirCandidates,
  resolveCompletionQuery,
  type CompletionQuery,
} from "./completion-core";
import { extractCustomStyleClasses } from "../analysis/style-tags";
import {
  ACTIVITY_ARROW_OPTIONS,
  activityArrowCandidates,
} from "./activity-syntax";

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

export function notePositionItems(kind?: string): FloatingMenuItem[] {
  if (kind === "activity") return activityNotePositionItems();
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

/** Activity-diagram note positions: `note left: text` / multi-line blocks. */
export function activityNotePositionItems(): FloatingMenuItem[] {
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
    single("left:", "left: ${1:text}"),
    multi("left:", "left\n  ${1:text}\nend note"),
    single("right:", "right: ${1:text}"),
    multi("right:", "right\n  ${1:text}\nend note"),
  ];
}

/**
 * Positions after the `floating note` keyword. The keyword is inserted without
 * a trailing space, so `left:`/`right:` insert their own leading space.
 */
export function floatingNotePositionItems(): FloatingMenuItem[] {
  const detail = t("completion.notePosition");
  const multiName = t("completion.noteMultiLine");
  const single = (
    label: string,
    insert: string,
    snippet: string,
  ): FloatingMenuItem => ({ label, insert, detail, snippet });
  const multi = (
    label: string,
    insert: string,
    snippet: string,
  ): FloatingMenuItem => ({ label, insert, name: multiName, detail, snippet });
  return [
    single(": text", ": ", ": ${1:text}"),
    single("left:", " left:", " left: ${1:text}"),
    multi("left:", " left:", " left\n  ${1:text}\nend note"),
    single("right:", " right:", " right: ${1:text}"),
    multi("right:", " right:", " right\n  ${1:text}\nend note"),
  ];
}

/** Placement candidates shown after `ref` is accepted. */
export function refPositionItems(): FloatingMenuItem[] {
  const detail = t("completion.refPosition");
  const multiName = t("completion.refMultiLine");
  return [
    {
      label: "over",
      insert: "over",
      detail,
      snippet: "over ${1:A}: ${2:text}",
    },
    {
      label: "over",
      insert: "over",
      name: multiName,
      detail,
      snippet: "over ${1:A}\n  ${2:text}\nend ref",
    },
  ];
}

export function skinparamValueItems(
  key: string,
  app?: App,
): FloatingMenuItem[] {
  const detail = t("completion.skinparamValue");
  const values = skinparamValuesFor(key);
  if (values.length > 0) {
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

export function styleValueItems(
  key: string,
  app?: App,
): FloatingMenuItem[] {
  const detail = t("completion.skinparamValue");
  const values = styleValuesFor(key);
  if (values.length > 0) {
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

/**
 * Inserts `selector { … }` at `pos` (aligned with the current line) and opens
 * the style property menu inside the block.
 */
export function insertStyleBlock(
  view: EditorView,
  pos: number,
  selector: string,
  app?: App,
): void {
  const line = view.state.doc.lineAt(pos);
  const baseIndent = /^[ \t]*/.exec(line.text)?.[0] ?? "";
  const innerIndent = `${baseIndent}  `;
  const head = selector ? `${selector} {` : "{";
  const insert = `${head}\n${innerIndent}\n${baseIndent}}`;
  const cursor = pos + head.length + 1 + innerIndent.length;
  const effectiveSelector =
    selector ||
    /^\s*([A-Za-z][\w-]*)\s*$/.exec(line.text.slice(0, pos - line.from))?.[1] ||
    null;
  view.dispatch({
    changes: { from: pos, to: pos, insert },
    selection: { anchor: cursor },
    scrollIntoView: true,
  });
  view.focus();
  openFloatingMenu(
    view,
    cursor,
    styleKeywordItems(app, true, styleCandidatesFor(effectiveSelector)),
    { tabApplies: true, filterable: true },
  );
}

export function styleKeywordItems(
  app?: App,
  preferProperties = false,
  candidates?: { properties: string[]; selectors: string[] },
): FloatingMenuItem[] {
  const propertyKeys =
    candidates?.properties ?? Object.keys(STYLE_PROPERTY_INFO);
  const selectorKeys =
    candidates?.selectors ?? Object.keys(STYLE_SELECTOR_INFO);
  const propertyItems: FloatingMenuItem[] = propertyKeys.map((key) => {
    const item: FloatingMenuItem = {
      label: key,
      insert: `${key} `,
      detail: styleDetail(key),
    };
    const values = styleValueItems(key, app);
    if (values.length > 0) item.values = values;
    return item;
  });
  const selectorItems: FloatingMenuItem[] = selectorKeys.map((key) => ({
    label: key,
    insert: key,
    detail: styleDetail(key),
    run: (view, pos) => insertStyleBlock(view, pos, key, app),
  }));
  return preferProperties
    ? [...propertyItems, ...selectorItems]
    : [...selectorItems, ...propertyItems];
}

function styleBlockOpenerItems(app?: App): FloatingMenuItem[] {
  return [
    {
      label: "{",
      insert: "{",
      detail: t("completion.styleBlock"),
      run: (view, pos) => insertStyleBlock(view, pos, "", app),
    },
  ];
}

/** Custom style classes (`.aaa`) defined in the document's `<style>` blocks. */
function customStyleClassItems(
  customClasses: string[],
  app?: App,
): FloatingMenuItem[] {
  return customClasses.map((name) => ({
    label: `.${name}`,
    insert: `.${name}`,
    detail: t("completion.styleClassDetail"),
    run: (view, pos) => insertStyleBlock(view, pos, `.${name}`, app),
  }));
}

/** Name typed after `.` when creating a style class not defined yet. */
function newStyleClassName(prefix: string): string | null {
  const match = /^\.([\p{L}\p{N}_-]+)$/u.exec(prefix);
  return match ? match[1] : null;
}

function newStyleClassItem(
  name: string,
  app?: App,
): FloatingMenuItem {
  return {
    label: `.${name}`,
    insert: `.${name}`,
    detail: t("completion.styleClassNew"),
    run: (view, pos) => insertStyleBlock(view, pos, `.${name}`, app),
  };
}

/** `<<aaa>>` stereotype candidates for the custom style classes. */
function stereotypeTagItems(customClasses: string[]): FloatingMenuItem[] {
  return customClasses.map((name) => ({
    label: `<<${name}>>`,
    insert: `<<${name}>>`,
    detail: t("completion.stereotypeTag"),
  }));
}

function hideTargetItems(): FloatingMenuItem[] {
  return HIDE_TARGETS.map((target) => ({
    label: target,
    insert: target,
    detail: t("completion.hideTarget"),
  }));
}

function hideTailItems(): FloatingMenuItem[] {
  return HIDE_TAG_TAILS.map((tail) => ({
    label: tail,
    insert: tail,
    detail: t("completion.hideTail"),
  }));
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

/** Value candidates for a `!pragma <name>` (empty when it takes free-form args). */
export function pragmaValueItems(name: string): FloatingMenuItem[] {
  return pragmaValuesFor(name).map((value) => ({
    label: value,
    insert: value,
    detail: t("completion.pragmaValue"),
  }));
}

export function pragmaItems(): FloatingMenuItem[] {
  return PRAGMA_VALUES.map((item) => {
    // Trailing spaces let a value submenu (or free-form argument) continue
    // right after the pragma name: `!pragma layout smetana`.
    const menuItem: FloatingMenuItem = {
      label: item.value,
      insert: `${item.value} `,
      name: pragmaDetail(item.value),
      detail: t("completion.pragmaValue"),
    };
    const values = pragmaValueItems(item.value);
    if (values.length > 0) menuItem.values = values;
    return menuItem;
  });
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
export function insertNoteMenu(
  view: EditorView,
  pos: number,
  kind?: string,
): void {
  insertTextAndOpen(view, pos, "note ", notePositionItems(kind));
}

/** Inserts `floating note` and offers activity-style placement candidates. */
export function insertFloatingNoteMenu(view: EditorView, pos: number): void {
  insertTextAndOpen(view, pos, "floating note", floatingNotePositionItems());
}

/** Inserts `ref ` at the cursor and offers the placement candidates. */
export function insertRefMenu(view: EditorView, pos: number): void {
  insertTextAndOpen(view, pos, "ref ", refPositionItems());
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
      return { ...base, run: (view, pos) => insertNoteMenu(view, pos, kind) };
    case "floating note":
      return { ...base, run: (view, pos) => insertFloatingNoteMenu(view, pos) };
    case "ref":
      return { ...base, run: (view, pos) => insertRefMenu(view, pos) };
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

/** Prefix filter shared by floating candidate menus. */
export function filterFloatingItems(
  items: FloatingMenuItem[],
  typed: string,
): FloatingMenuItem[] {
  if (!typed) return items;
  const lower = typed.toLowerCase();
  return items.filter(
    (item) =>
      item.label.toLowerCase().startsWith(lower) ||
      (item.name ?? "").toLowerCase().startsWith(lower),
  );
}

function localIncludeItems(
  app: App | undefined,
  sourcePath: string,
  prefix: string,
): FloatingMenuItem[] {
  return localIncludeCandidates(vaultFilePaths(app), sourcePath, prefix)
    .slice(0, 30)
    .map((candidate) => ({
      label: candidate.label,
      insert: candidate.label,
      name: candidate.path,
      detail: t("completion.localFileDetail"),
    }));
}

function localThemeDirItems(
  app: App | undefined,
  sourcePath: string,
  prefix: string,
): FloatingMenuItem[] {
  return localThemeDirCandidates(vaultFilePaths(app), sourcePath, prefix)
    .slice(0, 40)
    .map((candidate) => ({
      label: candidate.label,
      insert: candidate.label,
      name: candidate.path,
      detail: t("completion.themeDirDetail"),
    }));
}

/** Floating-menu symbol entries (identifiers + searchable display names). */
function symbolFloatingItems(symbols: PlantUmlSymbol[]): FloatingMenuItem[] {
  const keywordNames = new Set([...KEYWORDS, ...DIRECTIVES]);
  const seen = new Set<string>();
  const seenLabels = new Set<string>();
  const items: FloatingMenuItem[] = [];
  for (const symbol of symbols) {
    if (symbol.kind === "member") continue;
    if (seen.has(symbol.name) || keywordNames.has(symbol.name)) continue;
    seen.add(symbol.name);
    const detail = t("completion.symbolDetail", {
      kind: symbolKindLabel(symbol.kind),
      line: symbol.line,
    });
    items.push({
      label: symbol.name,
      insert: symbol.name,
      name: symbol.label,
      detail,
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
      items.push({
        label: display,
        insert: symbol.name,
        name: symbol.name,
        detail,
      });
    }
  }
  return items;
}

function memberFloatingItems(
  symbols: PlantUmlSymbol[],
  container: string,
): FloatingMenuItem[] {
  const wanted = container.toLowerCase();
  const seen = new Set<string>();
  const items: FloatingMenuItem[] = [];
  for (const symbol of symbols) {
    if (symbol.kind !== "member") continue;
    if ((symbol.container ?? "").toLowerCase() !== wanted) continue;
    if (seen.has(symbol.name)) continue;
    seen.add(symbol.name);
    items.push({
      label: symbol.name,
      insert: symbol.name,
      detail: t("completion.symbolDetail", {
        kind: symbolKindLabel(symbol.kind),
        line: symbol.line,
      }),
    });
  }
  return items;
}

function skinparamBlockKeyItems(app?: App): FloatingMenuItem[] {
  return SKINPARAM_BLOCK_KEYS.map((key) => {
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

/** Symbols of every PlantUML fence in the Markdown document. */
function fenceSymbols(doc: Text): PlantUmlSymbol[] {
  const symbols: PlantUmlSymbol[] = [];
  for (const fence of getCachedPumlFences(doc)) {
    symbols.push(...extractSymbols(fenceCodeLines(doc, fence).join("\n")));
  }
  return symbols;
}

/** Code of every PlantUML fence in the Markdown document. */
function documentFenceCode(doc: Text): string {
  const parts: string[] = [];
  for (const fence of getCachedPumlFences(doc)) {
    parts.push(fenceCodeLines(doc, fence).join("\n"));
  }
  return parts.join("\n");
}

/** Custom style classes from every PlantUML fence in the Markdown document. */
function documentCustomStyleClasses(
  doc: Text,
  sourcePath = "",
  getCustomStyleClasses?: (code: string, sourcePath: string) => string[],
): string[] {
  const code = documentFenceCode(doc);
  return getCustomStyleClasses
    ? getCustomStyleClasses(code, sourcePath)
    : extractCustomStyleClasses(code);
}

function floatingQueryItems(
  query: CompletionQuery,
  blockCtx: PlantUmlBlockContext,
  symbols: PlantUmlSymbol[],
  app?: App,
  sourcePath = "",
  customClasses: string[] = [],
): FloatingMenuItem[] {
  const typed = query.prefix;
  switch (query.category) {
    case "theme":
      return filterFloatingItems(themeMenuItems(), typed);
    case "themePath":
      return localThemeDirItems(app, sourcePath, typed);
    case "include": {
      const local = localIncludeItems(app, sourcePath, typed);
      const stdlib =
        typed !== "" && !typed.startsWith("<")
          ? []
          : filterFloatingItems(stdlibIncludeItems(), typed);
      return [...local, ...stdlib];
    }
    case "pragmaName":
      return filterFloatingItems(pragmaItems(), typed);
    case "pragmaValue":
      return filterFloatingItems(pragmaValueItems(query.key ?? ""), typed);
    case "skinparamKey":
      return filterFloatingItems(skinparamKeyItems(app), typed);
    case "skinparamValue":
      return filterFloatingItems(skinparamValueItems(query.key ?? "", app), typed);
    case "skinparamBlockKey":
      return filterFloatingItems(skinparamBlockKeyItems(app), typed);
    case "skinparamBlockValue":
      return filterFloatingItems(skinparamValueItems(query.key ?? "", app), typed);
    case "styleBlockOpener":
      return styleBlockOpenerItems(app);
    case "styleClass":
      {
        const items = filterFloatingItems(
          customStyleClassItems(customClasses, app),
          typed,
        );
        const typedName = newStyleClassName(typed);
        if (
          typedName !== null &&
          !customClasses.some(
            (name) => name.toLowerCase() === typedName.toLowerCase(),
          )
        ) {
          items.push(newStyleClassItem(typedName, app));
        }
        return items;
      }
    case "stereotypeTag":
      return filterFloatingItems(stereotypeTagItems(customClasses), typed);
    case "hideTarget":
      if (typed.trim().startsWith("<<")) {
        return filterFloatingItems(stereotypeTagItems(customClasses), typed);
      }
      return filterFloatingItems(hideTargetItems(), typed);
    case "hideTail":
      return filterFloatingItems(hideTailItems(), typed);
    case "activityArrow":
      return activityArrowCandidates(typed).map((label) => ({
        label,
        insert: label,
        detail: t("completion.activityArrow"),
      }));
    case "styleValue":
      return filterFloatingItems(styleValueItems(query.key ?? "", app), typed);
    case "styleKeyword":
      return filterFloatingItems(
        styleKeywordItems(
          app,
          blockCtx.styleSelector !== null,
          styleCandidatesFor(blockCtx.styleSelector),
        ),
        typed,
      );
    case "member":
      return filterFloatingItems(
        memberFloatingItems(symbols, query.container ?? ""),
        typed,
      );
    case "symbolTarget":
      return filterFloatingItems(symbolFloatingItems(symbols), typed);
    default:
      return [];
  }
}

export interface FloatingCompletionResult {
  items: FloatingMenuItem[];
  replaceBefore: number;
}

/**
 * Context-aware floating completion for Markdown notes: resolves the
 * completion query with the same shared core as the CM6 popup, then maps it to
 * floating-menu items. The general (no context) list keeps the four-key order:
 * symbols → keywords → directives → arrows → templates (at line start).
 */
export function getFloatingCompletion(
  view: EditorView,
  pos: number,
  app?: App,
  sourcePath = "",
  getCustomStyleClasses?: (code: string, sourcePath: string) => string[],
): FloatingCompletionResult {
  const doc = view.state.doc;
  const fence = getCachedPumlFences(doc).find(
    (item) => pos >= item.contentFrom && pos <= item.contentTo,
  );
  if (!fence) return { items: [], replaceBefore: 0 };

  const line = doc.lineAt(pos);
  const { prefix } = stripQuotePrefix(line.text, fence.quoteDepth);
  const codeBefore = line.text.slice(
    prefix.length,
    Math.max(prefix.length, pos - line.from),
  );
  const atLineStart = codeBefore.trim() === "";

  const lines = fenceCodeLines(doc, fence);
  const relativeLine = line.number - 1 - fence.contentStartLine;
  const blockCtx = getPlantUmlBlockContext(lines, relativeLine);
  if (
    blockCtx.inBlockComment ||
    isInBlockCommentBefore(codeBefore, blockCtx.inBlockComment)
  ) {
    return { items: [], replaceBefore: 0 };
  }

  const query = resolveCompletionQuery(codeBefore, blockCtx);
  if (query && query.category === "divider") {
    const kind = classifyPlantUml(lines.join("\n"));
    return kind === "sequence"
      ? { items: [dividerMenuItem()], replaceBefore: query.prefix.length }
      : { items: [], replaceBefore: 0 };
  }

  const symbols = fenceSymbols(doc);
  if (query) {
    const items = floatingQueryItems(
      query,
      blockCtx,
      symbols,
      app,
      sourcePath,
      documentCustomStyleClasses(doc, sourcePath, getCustomStyleClasses),
    );
    if (items.length > 0) {
      return { items, replaceBefore: query.prefix.length };
    }
    // Member position without known members falls back to the general list.
    if (query.category !== "member") return { items: [], replaceBefore: 0 };
  }

  const kind = classifyPlantUml(lines.join("\n"));
  const items: FloatingMenuItem[] = symbolFloatingItems(symbols);
  keywordsForKind(kind).forEach((keyword) =>
    items.push(keywordMenuItem(keyword, app, kind)),
  );
  if (kind === "sequence") items.push(dividerMenuItem());
  DIRECTIVES.forEach((directive) => items.push(directiveMenuItem(directive, app)));
  if (kind === "activity") {
    ACTIVITY_ARROW_OPTIONS.forEach((arrow) => {
      items.push({
        label: arrow,
        insert: arrow,
        detail: t("completion.activityArrow"),
      });
    });
  } else {
    ARROWS.forEach((arrow) => {
      items.push({ label: arrow, insert: arrow, detail: arrowDetail(arrow) });
    });
  }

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

  return { items, replaceBefore: 0 };
}

/**
 * Code-area floating menu items for Markdown notes (four-key trigger):
 * context candidates when the cursor sits in a known construct, otherwise
 * symbols → keywords → directives → arrows → templates (at line start).
 */
export function floatingCodeItems(
  view: EditorView,
  pos: number,
  app?: App,
  sourcePath = "",
  getCustomStyleClasses?: (code: string, sourcePath: string) => string[],
): FloatingMenuItem[] {
  return getFloatingCompletion(view, pos, app, sourcePath, getCustomStyleClasses)
    .items;
}

function specialCompletionOption(
  keyword: string,
  app?: App,
  kind?: string,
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
      return applyWith("note ", () => notePositionItems(kind));
    case "floating note":
      return applyWith("floating note", floatingNotePositionItems);
    case "ref":
      return applyWith("ref ", refPositionItems);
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
      const option = specialCompletionOption(keyword, app, kind);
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

function arrowOptions(kind = ""): Completion[] {
  if (kind === "activity") {
    return ACTIVITY_ARROW_OPTIONS.map((label) => ({
      label,
      type: "operator",
      detail: t("completion.activityArrow"),
    }));
  }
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

function symbolOptions(symbols: PlantUmlSymbol[], boost = 1): Completion[] {
  const keywordNames = new Set([...KEYWORDS, ...DIRECTIVES]);
  const seen = new Set<string>();
  const seenLabels = new Set<string>();
  const options: NamedCompletion[] = [];

  for (const symbol of symbols) {
    if (symbol.kind === "member") continue;
    if (seen.has(symbol.name) || keywordNames.has(symbol.name)) continue;
    seen.add(symbol.name);
    const detail = t("completion.symbolDetail", {
      kind: symbolKindLabel(symbol.kind),
      line: symbol.line,
    });
    options.push({
      label: symbol.name,
      name: symbol.label,
      type: KIND_TO_COMPLETION[symbol.kind],
      detail,
      boost,
    });
    // Display names (e.g. `participant "订单服务" as OS`) are searchable too:
    // the alias entry shows the display name and inserts the identifier.
    const display = (symbol.label ?? "").trim();
    if (
      display &&
      display !== symbol.name &&
      !keywordNames.has(display) &&
      !seen.has(display) &&
      !seenLabels.has(display)
    ) {
      seenLabels.add(display);
      options.push({
        label: display,
        name: symbol.name,
        type: KIND_TO_COMPLETION[symbol.kind],
        detail,
        apply: symbol.name,
        boost: Math.max(0, boost - 1),
      });
    }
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

/** `!pragma <name>` candidates; names with known values chain to them. */
function pragmaNameOptions(): NamedCompletion[] {
  return PRAGMA_VALUES.map((item) => {
    const option: NamedCompletion = {
      label: item.value,
      name: pragmaDetail(item.value),
      type: "constant",
      detail: t("completion.pragmaValue"),
    };
    if (pragmaValuesFor(item.value).length > 0) {
      option.apply = (view, _completion, from, to) => {
        const insert = `${item.value} `;
        view.dispatch({
          changes: { from, to, insert },
          selection: { anchor: from + insert.length },
          scrollIntoView: true,
        });
        view.focus();
        reopenCompletion(view);
      };
    } else {
      option.apply = `${item.value} `;
    }
    return option;
  });
}

function reopenCompletion(view: EditorView): void {
  window.setTimeout(() => {
    if (view.dom.isConnected && view.hasFocus) startCompletion(view);
  }, 0);
}

function styleSelectorCompletion(key: string): Completion {
  return {
    label: key,
    type: "property",
    detail: styleDetail(key),
    apply: (view, _completion, from, to) => {
      const line = view.state.doc.lineAt(from);
      const baseIndent = /^[ \t]*/.exec(line.text)?.[0] ?? "";
      const innerIndent = `${baseIndent}  `;
      const head = `${key} {`;
      const insert = `${head}\n${innerIndent}\n${baseIndent}}`;
      const cursor = from + head.length + 1 + innerIndent.length;
      view.dispatch({
        changes: { from, to, insert },
        selection: { anchor: cursor },
        scrollIntoView: true,
      });
      view.focus();
      reopenCompletion(view);
    },
  };
}

function stylePropertyCompletion(key: string, app?: App): Completion {
  return {
    label: key,
    type: "property",
    detail: styleDetail(key),
    apply: (view, _completion, from, to) => {
      const insert = `${key} `;
      view.dispatch({
        changes: { from, to, insert },
        selection: { anchor: from + insert.length },
        scrollIntoView: true,
      });
      view.focus();
      if (styleValuesFor(key).length > 0) {
        reopenCompletion(view);
      } else if (isColorSkinparam(key) && app) {
        window.setTimeout(() => {
          if (view.dom.isConnected && view.hasFocus) {
            openColorMenu({
              app,
              view,
              pos: from + insert.length,
              showManualHash: false,
            });
          }
        }, 0);
      }
    },
  };
}

function styleBlockOpenerCompletion(): Completion {
  return {
    label: "{",
    type: "property",
    detail: t("completion.styleBlock"),
    apply: (view, _completion, from, to) => {
      const line = view.state.doc.lineAt(from);
      const baseIndent = /^[ \t]*/.exec(line.text)?.[0] ?? "";
      const innerIndent = `${baseIndent}  `;
      const insert = `{\n${innerIndent}\n${baseIndent}}`;
      const cursor = from + 2 + innerIndent.length;
      view.dispatch({
        changes: { from, to, insert },
        selection: { anchor: cursor },
        scrollIntoView: true,
      });
      view.focus();
      reopenCompletion(view);
    },
  };
}

function customStyleClassCompletion(name: string): Completion {
  const key = `.${name}`;
  return {
    label: key,
    type: "property",
    detail: t("completion.styleClassDetail"),
    apply: (view, _completion, from, to) => {
      const line = view.state.doc.lineAt(from);
      const baseIndent = /^[ \t]*/.exec(line.text)?.[0] ?? "";
      const innerIndent = `${baseIndent}  `;
      const head = `${key} {`;
      const insert = `${head}\n${innerIndent}\n${baseIndent}}`;
      const cursor = from + head.length + 1 + innerIndent.length;
      view.dispatch({
        changes: { from, to, insert },
        selection: { anchor: cursor },
        scrollIntoView: true,
      });
      view.focus();
      reopenCompletion(view);
    },
  };
}

/** `<<aaa>>` tags for custom style classes defined in `<style>` blocks. */
function stereotypeTagCompletions(
  customClasses: string[],
  typed: string,
): Completion[] {
  const needle = typed.replace(/^<+/, "").trim().toLowerCase();
  const starts: string[] = [];
  const contains: string[] = [];
  for (const name of customClasses) {
    const lower = name.toLowerCase();
    if (!needle || lower.startsWith(needle)) starts.push(name);
    else if (lower.includes(needle)) contains.push(name);
  }
  return [...starts, ...contains].map((name) => ({
    label: `<<${name}>>`,
    type: "constant",
    detail: t("completion.stereotypeTag"),
    apply: `<<${name}>>`,
  }));
}

function hideTargetCompletions(prefix: string): Completion[] {
  const lower = prefix.toLowerCase();
  const trimmed = lower.trim();
  return HIDE_TARGETS.filter((target) => {
    const candidate = target.toLowerCase();
    return candidate.startsWith(lower) && candidate !== trimmed;
  }).map((target) => ({
    label: target,
    type: "keyword",
    detail: t("completion.hideTarget"),
  }));
}

function hideTailCompletions(prefix: string): Completion[] {
  const lower = prefix.toLowerCase();
  const trimmed = lower.trim();
  return HIDE_TAG_TAILS.filter((tail) => {
    const candidate = tail.toLowerCase();
    return candidate.startsWith(lower) && candidate !== trimmed;
  }).map((tail) => ({
    label: tail,
    type: "keyword",
    detail: t("completion.hideTail"),
  }));
}

/** Vault file paths; empty when the app/vault does not expose a file list. */
export function vaultFilePaths(app?: App): string[] {
  try {
    const vault = app?.vault as
      | { getFiles?: () => Array<{ path?: string }> }
      | undefined;
    const files = vault?.getFiles?.() ?? [];
    return files
      .map((file) => file.path)
      .filter((path): path is string => typeof path === "string" && path.length > 0);
  } catch {
    return [];
  }
}

function colorPickerCompletion(app?: App): Completion | null {
  if (!app) return null;
  return {
    label: t("completion.colorPickerItem"),
    type: "constant",
    detail: t("completion.colorDetail"),
    apply: (view) => {
      openColorMenu({
        app,
        view,
        pos: view.state.selection.main.from,
        showManualHash: false,
      });
    },
  };
}

function includeOptions(
  app: App | undefined,
  sourcePath: string,
  prefix: string,
): NamedCompletion[] {
  const zh = getLocale() === "zh-cn";
  const options: NamedCompletion[] = localIncludeCandidates(
    vaultFilePaths(app),
    sourcePath,
    prefix,
  )
    .slice(0, 30)
    .map((candidate) => ({
      label: candidate.label,
      name: candidate.path,
      type: "constant",
      detail: t("completion.localFileDetail"),
      apply: candidate.label,
    }));

  for (const item of STDLIB_INCLUDES) {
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
    options.push(option);
  }
  return options;
}

function memberOptions(
  symbols: PlantUmlSymbol[],
  container: string,
): NamedCompletion[] {
  const wanted = container.toLowerCase();
  const seen = new Set<string>();
  const options: NamedCompletion[] = [];
  for (const symbol of symbols) {
    if (symbol.kind !== "member") continue;
    if ((symbol.container ?? "").toLowerCase() !== wanted) continue;
    if (seen.has(symbol.name)) continue;
    seen.add(symbol.name);
    options.push({
      label: symbol.name,
      type: "property",
      detail: t("completion.symbolDetail", {
        kind: symbolKindLabel(symbol.kind),
        line: symbol.line,
      }),
      boost: 2,
    });
  }
  return options;
}

function valueCompletions(values: string[]): Completion[] {
  return values.map((value) => ({
    label: value,
    type: "constant",
    detail: t("completion.skinparamValue"),
  }));
}

function completionForQuery(
  query: CompletionQuery,
  context: CompletionContext,
  blockCtx: PlantUmlBlockContext,
  symbols: PlantUmlSymbol[],
  app?: App,
  sourcePath = "",
  customClasses: string[] = [],
): CompletionResult | null {
  const pos = context.pos;
  const wordValidFor = /^[\w-]*$/;
  switch (query.category) {
    case "theme": {
      const prefix = query.prefix;
      return {
        from: pos - prefix.length,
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
    case "themePath": {
      const prefix = query.prefix;
      const options: NamedCompletion[] = localThemeDirCandidates(
        vaultFilePaths(app),
        sourcePath,
        prefix,
      )
        .slice(0, 40)
        .map((candidate) => ({
          label: candidate.label,
          type: "namespace",
          detail: t("completion.themeDirDetail"),
          apply: candidate.label,
        }));
      return options.length > 0
        ? { from: pos - prefix.length, options, validFor: /^\S*$/ }
        : null;
    }
    case "include": {
      const prefix = query.prefix;
      return {
        from: pos - prefix.length,
        options: includeOptions(app, sourcePath, prefix),
        validFor: /^\S*$/,
      };
    }
    case "pragmaName": {
      const prefix = query.prefix;
      return {
        from: pos - prefix.length,
        options: pragmaNameOptions(),
        validFor: wordValidFor,
      };
    }
    case "pragmaValue": {
      const prefix = query.prefix;
      return {
        from: pos - prefix.length,
        options: (query.values ?? []).map((value) => ({
          label: value,
          type: "constant",
          detail: t("completion.pragmaValue"),
        })),
        validFor: wordValidFor,
      };
    }
    case "skinparamKey": {
      const prefix = query.prefix;
      return {
        from: pos - prefix.length,
        options: SKINPARAM_KEYS.map((key) => ({
          label: key,
          type: "property",
          detail: skinparamDetail(key),
        })),
        validFor: /^\w*$/,
      };
    }
    case "skinparamValue": {
      const prefix = query.prefix;
      const values = query.values ?? [];
      if (values.length === 0) {
        const picker = query.color ? colorPickerCompletion(app) : null;
        if (!picker) return null;
        return {
          from: pos - prefix.length,
          options: [picker],
          validFor: /^\w*$/,
        };
      }
      return {
        from: pos - prefix.length,
        options: valueCompletions(values),
        validFor: /^\w*$/,
      };
    }
    case "skinparamBlockKey": {
      const prefix = query.prefix;
      if (!prefix && !context.explicit) return null;
      return {
        from: pos - prefix.length,
        options: SKINPARAM_BLOCK_KEYS.map((key) => ({
          label: key,
          type: "property",
          detail: skinparamDetail(key),
        })),
        validFor: /^\w*$/,
      };
    }
    case "skinparamBlockValue": {
      const prefix = query.prefix;
      const values = query.values ?? [];
      if (values.length === 0) {
        const picker = query.color ? colorPickerCompletion(app) : null;
        if (!picker) return null;
        return {
          from: pos - prefix.length,
          options: [picker],
          validFor: wordValidFor,
        };
      }
      return {
        from: pos - prefix.length,
        options: valueCompletions(values),
        validFor: wordValidFor,
      };
    }
    case "styleBlockOpener": {
      return {
        from: pos,
        options: [styleBlockOpenerCompletion()],
        validFor: /^\{?$/,
      };
    }
    case "styleClass": {
      const prefix = query.prefix;
      const typed = prefix.slice(1).toLowerCase();
      const matches = customClasses.filter((name) =>
        name.toLowerCase().includes(typed),
      );
      const options = matches.map((name) => customStyleClassCompletion(name));
      const typedName = newStyleClassName(prefix);
      if (
        typedName !== null &&
        !customClasses.some(
          (name) => name.toLowerCase() === typedName.toLowerCase(),
        )
      ) {
        // Let a name that is not defined yet still insert `.name { … }`.
        options.push({
          ...customStyleClassCompletion(typedName),
          detail: t("completion.styleClassNew"),
          boost: -1,
        });
      }
      if (options.length === 0) return null;
      return {
        from: pos - prefix.length,
        options,
        // The "new style class" option is named after the text typed so far,
        // so it must be re-queried on every keystroke. Without `validFor`,
        // CodeMirror keeps the result pending and asks the source again,
        // instead of filtering the stale short label out and closing the list.
      };
    }
    case "stereotypeTag": {
      const prefix = query.prefix;
      const options = stereotypeTagCompletions(customClasses, prefix);
      if (options.length === 0) return null;
      return {
        from: pos - prefix.length,
        options,
        // After the full `<<aaa>>` is applied the popup closes.
        validFor: /^<<[\s\p{L}\p{N}_-]*$/u,
      };
    }
    case "hideTarget": {
      const prefix = query.prefix;
      const options = prefix.trim().startsWith("<<")
        ? stereotypeTagCompletions(customClasses, prefix)
        : hideTargetCompletions(prefix);
      if (options.length === 0) return null;
      return {
        from: pos - prefix.length,
        options,
        validFor: /^[\w@ -]*$/,
      };
    }
    case "hideTail": {
      const prefix = query.prefix;
      const options = hideTailCompletions(prefix);
      if (options.length === 0) return null;
      return {
        from: pos - prefix.length,
        options,
        validFor: /^[\w-]*$/,
      };
    }
    case "styleValue": {
      const prefix = query.prefix;
      const values = query.values ?? [];
      if (values.length === 0) {
        const picker = query.color ? colorPickerCompletion(app) : null;
        if (!picker) return null;
        return {
          from: pos - prefix.length,
          options: [picker],
          validFor: wordValidFor,
        };
      }
      return {
        from: pos - prefix.length,
        options: valueCompletions(values),
        validFor: wordValidFor,
      };
    }
    case "styleKeyword": {
      const prefix = query.prefix;
      if (!prefix && !context.explicit) return null;
      const candidates = styleCandidatesFor(blockCtx.styleSelector);
      const propertyOptions = candidates.properties.map((key) =>
        stylePropertyCompletion(key, app),
      );
      const selectorOptions = candidates.selectors.map((key) =>
        styleSelectorCompletion(key),
      );
      const preferProperties = blockCtx.styleSelector !== null;
      return {
        from: pos - prefix.length,
        options: preferProperties
          ? [...propertyOptions, ...selectorOptions]
          : [...selectorOptions, ...propertyOptions],
        validFor: /^[\w-]*$/,
      };
    }
    case "member": {
      const options = memberOptions(symbols, query.container ?? "");
      if (options.length === 0) return null;
      return {
        from: pos - query.prefix.length,
        options,
        validFor: /^[\p{L}\p{N}_.]*$/u,
      };
    }
    case "symbolTarget": {
      return {
        from: pos - query.prefix.length,
        options: symbolOptions(symbols, 5),
        validFor: /^[\p{L}\p{N}_.$-]*$/u,
      };
    }
    case "activityArrow": {
      const options = activityArrowCandidates(query.prefix).map((label) => ({
        label,
        type: "operator",
        detail: t("completion.activityArrow"),
        apply: label,
      }));
      if (options.length === 0) return null;
      // No `validFor`: candidates are regenerated for each span prefix so
      // `-[` → `-[d` → `-[dashed` → `-[#green,` never filters a stale list.
      return { from: pos - query.prefix.length, options };
    }
    default:
      return null;
  }
}

/**
 * CM6 completion source for the `.puml` view. Context resolution is shared
 * with the Markdown EditorSuggest via `completion-core.ts`; this adapter
 * only maps the resolved query to CodeMirror completions.
 */
export function completePlantUml(
  context: CompletionContext,
  symbols: PlantUmlSymbol[] = [],
  app?: App,
  sourcePath = "",
  getCustomStyleClasses?: (code: string, sourcePath: string) => string[],
): CompletionResult | null {
  // A filterable floating menu (chained flows) already owns the popup.
  if (isFilterSessionActive()) return null;

  const doc = context.state.doc;
  const line = doc.lineAt(context.pos);
  const before = line.text.slice(0, context.pos - line.from);
  const trimmed = before.trimStart();

  if (trimmed.startsWith("'")) return null;

  // Block context from the lines before the cursor line; it also carries the
  // multi-line block-comment state (item 3).
  const priorLines: string[] = [];
  for (let i = 1; i < line.number; i++) priorLines.push(doc.line(i).text);
  const blockCtx = getPlantUmlBlockContext(priorLines, priorLines.length);
  if (
    blockCtx.inBlockComment ||
    isInBlockCommentBefore(before, blockCtx.inBlockComment)
  ) {
    return null;
  }
  if ((before.match(/"/g) ?? []).length % 2 === 1) return null;

  const query = resolveCompletionQuery(before, blockCtx);
  if (query && query.category !== "divider") {
    const code = doc.toString();
    const customClasses = getCustomStyleClasses
      ? getCustomStyleClasses(code, sourcePath)
      : extractCustomStyleClasses(code);
    const result = completionForQuery(
      query,
      context,
      blockCtx,
      symbols,
      app,
      sourcePath,
      customClasses,
    );
    if (result || query.category !== "member") return result;
    // Member position without matching members: fall back to general words.
  }

  const kind = classifyPlantUml(doc.toString());

  // Typing `=` / `==` alone on a sequence line offers the divider snippet.
  if (query?.category === "divider") {
    if (kind !== "sequence") return null;
    return {
      from: context.pos - query.prefix.length,
      options: [dividerCompletion()],
      validFor: /^=*$/,
    };
  }

  const word = context.matchBefore(/[@!]?[\p{L}\p{N}_<>|.*#+^{}~=-]*/u);
  if (!word) return null;
  if (word.from === word.to && !context.explicit) return null;

  const atLineStart = before.trim() === "";
  const isDirectiveWord = word.text.startsWith("!");
  // A lone `<` may still grow into a `<<tag>>` stereotype query; invalidating
  // the generic result there forces CodeMirror to re-query instead of filtering
  // the stale arrow candidates and hiding the tag popup.
  const generalValidFor = (text: string): boolean =>
    !text.includes("<<") &&
    /^[@!]?[\p{L}\p{N}_<>|.*#+^{}~=-]*$/u.test(text);

  if (isDirectiveWord) {
    return {
      from: word.from,
      options: directiveOptions(app),
      validFor: /^[@!]?[\p{L}\p{N}_<>|.*#+^{}~=-]*$/u,
    };
  }

  const options = [
    ...keywordOptions(app, kind),
    ...(kind === "sequence" ? [dividerCompletion()] : []),
    ...arrowOptions(kind),
    ...symbolOptions(symbols),
    ...(atLineStart ? templateOptions() : []),
  ];

  return {
    from: word.from,
    options,
    validFor: generalValidFor,
  };
}

/** Completion source that resolves symbols lazily on each trigger. */
export function createPlantUmlCompletionSource(
  getSymbols: () => PlantUmlSymbol[],
  app?: App,
  getSourcePath?: () => string,
  getCustomStyleClasses?: (code: string, sourcePath: string) => string[],
) {
  return (context: CompletionContext): CompletionResult | null =>
    completePlantUml(
      context,
      getSymbols(),
      app,
      getSourcePath ? getSourcePath() : "",
      getCustomStyleClasses,
    );
}

/** Keywords export for reuse (tests / helpers). */
export const PLANTUML_KEYWORDS = KEYWORDS;
export const PLANTUML_KEYWORD_INFO = KEYWORD_INFO;
