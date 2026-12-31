import type { EditorPosition } from "obsidian";
import type { Completion } from "@codemirror/autocomplete";
import { snippet } from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, ViewUpdate } from "@codemirror/view";

/**
 * VSCode-style keyword snippets with tab-stop placeholders (`${n:text}`).
 * Shared by the `.puml` native completion (real CM6 snippets) and the
 * Markdown editors (a small placeholder state machine, because EditorSuggest
 * selections cannot use the CM6 snippet extension directly).
 *
 * `note` / `ref` / `skinparam` / `!theme` / `!include` / `!pragma` are handled by
 * dedicated chained flows in completion.ts.
 */
export const KEYWORD_SNIPPETS: Record<string, string> = {
  participant: "participant ${1:A} as ${2:Alice}",
  actor: "actor ${1:A} as ${2:Alice}",
  alt: "alt ${1:condition}\n\nelse\n\nend",
  opt: "opt ${1:condition}\n\nend",
  loop: "loop ${1:condition}\n\nend",
  par: "par ${1:condition}\n\nelse\n\nend",
  group: "group ${1:title}\n\nend",
  break: "break ${1:condition}\n\nend",
  critical: "critical ${1:condition}\n\nend",
  box: "box ${1:Group}\n\nend box",
  legend: "legend\n  ${1:Legend}\nendlegend",
  "<style>": "<style>\n  ${1:root} {\n    ${2:FontColor #333}\n  }\n</style>",
  if: "if (${1:condition}) then (${2:yes})\n\nelse (${3:no})\n\nendif",
  while: "while (${1:condition}) is (${2:yes})\n\nendwhile",
  fork: "fork\n\nfork again\n\nend fork",
  split: "split\n\nsplit again\n\nend split",
  switch:
    "switch (${1:condition})\ncase (${2:case 1})\n  ${3::action;}\ncase (${4:case 2})\n  ${5::action;}\nendswitch",
  partition: "partition ${1:name} {\n  \n}",
  repeat:
    "repeat\n\nrepeat while (${1:condition}) is (${2:yes}) not (${3:no})",
  backward: "backward:${1:action};",
  label: "label ${1:label}",
  goto: "goto ${1:label}",
  swimlane: "|${1:Swimlane}|",
  title: "title ${1:Title}",
  activate: "activate ${1:A}",
  deactivate: "deactivate ${1:A}",
  destroy: "destroy ${1:A}",
  create: "create ${1:A}",
  return: "return ${1:message}",
  "!define": "!define ${1:NAME} ${2:value}",
  "!pragma": "!pragma ${1:layout} ${2:smetana}",
};

/**
 * Snippet for a keyword, optionally specialized by diagram kind. `group`
 * opens a brace block in activity diagrams but an `end`-closed block in
 * sequence diagrams.
 */
export function keywordSnippet(
  keyword: string,
  kind?: string,
): string | undefined {
  if (kind === "activity") {
    if (
      keyword === "group" ||
      keyword === "partition" ||
      keyword === "package" ||
      keyword === "rectangle" ||
      keyword === "card"
    ) {
      return `${keyword} \${1:Title} {\n  \${2::Action;}\n}`;
    }
    if (keyword === "then") return "then (${1:yes})\n";
    if (keyword === "else") return "else (${1:no})\n";
    if (keyword === "elseif") {
      return "elseif (${1:condition}) then (${2:yes})\n";
    }
    if (keyword === "case") return "case (${1:condition})\n";
    if (keyword === "break") return "break";
  }
  return KEYWORD_SNIPPETS[keyword];
}

/** Style selector block snippet with an empty inner placeholder. */
export function styleSelectorSnippet(selector: string): string {
  return `${selector} {\n  \${1:}\n}`;
}

export interface ParsedSnippet {
  /** Template with placeholder defaults filled in. */
  text: string;
  /** Placeholder ranges as offsets into `text`, ordered by tab-stop number. */
  slots: Array<{ offset: number; length: number }>;
}

