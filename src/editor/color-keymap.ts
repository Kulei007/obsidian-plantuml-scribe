import { closeCompletion } from "@codemirror/autocomplete";
import { Extension, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { isInPlantUmlContent } from "./puml-fence";
import { openColorMenu } from "./color-menu";
import type PlantUmlScribePlugin from "../main";

/**
 * Unified color entry for PlantUML code in both Markdown notes and `.puml`
 * files: `#` opens the swatch menu and inserts a `#RRGGBB` / `#RRGGBBAA`
 * PlantUML color. PlantUML has no `rgb()`/`rgba()` source syntax, so there is
 * no component-chain handler.
 */
export function createColorKeymap(
  plugin: PlantUmlScribePlugin,
  inPlantUml: (view: EditorView, pos: number) => boolean,
): Extension {
  return Prec.highest(
    keymap.of([
      {
        key: "#",
        run: (view) => {
          // A non-empty selection is allowed: picking a color replaces it.
          const selection = view.state.selection.main;
          const pos = selection.from;
          if (!inPlantUml(view, pos)) return false;

          // The completion popup may still be open from typing: close it so
          // the color menu is not stacked on top of a second window.
          closeCompletion(view);
          openColorMenu({
            app: plugin.app,
            view,
            pos,
            showManualHash: true,
          });
          return true;
        },
      },
    ]),
  );
}

/** Keymap scoped to PlantUML fences inside Markdown editors. */
export function mdColorKeymap(plugin: PlantUmlScribePlugin): Extension {
  return createColorKeymap(plugin, (view, pos) =>
    isInPlantUmlContent(view.state, pos),
  );
}
