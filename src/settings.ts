import { App, PluginSettingTab, SettingDefinitionItem } from "obsidian";
import type PlantUmlScribePlugin from "./main";
import { DIAGRAM_TEMPLATES } from "./templates";
import { DEFAULT_STDLIB_SOURCE_URL } from "./stdlib/data";
import { t, templateLabel } from "./i18n";
import type { CopyFormat } from "./utils/copy-format";

/** Code / preview split width, stored as the editor's share of the pane. */
export const DEFAULT_PUML_SPLIT_RATIO = 0.5;
export const MIN_PUML_SPLIT_RATIO = 0.2;
export const MAX_PUML_SPLIT_RATIO = 0.8;

/**
 * Persisted split ratios must stay usable: non-finite or non-numeric values
 * fall back to 1:1 and everything else is clamped to the 20%–80% range.
 */
export function clampPumlSplitRatio(ratio: unknown): number {
  if (typeof ratio !== "number" || !Number.isFinite(ratio)) {
    return DEFAULT_PUML_SPLIT_RATIO;
  }
  return Math.min(
    MAX_PUML_SPLIT_RATIO,
    Math.max(MIN_PUML_SPLIT_RATIO, ratio),
  );
}

export interface PlantUmlScribeSettings {
  takeOverExtensions: boolean;
  previewDebounceMs: number;
  defaultDiagramType: string;
  mdHighlightingEnabled: boolean;
  mdCompletionEnabled: boolean;
  diagramThemeSource: "obsidian" | "diagram";
  diagramAlignment: "left" | "center" | "right";
  enableVaultInclude: boolean;
  stdlibSourceUrl: string;
  pumlSplitRatio: number;
  lastCopyFormat: CopyFormat;
  lastSeenVersion: string;
}

export const DEFAULT_SETTINGS: PlantUmlScribeSettings = {
  takeOverExtensions: true,
  previewDebounceMs: 250,
  defaultDiagramType: "sequence",
  mdHighlightingEnabled: true,
  mdCompletionEnabled: true,
  diagramThemeSource: "obsidian",
  diagramAlignment: "left",
  enableVaultInclude: true,
  stdlibSourceUrl: DEFAULT_STDLIB_SOURCE_URL,
  pumlSplitRatio: DEFAULT_PUML_SPLIT_RATIO,
  lastCopyFormat: "png",
  lastSeenVersion: "",
};