const PLACEHOLDER_RE = /\$\{(\d+):([^{}]*)\}/g;

export function parseSnippetTemplate(template: string): ParsedSnippet {
  const slots: Array<{ offset: number; length: number; order: number }> = [];
  let text = "";
  let last = 0;
  for (
    let match = PLACEHOLDER_RE.exec(template);
    match;
    match = PLACEHOLDER_RE.exec(template)
  ) {
    text += template.slice(last, match.index);
    slots.push({
      offset: text.length,
      length: match[2].length,
      order: Number(match[1]),
    });
    text += match[2];
    last = match.index + match[0].length;
  }
  text += template.slice(last);

  return {
    text,
    slots: slots
      .map((slot, index) => ({ ...slot, index }))
      .sort((a, b) => a.order - b.order || a.index - b.index)
      .map(({ offset, length }) => ({ offset, length })),
  };
}

const QUOTE_PREFIX_RE = /^(?:[ \t]*>[ \t]?)*/;

/**
 * Aligns a template's continuation lines with the insertion line: keeps the
 * blockquote prefix and indentation so `else` / `end` land under `alt`.
 */
export function withLineAffinity(template: string, lineText: string): string {
  if (!template.includes("\n")) return template;
  const prefix = QUOTE_PREFIX_RE.exec(lineText)?.[0] ?? "";
  const indent = /^[ \t]*/.exec(lineText.slice(prefix.length))?.[0] ?? "";
  if (!prefix && !indent) return template;

  return template
    .split("\n")
    .map((line, index) => {
      if (index === 0 || line.length === 0) return line;
      return `${prefix}${indent}${line}`;
    })
    .join("\n");
}

/**
 * snippetCompletion for the `.puml` native popup. CM6's `snippet()` already
 * prefixes continuation lines with the base indentation of the insertion
 * line, so the template must stay flat here (pre-indenting would double the
 * indent of `else` / `end` relative to `alt` / `opt`).
 */
export function snippetCompletionWithIndent(
  template: string,
  completion: Completion,
): Completion {
  return {
    ...completion,
    apply: snippet(template),
  };
}

/** Converts relative slot offsets to document positions after insertion. */
function relativeToPos(
  parsed: ParsedSnippet,
  offset: number,
  base: EditorPosition,
): EditorPosition {
  const before = parsed.text.slice(0, offset);
  const lineBreaks = before.split("\n").length - 1;
  if (lineBreaks === 0) {
    return { line: base.line, ch: base.ch + offset };
  }
  return {
    line: base.line + lineBreaks,
    ch: offset - before.lastIndexOf("\n") - 1,
  };
}

export interface SnippetSlotPos {
  line: number;
  ch: number;
  length: number;
}

/** Slots as editor positions, for the Markdown placeholder state machine. */
export function snippetPositions(
  base: EditorPosition,
  parsed: ParsedSnippet,
): SnippetSlotPos[] {
  return parsed.slots.map(({ offset, length }) => {
    const pos = relativeToPos(parsed, offset, base);
    return { line: pos.line, ch: pos.ch, length };
  });
}

interface ActiveField {
  from: number;
  to: number;
}

interface ActiveSnippetState {
  view: EditorView;
  fields: ActiveField[];
  index: number;
}

let activeSnippet: ActiveSnippetState | null = null;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function slotToField(view: EditorView, slot: SnippetSlotPos): ActiveField {
  const doc = view.state.doc;
  const line = doc.line(clamp(slot.line + 1, 1, doc.lines));
  const from = line.from + clamp(slot.ch, 0, line.length);
  const to = clamp(from + slot.length, from, line.to);
  return { from, to };
}

/**
 * Registers the placeholders of a just-applied snippet. Positions are kept as
 * absolute document offsets and updated on every edit, so Tab navigation keeps
 * working after the user types inside the current placeholder.
 */
