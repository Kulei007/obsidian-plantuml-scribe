import { MarkdownRenderChild, TFile } from "obsidian";
import { t } from "../i18n";
import { injectSvg } from "../rendering/svg-dom";
import { mountFullscreenButton } from "../rendering/fullscreen";
import { openFullscreenExport } from "../rendering/fullscreen-export";
import type PlantUmlScribePlugin from "../main";

export class PumlEmbed extends MarkdownRenderChild {
  private renderToken = 0;

  constructor(
    private readonly plugin: PlantUmlScribePlugin,
    containerEl: HTMLElement,
    private readonly file: TFile,
  ) {
    super(containerEl);
  }

  onload(): void {
    // `interactive-child` keeps Live Preview from replacing the embed with raw
    // text when it is clicked.
    this.containerEl.addClass("ps-embed", "interactive-child");
    this.registerEvent(
      this.plugin.app.vault.on("modify", (file) => {
        if (file.path === this.file.path) {
          void this.render();
        }
      }),
    );
    this.registerEvent(
      this.plugin.app.workspace.on("css-change", () => {
        void this.render();
      }),
    );
    // Reading view calls loadFile() -> load() -> onload(); Live Preview may
    // only run the Component lifecycle (addChild -> load), so render here.
    void this.render();
  }

  /** Obsidian's embed loaders call this; `addChild` may have loaded us already. */
  loadFile(): void {
    this.load();
  }

  onunload(): void {
    this.renderToken++;
    this.containerEl.empty();
  }

  private async render(): Promise<void> {
    const token = ++this.renderToken;
    this.containerEl.empty();
    const container = this.containerEl.createDiv({
      cls: `ps-embed-content ${this.plugin.alignmentClass()}`,
    });

    try {
      const data = await this.plugin.app.vault.cachedRead(this.file);
      if (token !== this.renderToken) return;

      if (!data.trim()) {
        container.createDiv({
          cls: "ps-embed-empty",
          text: t("embed.empty"),
        });
        return;
      }

      const result = await this.plugin.renderPlantUml(data.trim(), {
        sourcePath: this.file.path,
        coalesce: false,
      });
      if (token !== this.renderToken) return;
      if (!result.ok && result.kind === "stale") return;
      if (!result.ok) {
        container.createDiv({
          cls: "ps-error",
          text: result.line
            ? `${t("preview.errorLine", { line: result.line })}: ${result.message}`
            : result.message,
        });
        return;
      }
      if (!injectSvg(container, result.svg)) {
        container.createDiv({
          cls: "ps-error",
          text: "Invalid SVG from PlantUML engine.",
        });
        return;
      }
      mountFullscreenButton(
        this.containerEl,
        () => container.querySelector("svg"),
        this.file.basename,
        (svg) => openFullscreenExport(this.plugin.app, svg, this.file),
      );
    } catch (error) {
      if (token !== this.renderToken) return;
      container.empty();
      container.createDiv({
        cls: "ps-error",
        text: String(error),
      });
    }
  }
}
