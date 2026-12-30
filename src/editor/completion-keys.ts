import {
  acceptCompletion,
  completionStatus,
  hasNextSnippetField,
  hasPrevSnippetField,
  startCompletion,
} from "@codemirror/autocomplete";
import { indentMore } from "@codemirror/commands";
import { Extension, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import type { App } from "obsidian";
import { openFloatingMenu } from "./floating-menu";
import { getFloatingCompletion } from "./completion";
import { handleSnippetTab } from "./snippets";
import { nextLineIndentForDoc } from "./indent-rules";
import { t } from "../i18n";

/**
 * Tab / Enter / Space / `:` completion triggers for PlantUML code.
 * Markdown notes (`scopedToFence`) open the plugin's floating menu; the
 * `.puml` view triggers the native CM6 popup that typing already uses.
 * Keys never fire while a completion popup is open, so accepting a candidate
 * with Enter/Tab still works.
 */
export function createCodeCompletionKeys(
  app: App,
  inPlantUml: (view: EditorView, pos: number) => boolean,
  scopedToFence: boolean,
  getSourcePath?: () => string,
  getCustomStyleClasses?: (code: string, sourcePath: string) => string[],
): Extension {
  // Popup opened by a completion trigger key (Tab / Enter / Space / `:`):
  // Tab only asks for candidates; a following Tab must not silently accept
  // the default first option unless the user typed or navigated the list.
  let completionOpenedByTrigger = false;
  let completionNavigated = false;
  let tabKeyInProgress = false;

  const resetTabPopupGuard = (): void => {
    completionOpenedByTrigger = false;
    completionNavigated = false;
  };

  const eligible = (view: EditorView, allowActivePopup: boolean): boolean => {
    const selection = view.state.selection.main;
    if (!selection.empty) return false;
    if (view.composing) return false;
    if (!allowActivePopup && completionStatus(view.state) === "active") {
      return false;
    }

    const pos = selection.from;
    if (!inPlantUml(view, pos)) return false;
    const line = view.state.doc.lineAt(pos);
    const before = line.text.slice(0, pos - line.from).trimStart();
    if (before.startsWith("'") || before.startsWith("/'")) return false;
    return true;
  };

  /**
   * Accepts the open popup's selected candidate. `acceptCompletion` refuses
   * for 75 ms after the option list refreshed (interactionDelay), so a quick
   * Enter/Tab right after typing would otherwise fall through to a newline or
   * an indent. Retry shortly instead of losing the acceptance.
   */
  const acceptActiveCompletion = (view: EditorView): boolean => {
    if (completionStatus(view.state) !== "active") return false;
    if (acceptCompletion(view)) return true;
    window.setTimeout(() => {
      if (
        view.dom.isConnected &&
        view.hasFocus &&
        completionStatus(view.state) === "active"
      ) {
        acceptCompletion(view);
      }
    }, 90);
    return true;
  };

  /** Newline that keeps indentation and follows block open/close rules. */
  const insertNewlineKeepingIndent = (view: EditorView): void => {
    const pos = view.state.selection.main.from;
    const indent = nextLineIndentForDoc(view.state.doc, pos);
    view.dispatch({
      changes: { from: pos, insert: `\n${indent}` },
      selection: { anchor: pos + 1 + indent.length },
      scrollIntoView: true,
    });
  };

  const fire = (view: EditorView): void => {
    if (!scopedToFence) {
      startCompletion(view);
      return;
    }
    const pos = view.state.selection.main.from;
    const sourcePath =
      (getSourcePath ? getSourcePath() : app.workspace.getActiveFile()?.path) ??
      "";
    const { items, replaceBefore } = getFloatingCompletion(
      view,
      pos,
      app,
      sourcePath,
      getCustomStyleClasses,
    );
    if (items.length > 0) {
      // A single action-only candidate (e.g. the color picker) runs directly.
      if (items.length === 1 && items[0].run && items[0].insert === "") {
        items[0].run(view, pos);
        return;
      }
      // Value/color candidate menus accept the active item with Tab; broad
      // keyword/selector lists keep Tab for indentation.
      const valueDetails = new Set([
        t("completion.skinparamValue"),
        t("completion.colorDetail"),
      ]);
      const isValueMenu = items.every(
        (item) =>
          item.detail !== undefined && valueDetails.has(item.detail),
      );
      openFloatingMenu(view, pos, items, {
        filterable: true,
        tabApplies: isValueMenu,
        replaceBefore,
      });
    }
  };

  const keymapExtension = Prec.highest(
    keymap.of([
      {
        key: "ArrowDown",
        run: (view) => {
          if (completionStatus(view.state) === "active") completionNavigated = true;
          return false;
        },
      },
      {
        key: "ArrowUp",
        run: (view) => {
          if (completionStatus(view.state) === "active") completionNavigated = true;
          return false;
        },
      },
      {
        key: "PageDown",
        run: (view) => {
          if (completionStatus(view.state) === "active") completionNavigated = true;
          return false;
        },
      },
      {
        key: "PageUp",
        run: (view) => {
          if (completionStatus(view.state) === "active") completionNavigated = true;
          return false;
        },
      },
      {
        key: "Tab",
        run: (view) => {
          // Markdown editors: Tab walks the placeholders of the last
          // accepted snippet before any other Tab behavior.
          if (handleSnippetTab(view, false)) return true;
          if (!eligible(view, true)) return false;
          // Inside an active snippet Tab moves to the next placeholder.
          if (
            hasNextSnippetField(view.state) ||
            hasPrevSnippetField(view.state)
          ) {
            return false;
          }
          // Popup opened by a trigger key (Tab/Enter/Space/`:`): another Tab
          // indents instead of accepting the default first candidate.
          // Accepting resumes after typing or explicit arrow navigation.
          if (
            completionStatus(view.state) === "active" &&
            completionOpenedByTrigger &&
            !completionNavigated
          ) {
            tabKeyInProgress = true;
            indentMore(view);
            tabKeyInProgress = false;
            fire(view);
            return true;
          }
          // An open popup hands Tab its selected candidate; otherwise Tab
          // indents and re-opens completion.
          if (acceptActiveCompletion(view)) {
            resetTabPopupGuard();
            return true;
          }
          tabKeyInProgress = true;
          indentMore(view);
          tabKeyInProgress = false;
          fire(view);
          if (!scopedToFence) {
            completionOpenedByTrigger = true;
            completionNavigated = false;
          }
          return true;
        },
      },
      {
        key: "Enter",
        run: (view) => {
          if (!eligible(view, true)) return false;
          if (acceptActiveCompletion(view)) {
            resetTabPopupGuard();
            return true;
          }
          insertNewlineKeepingIndent(view);
          fire(view);
          if (!scopedToFence) {
            completionOpenedByTrigger = true;
            completionNavigated = false;
          }
          return true;
        },
      },
      {
        key: "Space",
        run: (view) => {
          if (!eligible(view, false)) return false;
          const pos = view.state.selection.main.from;
          view.dispatch({
            changes: { from: pos, insert: " " },
            selection: { anchor: pos + 1 },
          });
          fire(view);
          if (!scopedToFence) {
            completionOpenedByTrigger = true;
            completionNavigated = false;
          }
          return true;
        },
      },
      {
        key: ":",
        run: (view) => {
          if (!eligible(view, false)) return false;
          const pos = view.state.selection.main.from;
          view.dispatch({
            changes: { from: pos, insert: ":" },
            selection: { anchor: pos + 1 },
          });
          fire(view);
          if (!scopedToFence) {
            completionOpenedByTrigger = true;
            completionNavigated = false;
          }
          return true;
        },
      },
      {
        key: "Shift-Tab",
        run: (view: EditorView) => handleSnippetTab(view, true),
      },
    ]),
  );

  const guardListener = EditorView.updateListener.of((update) => {
    if (!completionOpenedByTrigger && !completionNavigated) return;
    if (tabKeyInProgress) return;
    if (update.docChanged || completionStatus(update.state) === null) {
      resetTabPopupGuard();
    }
  });

  return [keymapExtension, guardListener];
}