export function setActiveSnippet(
  slots: SnippetSlotPos[],
  view?: EditorView | null,
): void {
  if (slots.length === 0 || !view) {
    activeSnippet = null;
    return;
  }
  activeSnippet = {
    view,
    fields: slots.map((slot) => slotToField(view, slot)),
    index: 0,
  };
}

export function clearActiveSnippet(): void {
  activeSnippet = null;
}

/**
 * Tab / Shift-Tab between the placeholders of the last accepted snippet.
 * The selection may be the whole placeholder or a caret / selection inside
 * it after editing, so typing a value and pressing Tab still moves to the
 * next placeholder. Returns false (state cleared) when the selection is
 * outside the current placeholder, so normal Tab behavior resumes.
 */
export function handleSnippetTab(view: EditorView, shift: boolean): boolean {
  const state = activeSnippet;
  if (!state) return false;
  if (state.view !== view) {
    activeSnippet = null;
    return false;
  }

  const current = state.fields[state.index];
  if (!current) {
    activeSnippet = null;
    return false;
  }
  const selection = view.state.selection.main;
  if (selection.from < current.from || selection.to > current.to) {
    activeSnippet = null;
    return false;
  }

  const next = shift ? state.index - 1 : state.index + 1;
  if (next < 0) return true;
  if (next >= state.fields.length) {
    const last = state.fields[state.fields.length - 1];
    activeSnippet = null;
    view.dispatch({ selection: { anchor: last.to }, scrollIntoView: true });
    return true;
  }

  state.index = next;
  const target = state.fields[next];
  view.dispatch({
    selection: { anchor: target.from, head: target.to },
    scrollIntoView: true,
  });
  return true;
}

/** Applies a template at `pos` inside a CM6 view (floating-menu selections). */
export function applySnippetInView(
  view: EditorView,
  pos: number,
  template: string,
): void {
  const line = view.state.doc.lineAt(pos);
  const parsed = parseSnippetTemplate(withLineAffinity(template, line.text));
  const base: EditorPosition = { line: line.number - 1, ch: pos - line.from };
  const slots = snippetPositions(base, parsed);

  view.dispatch({
    changes: { from: pos, insert: parsed.text },
    selection: { anchor: pos + parsed.text.length },
  });
  view.focus();

  if (slots.length > 0) {
    const fields = slots.map((slot) => slotToField(view, slot));
    activeSnippet = { view, fields, index: 0 };
    const target = fields[0];
    view.dispatch({
      selection: { anchor: target.from, head: target.to },
      scrollIntoView: true,
    });
  } else {
    activeSnippet = null;
  }
}

let lastFocusedView: EditorView | null = null;

/** The most recently focused Markdown editor, for EditorSuggest selections. */
export function getLastFocusedView(): EditorView | null {
  return lastFocusedView;
}

export function snippetViewTracker(): Extension {
  return ViewPlugin.fromClass(
    class {
      private readonly trackedView: EditorView;

      constructor(view: EditorView) {
        this.trackedView = view;
        lastFocusedView = view;
      }

      update(update: ViewUpdate) {
        if (update.view.hasFocus) {
          lastFocusedView = update.view;
        }
        // Keep placeholder ranges in sync with edits (typing inside a field,
        // deletions, newlines) so Tab navigation follows the edited text.
        if (
          activeSnippet &&
          activeSnippet.view === update.view &&
          update.docChanged
        ) {
          let fields = activeSnippet.fields;
          for (const tr of update.transactions) {
            if (!tr.docChanged) continue;
            const changes = tr.changes;
            fields = fields.map((field) => {
              const from = changes.mapPos(field.from, -1);
              const to = changes.mapPos(field.to, 1);
              return { from: Math.min(from, to), to: Math.max(from, to) };
            });
          }
          activeSnippet.fields = fields;
        }
      }

      destroy() {
        if (lastFocusedView === this.trackedView) {
          lastFocusedView = null;
        }
        if (activeSnippet && activeSnippet.view === this.trackedView) {
          activeSnippet = null;
        }
      }
    },
  );
}