export class PlantUmlScribeSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private readonly plugin: PlantUmlScribePlugin,
  ) {
    super(app, plugin);
  }

  private statusText(): string {
    const active = this.plugin.isTakingOverExtensions;
    const wanted = this.plugin.settings.takeOverExtensions;
    let status = active
      ? t("settings.status.active")
      : t("settings.status.inactive");
    if (active !== wanted) {
      status += t("settings.status.reloadHint");
    }
    return status;
  }

  private stdlibStatusText(): string {
    if (this.plugin.isStdlibLoaded()) {
      return t("settings.stdlib.statusLoaded");
    }
    const error = this.plugin.stdlibError();
    if (error) {
      return t("settings.stdlib.statusError", { message: error });
    }
    return t("settings.stdlib.statusMissing", {
      path: this.plugin.stdlibCachePath(),
    });
  }

  /**
   * Declarative definitions (Obsidian 1.13+): makes the settings searchable
   * in the app's settings search.
   */
  getSettingDefinitions(): SettingDefinitionItem[] {
    if (!this.plugin.isStdlibLoaded()) {
      // A cache file may already exist on disk (e.g. placed manually or from
      // a previous session): pick it up and refresh the status once loaded.
      void this.plugin.loadCachedStdlib().then((loaded) => {
        if (loaded) this.update();
      });
    }
    const templateOptions: Record<string, string> = {};
    for (const template of DIAGRAM_TEMPLATES) {
      templateOptions[template.id] =
        `${templateLabel(template)} (${template.start})`;
    }

    return [
      {
        name: t("settings.takeOver.name"),
        desc: t("settings.takeOver.desc"),
        control: { type: "toggle", key: "takeOverExtensions" },
      },
      { name: t("settings.status.name"), desc: this.statusText() },
      {
        type: "group",
        heading: t("settings.group.preview"),
        items: [
          {
            name: t("settings.debounce.name"),
            desc: t("settings.debounce.desc"),
            control: {
              type: "slider",
              key: "previewDebounceMs",
              min: 0,
              max: 1000,
              step: 50,
              displayFormat: (value) => `${value} ms`,
            },
          },
          {
            name: t("settings.defaultType.name"),
            desc: t("settings.defaultType.desc"),
            control: {
              type: "dropdown",
              key: "defaultDiagramType",
              options: templateOptions,
            },
          },
          {
            name: t("settings.themeSource.name"),
            desc: t("settings.themeSource.desc"),
            control: {
              type: "dropdown",
              key: "diagramThemeSource",
              options: {
                obsidian: t("settings.themeSource.obsidian"),
                diagram: t("settings.themeSource.diagram"),
              },
            },
          },
          {
            name: t("settings.alignment.name"),
            desc: t("settings.alignment.desc"),
            control: {
              type: "dropdown",
              key: "diagramAlignment",
              options: {
                left: t("settings.alignment.left"),
                center: t("settings.alignment.center"),
                right: t("settings.alignment.right"),
              },
            },
          },
        ],
      },
      {
        type: "group",
        heading: t("settings.group.markdownEditor"),
        items: [
          {
            name: t("settings.mdHighlight.name"),
            desc: t("settings.mdHighlight.desc"),
            control: { type: "toggle", key: "mdHighlightingEnabled" },
          },
          {
            name: t("settings.mdCompletion.name"),
            desc: t("settings.mdCompletion.desc"),
            control: { type: "toggle", key: "mdCompletionEnabled" },
          },
        ],
      },
      {
        type: "group",
        heading: t("settings.group.engine"),
        items: [
          {
            name: t("settings.include.name"),
            desc: t("settings.include.desc"),
            control: { type: "toggle", key: "enableVaultInclude" },
          },
          {
            name: t("settings.stdlib.name"),
            desc: this.stdlibStatusText(),
            render: (setting) => {
              setting.addButton((button) =>
                button
                  .setButtonText(t("settings.stdlib.download"))
                  .setCta()
                  .onClick(() => {
                    void this.plugin.downloadStdlib().then(() => this.update());
                  }),
              );
            },
          },
          {
            name: t("settings.stdlib.sourceName"),
            desc: t("settings.stdlib.sourceDesc"),
            control: {
              type: "text",
              key: "stdlibSourceUrl",
              placeholder: DEFAULT_STDLIB_SOURCE_URL,
            },
          },
          {
            name: t("settings.engine.name"),
            desc: t("settings.engine.desc"),
          },
        ],
      },
      {
        type: "group",
        heading: t("settings.group.diagnostics"),
        items: [
          {
            name: t("settings.diagnostics.name"),
            desc: t("settings.diagnostics.desc"),
          },
        ],
      },
      {
        type: "group",
        heading: t("settings.group.maintenance"),
        items: [
          {
            name: t("settings.reload.name"),
            desc: t("settings.reload.desc"),
            render: (setting) => {
              setting.addButton((button) =>
                button
                  .setButtonText(t("settings.reload.button"))
                  .setCta()
                  .onClick(() => void this.plugin.reloadPlugin()),
              );
            },
          },
        ],
      },
      {
        type: "group",
        heading: t("settings.group.updates"),
        items: [
          {
            name: t("settings.version.name"),
            render: (setting) => {
              setting.settingEl.addClass("ps-version-setting");
              setting.controlEl.createSpan({
                cls: "ps-version-value",
                text: this.plugin.manifest.version,
              });
            },
          },
          {
            name: t("settings.updates.name"),
            desc: t("settings.updates.desc"),
            render: (setting) => {
              setting.addButton((button) =>
                button
                  .setButtonText(t("settings.updates.button"))
                  .onClick(() => this.plugin.openRecentReleaseNotes()),
              );
            },
          },
        ],
      },
    ];
  }

  /**
   * Persists declarative-control changes (1.13+). Routes the settings that
   * have runtime side effects through the plugin methods.
   */
  async setControlValue(key: string, value: unknown): Promise<void> {
    if (key === "takeOverExtensions") {
      await this.plugin.updateTakeOverExtensions(Boolean(value));
      this.update();
      return;
    }

    if (key === "diagramThemeSource") {
      this.plugin.settings.diagramThemeSource =
        value === "diagram" ? "diagram" : "obsidian";
      await this.plugin.saveSettings();
      this.plugin.refreshPreviews();
      return;
    }

    if (key === "diagramAlignment") {
      this.plugin.settings.diagramAlignment =
        value === "center" || value === "right" ? value : "left";
      await this.plugin.saveSettings();
      this.plugin.applyAlignmentToOpenContent();
      return;
    }

    if (key === "enableVaultInclude") {
      this.plugin.settings.enableVaultInclude = Boolean(value);
      await this.plugin.saveSettings();
      this.plugin.refreshPreviews();
      return;
    }

    if (key === "stdlibSourceUrl") {
      const trimmed = typeof value === "string" ? value.trim() : "";
      this.plugin.settings.stdlibSourceUrl =
        trimmed || DEFAULT_STDLIB_SOURCE_URL;
      await this.plugin.saveSettings();
      return;
    }

    const settings = this.plugin.settings as unknown as Record<string, unknown>;
    settings[key] = value;
    await this.plugin.saveSettings();
  }
}
