import { MarkdownRenderChild, MarkdownPostProcessorContext, TFile } from "obsidian";
import type PlantUmlScribePlugin from "../main";
import { injectSvg } from "./svg-dom";
import {
  mountFullscreenButton,
  removeFullscreenButton,
} from "./fullscreen";
import { openFullscreenExport } from "./fullscreen-export";
import { t } from "../i18n";

function showBlockError(
  container: HTMLElement,
  line: number | undefined,
  message: string,
): void {
  container.empty();
  const card = container.createDiv({ cls: "ps-error ps-block-error" });
  card.createDiv({ cls: "ps-error-title", text: t("block.errorTitle") });
  if (line !== undefined) {
    card.createDiv({
      cls: "ps-error-line",
      text: t("preview.errorLine", { line }),
    });
  }
  card.createDiv({ cls: "ps-error-message", text: message });
}

function createBlockHandler(plugin: PlantUmlScribePlugin) {
  return (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext): void => {
    el.addClass("ps-block");
    const container = el.createDiv({
      cls: `ps-block-content ${plugin.alignmentClass()}`,
    });
    const child = new MarkdownRenderChild(el);
    ctx.addChild(child);
    const sourcePath = ctx.sourcePath ?? "";
    const sourceFile = (() => {
      const vaultFile = sourcePath
        ? plugin.app.vault.getAbstractFileByPath(sourcePath)
        : null;
      if (vaultFile instanceof TFile) return vaultFile;
      return plugin.app.workspace.getActiveFile();
    })();

    const render = async () => {
      const code = source.trim();
      if (!code) {
        removeFullscreenButton(el);
        container.empty();
        container.createDiv({ cls: "ps-block-empty", text: t("block.empty") });
        return;
      }
      if (!container.querySelector("svg")) {
        container.empty();
        container.createDiv({ cls: "ps-block-loading", text: t("preview.loading") });
      }
      const result = await plugin.renderPlantUml(code, {
        sourcePath,
        coalesce: false,
      });
      if (!result.ok && result.kind === "stale") return;
      if (!result.ok) {
        removeFullscreenButton(el);
        showBlockError(container, result.line, result.message);
        return;
      }
      const svg = injectSvg(container, result.svg);
      if (!svg) {
        removeFullscreenButton(el);
        showBlockError(container, undefined, "Invalid SVG from PlantUML engine.");
        return;
      }
      mountFullscreenButton(
        el,
        () => container.querySelector("svg"),
        undefined,
        (svg) => openFullscreenExport(plugin.app, svg, sourceFile, "diagram"),
      );
    };

    child.registerEvent(
      plugin.app.workspace.on("css-change", () => {
        void render();
      }),
    );
    void render();
  };
}

/**
 * Renders ```plantuml / ```puml code blocks everywhere Markdown is rendered
 * (reading view and Live Preview) with the bundled @plantuml/core engine.
 */
export function registerPlantUmlBlocks(plugin: PlantUmlScribePlugin): void {
  const handler = createBlockHandler(plugin);
  plugin.registerMarkdownCodeBlockProcessor("plantuml", handler);
  plugin.registerMarkdownCodeBlockProcessor("puml", handler);
}
