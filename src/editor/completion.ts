import {
  Completion,
  CompletionContext,
  CompletionResult,
  startCompletion,
} from "@codemirror/autocomplete";
import type { EditorView } from "@codemirror/view";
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
  isKnownSkinparamKey,
  isStyleKeyword,
  isStyleProperty,
  isStyleSelector,
  keywordsForKind,
  pragmaValuesFor,
  skinparamValuesFor,
  styleCandidatesFor,
  styleValuesFor,
} from "../analysis/plantuml-catalog";
import { getPlantUmlBlockContext } from "../analysis/plantuml-context";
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
export function insertNoteMenu(view: EditorView, pos: number): void {
  insertTextAndOpen(view, pos, "note ", notePositionItems());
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
      return { ...base, run: (view, pos) => insertNoteMenu(view, pos) };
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

  const relativeLine = line.number - 1 - fence.contentStartLine;
  const blockCtx = getPlantUmlBlockContext(lines, relativeLine);
  if (blockCtx.inStyleBlock) {
    const lineBefore = line.text.slice(
      prefix.length,
      Math.max(prefix.length, pos - line.from),
    );
    const styleLine = /^\s*([A-Za-z][\w-]*)\s+(.*)$/.exec(lineBefore);
    if (styleLine) {
      const key = styleLine[1];
      const rest = styleLine[2];
      if (isStyleSelector(key) && rest.trim() === "") {
        return styleBlockOpenerItems(app);
      }
      if (/^[\w-]*$/.test(rest.trim())) {
        const values = styleValueItems(key, app);
        if (values.length > 0) return values;
      }
    }
    const candidates = styleCandidatesFor(blockCtx.styleSelector);
    return styleKeywordItems(
      app,
      blockCtx.styleSelector !== null,
      candidates,
    );
  }

  const codeBefore = line.text.slice(
    prefix.length,
    Math.max(prefix.length, pos - line.from),
  );
  const pragmaValue = /^\s*!pragma\s+([\w-]+)\s+([\w-]*)$/.exec(codeBefore);
  if (pragmaValue) {
    const typed = pragmaValue[2].toLowerCase();
    const values = pragmaValueItems(pragmaValue[1]).filter((item) =>
      item.label.toLowerCase().startsWith(typed),
    );
    if (values.length > 0) return values;
  }
  const pragmaName = /^\s*!pragma\s+([\w-]*)$/.exec(codeBefore);
  if (pragmaName) {
    const typed = pragmaName[1].toLowerCase();
    const menu = pragmaItems().filter((item) =>
      item.label.toLowerCase().startsWith(typed),
    );
    if (menu.length > 0) return menu;
  }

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

/**
 * CM6 completion source for the `.puml` view. Context-aware for
 * `!theme` / `skinparam` / `!pragma` / `!include` / `<style>` and falls back
 * to keywords, directives, arrows, symbols and templates.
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

  const pragmaValueContext = /^\s*!pragma\s+([\w-]+)\s+([\w-]*)$/.exec(before);
  if (pragmaValueContext) {
    const values = pragmaValuesFor(pragmaValueContext[1]);
    const prefix = pragmaValueContext[2];
    if (values.length > 0) {
      return {
        from: context.pos - prefix.length,
        options: values.map((value) => ({
          label: value,
          type: "constant",
          detail: t("completion.pragmaValue"),
        })),
        validFor: /^[\w-]*$/,
      };
    }
  }

  const pragmaContext = /^\s*!pragma\s+([\w-]*)$/.exec(before);
  if (pragmaContext) {
    const prefix = pragmaContext[1];
    return {
      from: context.pos - prefix.length,
      options: pragmaNameOptions(),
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

  const priorLines: string[] = [];
  for (let i = 1; i < line.number; i++) priorLines.push(doc.line(i).text);
  const blockCtx = getPlantUmlBlockContext(priorLines, priorLines.length);

  if (blockCtx.inStyleBlock) {
    const styleValueContext = /^\s*([A-Za-z][\w-]*)\s+([\w-]*)$/.exec(before);
    if (styleValueContext) {
      const key = styleValueContext[1];
      const prefix = styleValueContext[2];
      if (isStyleSelector(key) && prefix === "") {
        return {
          from: context.pos,
          options: [styleBlockOpenerCompletion()],
          validFor: /^\{?$/,
        };
      }
      if (isStyleProperty(key)) {
        const values = styleValuesFor(key);
        if (values.length > 0) {
          return {
            from: context.pos - prefix.length,
            options: values.map((value) => ({
              label: value,
              type: "constant",
              detail: t("completion.skinparamValue"),
            })),
            validFor: /^[\w-]*$/,
          };
        }
        if (isColorSkinparam(key)) {
          return {
            from: context.pos - prefix.length,
            options: [
              {
                label: t("completion.colorPickerItem"),
                type: "constant",
                detail: t("completion.colorDetail"),
                apply: (view) => {
                  if (app) {
                    openColorMenu({
                      app,
                      view,
                      pos: view.state.selection.main.from,
                      showManualHash: false,
                    });
                  }
                },
              },
            ],
            validFor: /^[\w-]*$/,
          };
        }
      }
    }
    const stylePrefix = /[\w-]*$/.exec(before)?.[0] ?? "";
    if (!stylePrefix && !context.explicit) return null;
    const candidates = styleCandidatesFor(blockCtx.styleSelector);
    const propertyOptions = candidates.properties.map((key) =>
      stylePropertyCompletion(key, app),
    );
    const selectorOptions = candidates.selectors.map((key) =>
      styleSelectorCompletion(key),
    );
    const preferProperties = blockCtx.styleSelector !== null;
    return {
      from: context.pos - stylePrefix.length,
      options: preferProperties
        ? [...propertyOptions, ...selectorOptions]
        : [...selectorOptions, ...propertyOptions],
      validFor: /^[\w-]*$/,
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
    const values = skinparamValuesFor(key);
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

  if (blockCtx.skinparamBlock !== null) {
    const blockValueContext = /^\s*([A-Za-z][\w-]*)\s+([\w-]*)$/.exec(before);
    if (blockValueContext) {
      const key = blockValueContext[1];
      const prefix = blockValueContext[2];
      if (isKnownSkinparamKey(key) || isStyleKeyword(key)) {
        const values = skinparamValuesFor(key);
        if (values.length > 0) {
          return {
            from: context.pos - prefix.length,
            options: values.map((value) => ({
              label: value,
              type: "constant",
              detail: t("completion.skinparamValue"),
            })),
            validFor: /^[\w-]*$/,
          };
        }
      }
    }
    const blockKeyMatch = /^\s*([A-Za-z_][\w-]*)?$/.exec(before);
    if (blockKeyMatch) {
      const prefix = blockKeyMatch[1] ?? "";
      if (prefix || context.explicit) {
        return {
          from: context.pos - prefix.length,
          options: SKINPARAM_BLOCK_KEYS.map((key) => ({
            label: key,
            type: "property",
            detail: skinparamDetail(key),
          })),
          validFor: /^\w*$/,
        };
      }
    }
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

  const word = context.matchBefore(/[@!]?[\p{L}\p{N}_<>|.*#+^{}~=-]*/u);
  if (!word) return null;
  if (word.from === word.to && !context.explicit) return null;

  const atLineStart = before.trim() === "";
  const isDirectiveWord = word.text.startsWith("!");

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
    ...arrowOptions(),
    ...symbolOptions(symbols),
    ...(atLineStart ? templateOptions() : []),
  ];

  return {
    from: word.from,
    options,
    validFor: /^[@!]?[\p{L}\p{N}_<>|.*#+^{}~=-]*$/u,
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
