import {
  Editor,
  Menu,
  Notice,
  Plugin,
  TAbstractFile,
  TFile,
  TFolder,
  normalizePath,
} from "obsidian";
import { PumlView, VIEW_TYPE_PUML } from "./views/puml-view";
import { DiagramTypeModal } from "./modals/diagram-type-modal";
import { ColorPickerModal } from "./modals/color-picker-modal";
import { WhatsNewModal } from "./modals/whats-new-modal";
import {
  buildPlantUmlBlock,
  DiagramTemplate,
  DIAGRAM_TEMPLATES,
  findTemplateById,
  templateDocument,
} from "./templates";
import { mdPlantUmlSupport } from "./editor/md-plantuml";
import { mdPlantUmlClipboardNormalization } from "./editor/plantuml-clipboard";
import { mdBlockEditorUi } from "./editor/md-block-ui";
import { PlantUmlEditorSuggest } from "./editor/editor-suggest";
import { mdColorKeymap } from "./editor/color-keymap";
import { mdColorSwatches } from "./editor/color-swatches";
import { createCodeCompletionKeys } from "./editor/completion-keys";
import { floatingMenuTypingFilter } from "./editor/floating-menu";
import { snippetViewTracker } from "./editor/snippets";
import {
  extractCustomStyleClassesWithIncludes,
  extractSymbolsWithIncludes,
} from "./editor/include-symbols";
import type { PlantUmlSymbol } from "./analysis/symbols";
import {
  canonicalQuotePrefix,
  isInPlantUmlContent,
  scanPumlFences,
} from "./editor/puml-fence";
import { registerPlantUmlBlocks } from "./rendering/md-blocks";
import {
  closeFullscreenDiagram,
  mountFullscreenButton,
} from "./rendering/fullscreen";
import { openFullscreenExport } from "./rendering/fullscreen-export";
import {
  applyDefaultFont,
  buildDiagramFontStack,
  mapErrorLineAfterInjection,
  sanitizeFontStack,
} from "./rendering/default-font";
import { plantUmlEngine, PlantUmlRenderResult } from "./rendering/plantuml-engine";
import {
  DEFAULT_STDLIB_SOURCE_URL,
  FALLBACK_STDLIB_SOURCE_URL,
  isStdlibRegistered,
  isSupportedStdlib as isSupportedStdlibLib,
  stdlibLibsUsedByCode,
} from "./stdlib/data";
import { StdlibLoadOutcome, StdlibManager } from "./stdlib/manager";
import {
  clampPumlSplitRatio,
  DEFAULT_SETTINGS,
  PlantUmlScribeSettingTab,
  PlantUmlScribeSettings,
} from "./settings";
import { t } from "./i18n";
import {
  hydrateCopyFormat,
  normalizeCopyFormat,
  subscribeCopyFormat,
} from "./utils/copy-format";
import { formatPlantUmlColor } from "./colors";
import { PumlEmbed } from "./embeds/puml-embed";
import {
  compareVersions,
  type ReleaseNotesQuery,
  UPDATE_NOTICE_DELAY_MS,
} from "./release-notes";
import { UpdateNotesService } from "./update-notes-service";
import { showUpdateNotice } from "./update-notice";

const PUML_EXTENSIONS = ["puml", "plantuml", "pu"];

interface ViewRegistryLike {
  unregisterExtensions?: (extensions: string[]) => void;
}

interface PluginManagerLike {
  disablePlugin?: (id: string) => Promise<void>;
  enablePlugin?: (id: string) => Promise<void>;
}

interface EmbedContextLike {
  containerEl?: HTMLElement;
  el?: HTMLElement;
  sourcePath?: string;
}

type EmbedCreatorLike = (context: EmbedContextLike, file: TFile) => PumlEmbed;

interface EmbedRegistryLike {
  registerExtension?: (extension: string, creator: EmbedCreatorLike) => void;
  registerExtensions?: (extensions: string[], creator: EmbedCreatorLike) => void;
  unregisterExtension?: (extension: string) => void;
  unregisterExtensions?: (extensions: string[]) => void;
}

interface GlobalsLike {
  PLANTUML_FILE_LOADER?: unknown;
  PLANTUML_STDLIB_LOADER?: unknown;
  [key: string]: unknown;
}

/** Normalizes a vault-relative path; returns null when it escapes the vault. */
export function normalizeVaultPath(input: string): string | null {
  const parts = input.replace(/\\/g, "/").split("/");
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (out.length === 0) return null;
      out.pop();
      continue;
    }
    out.push(part);
  }
  return out.join("/");
}

function dirnameVault(path: string): string {
  const normalized = path.replace(/\\/g, "/");
  const index = normalized.lastIndexOf("/");
  return index < 0 ? "" : normalized.slice(0, index);
}

export default class PlantUmlScribePlugin extends Plugin {
  settings: PlantUmlScribeSettings = { ...DEFAULT_SETTINGS };
  /** 代码 / 预览 mode for md PlantUML code block editing widgets. */
  mdBlockMode: "code" | "preview" = "code";
  private extensionsRegistered = false;
  private embedRegistry: EmbedRegistryLike | null = null;
  private previousFileLoader: unknown = undefined;
  private stdlibManager: StdlibManager | null = null;
  private previousStdlibLoader: unknown = undefined;
  private stdlibLoaderRef: unknown = undefined;
  private readonly updateNotes = new UpdateNotesService();
  private unloading = false;
  /** Text cache for local `!include` targets, used by symbol completion. */
  private readonly includeTextCache = new Map<string, string>();
  private readonly includeTextPending = new Set<string>();
  /** Bumped whenever the include text cache changes (invalidates symbol caches). */
  includeCacheVersion = 0;

  get isTakingOverExtensions(): boolean {
    return this.extensionsRegistered;
  }

  async onload(): Promise<void> {
    this.unloading = false;
    await this.loadSettings();
    hydrateCopyFormat(this.settings.lastCopyFormat);
    this.register(
      subscribeCopyFormat((format) => {
        if (this.settings.lastCopyFormat === format) return;
        this.settings.lastCopyFormat = format;
        void this.saveSettings();
      }),
    );
    this.installFileLoader();
    this.stdlibManager = new StdlibManager({
      adapter: this.app.vault.adapter,
      getPluginDir: () => this.pluginDir(),
      getSourceUrls: () => this.stdlibSourceUrls(),
      onDownloaded: () => {
        new Notice(t("notice.stdlibDownloaded"));
        window.setTimeout(() => this.refreshPreviews(), 0);
      },
      onDownloadFailed: (_lib, message) => {
        new Notice(t("notice.stdlibDownloadFailed", { message }));
      },
    });
    this.installStdlibLoader();
    void this.loadCachedStdlib();

    this.registerView(VIEW_TYPE_PUML, (leaf) => new PumlView(leaf, this));
    if (this.settings.takeOverExtensions) {
      this.registerPumlExtensions();
    }

    this.addSettingTab(new PlantUmlScribeSettingTab(this.app, this));

    // Markdown editor enhancements are scoped to plantuml / puml fences only.
    this.registerEditorExtension(mdPlantUmlSupport(() => this.settings, this));
    this.registerEditorExtension(mdPlantUmlClipboardNormalization());
    this.registerEditorExtension(mdBlockEditorUi(this));
    this.registerEditorExtension(mdColorKeymap(this));
    this.registerEditorExtension(mdColorSwatches(this.app));
    this.registerEditorExtension(floatingMenuTypingFilter());
    this.registerEditorExtension(
      createCodeCompletionKeys(
        this.app,
        (view, pos) => isInPlantUmlContent(view.state, pos),
        true,
        undefined,
        (code, path) => this.customStyleClassesForSource(code, path),
      ),
    );
    this.registerEditorExtension(snippetViewTracker());
    this.registerEditorSuggest(new PlantUmlEditorSuggest(this));
    registerPlantUmlBlocks(this);

    this.registerPumlEmbeds();

    this.addCommand({
      id: "insert-plantuml-diagram",
      name: t("command.insertDiagram"),
      editorCallback: (editor) => this.insertDiagram(editor),
    });

    this.addCommand({
      id: "new-plantuml-file",
      name: t("command.newFile"),
      callback: () => void this.createPlantUmlFile(),
    });

    this.addCommand({
      id: "change-plantuml-type",
      name: t("command.changeType"),
      editorCallback: (editor) => this.changeType(editor),
    });

    this.addCommand({
      id: "insert-plantuml-color",
      name: t("command.insertColor"),
      editorCallback: (editor) => this.insertColor(editor),
    });

    this.addRibbonIcon("workflow", t("ribbon.newFile"), () => {
      void this.createPlantUmlFile();
    });

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu: Menu, file) => {
        const folder = this.resolveMenuFolder(file);
        if (folder === null) return;
        menu.addItem((item) =>
          item
            .setTitle(t("fileMenu.newPlantUml"))
            .setIcon("workflow")
            .setSection("action-primary")
            .onClick(() => void this.createPlantUmlFile(folder)),
        );
      }),
    );
    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        this.invalidateIncludeText(file.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        this.invalidateIncludeText(file.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        this.invalidateIncludeText(file.path);
        this.invalidateIncludeText(oldPath);
      }),
    );

    this.scheduleUpdateNoticeCheck();
  }

  onunload(): void {
    this.unloading = true;
    closeFullscreenDiagram();
    if (this.embedRegistry) {
      try {
        if (typeof this.embedRegistry.unregisterExtensions === "function") {
          this.embedRegistry.unregisterExtensions(PUML_EXTENSIONS);
        } else if (typeof this.embedRegistry.unregisterExtension === "function") {
          for (const extension of PUML_EXTENSIONS) {
            this.embedRegistry.unregisterExtension(extension);
          }
        }
      } catch {
        // Ignore unregister failures on shutdown.
      }
      this.embedRegistry = null;
    }

    const holder = window as unknown as GlobalsLike;
    if (holder.PLANTUML_FILE_LOADER === this.fileLoaderRef) {
      if (this.previousFileLoader === undefined) {
        delete holder.PLANTUML_FILE_LOADER;
      } else {
        holder.PLANTUML_FILE_LOADER = this.previousFileLoader;
      }
    }
    if (holder.PLANTUML_STDLIB_LOADER === this.stdlibLoaderRef) {
      if (this.previousStdlibLoader === undefined) {
        delete holder.PLANTUML_STDLIB_LOADER;
      } else {
        holder.PLANTUML_STDLIB_LOADER = this.previousStdlibLoader;
      }
    }
    this.stdlibManager = null;
  }

  private fileLoaderRef: unknown = undefined;

  async loadSettings(): Promise<void> {
    const data = (await this.loadData()) as Partial<PlantUmlScribeSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, data ?? {});
    this.settings.pumlSplitRatio = clampPumlSplitRatio(
      this.settings.pumlSplitRatio,
    );
    this.settings.lastCopyFormat = normalizeCopyFormat(
      this.settings.lastCopyFormat,
    );
    if (!["left", "center", "right"].includes(this.settings.diagramAlignment)) {
      this.settings.diagramAlignment = "left";
    }
    if (typeof this.settings.lastSeenVersion !== "string") {
      this.settings.lastSeenVersion = "";
    }
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  /** Opens release notes loaded from GitHub only when the user asks for them. */
  openWhatsNew(query: ReleaseNotesQuery): void {
    new WhatsNewModal(
      this.app,
      this.updateNotes,
      query,
      this.manifest.version,
    ).open();
  }

  openRecentReleaseNotes(): void {
    this.openWhatsNew({ kind: "recent" });
  }

  private scheduleUpdateNoticeCheck(): void {
    this.app.workspace.onLayoutReady(() => {
      if (this.unloading) return;
      const timer = window.setTimeout(() => {
        if (!this.unloading) void this.checkForUpdateNotice();
      }, UPDATE_NOTICE_DELAY_MS);
      this.register(() => window.clearTimeout(timer));
    });
  }

  private async checkForUpdateNotice(): Promise<void> {
    const currentVersion = this.manifest.version;
    const previousVersion = this.settings.lastSeenVersion;
    if (!previousVersion) {
      await this.rememberCurrentVersion(currentVersion);
      return;
    }

    const comparison = compareVersions(currentVersion, previousVersion);
    if (comparison === null || comparison <= 0) {
      if (previousVersion !== currentVersion) {
        await this.rememberCurrentVersion(currentVersion);
      }
      return;
    }

    await this.rememberCurrentVersion(currentVersion);
    if (this.unloading) return;
    showUpdateNotice(this, currentVersion, () => {
      this.openWhatsNew({
        kind: "updated",
        fromVersion: previousVersion,
        throughVersion: currentVersion,
      });
    });
  }

  private async rememberCurrentVersion(version: string): Promise<void> {
    this.settings.lastSeenVersion = version;
    try {
      await this.saveSettings();
    } catch (error) {
      console.error("PlantUML Scribe: failed to save last seen version", error);
    }
  }

  /** Whether Obsidian currently uses a dark appearance. */
  isDark(): boolean {
    return activeDocument.body.classList.contains("theme-dark");
  }

  /**
   * Renders PlantUML code through the bundled engine. `diagramThemeSource`
   * decides the `dark` option: `obsidian` follows the app appearance,
   * `diagram` keeps the light palette so `!theme` / `skinparam` decide.
   * Standard libraries referenced as `<Lib/...>` are prepared first (cached
   * plugin `lib/<lib>.json` or downloaded on first use).
   */
  async renderPlantUml(
    code: string,
    options: { sourcePath?: string; coalesce?: boolean } = {},
  ): Promise<PlantUmlRenderResult> {
    const font = applyDefaultFont(code, this.diagramFontStack());
    await this.prepareStdlib(code);
    const dark =
      this.settings.diagramThemeSource === "diagram" ? false : this.isDark();
    const result = await plantUmlEngine.render(font.code, {
      dark,
      coalesce: options.coalesce,
      sourcePath: options.sourcePath ?? "",
    });
    if (!result.ok && result.kind === "diagram-error") {
      const line = mapErrorLineAfterInjection(result.line, font);
      if (line !== result.line) return { ...result, line };
    }
    return result;
  }

  /**
   * Default diagram font stack from Obsidian's appearance settings: Latin
   * characters use the Monospace font, CJK characters use the Text font.
   */
  private diagramFontStack(): string {
    return buildDiagramFontStack(
      this.vaultConfig("textFontFamily"),
      this.vaultConfig("monospaceFontFamily"),
    );
  }

  private vaultConfig(key: string): string {
    try {
      const vault = this.app.vault as unknown as {
        getConfig?: (key: string) => unknown;
      };
      if (typeof vault.getConfig !== "function") return "";
      return sanitizeFontStack(vault.getConfig(key));
    } catch {
      return "";
    }
  }

  private async prepareStdlib(code: string): Promise<void> {
    const manager = this.stdlibManager;
    if (!manager) return;
    for (const lib of stdlibLibsUsedByCode(code)) {
      if (!isSupportedStdlibLib(lib) || isStdlibRegistered(lib)) continue;
      try {
        await manager.ensure(lib);
      } catch {
        // Download failures surface through the engine's include error.
      }
    }
  }

  private pluginDir(): string {
    if (this.manifest.dir) return this.manifest.dir;
    const configDir = this.app.vault.configDir;
    return `${configDir}/plugins/${this.manifest.id}`;
  }

  private stdlibSourceUrls(): string[] {
    const configured = (this.settings.stdlibSourceUrl ?? "").trim();
    if (configured && configured !== DEFAULT_STDLIB_SOURCE_URL) {
      return [configured];
    }
    return [DEFAULT_STDLIB_SOURCE_URL, FALLBACK_STDLIB_SOURCE_URL];
  }

  isSupportedStdlib(lib: string): boolean {
    return isSupportedStdlibLib(lib);
  }

  isStdlibLoaded(lib = "c4"): boolean {
    return isStdlibRegistered(lib);
  }

  stdlibError(lib = "c4"): string | null {
    return this.stdlibManager?.lastError(lib) ?? null;
  }

  /** Cache file location shown in the settings status. */
  stdlibCachePath(lib = "c4"): string {
    return (
      this.stdlibManager?.cachePath(lib) ??
      `${this.pluginDir()}/lib/${lib}.json`
    );
  }

  /** Loads `<plugin>/lib/<lib>.json` into the engine globals (no network). */
  async loadCachedStdlib(lib = "c4"): Promise<boolean> {
    const manager = this.stdlibManager;
    if (!manager) return false;
    try {
      return await manager.loadCached(lib);
    } catch {
      return false;
    }
  }

  /** Manual "download / update" action from the settings tab. */
  async downloadStdlib(lib = "c4"): Promise<StdlibLoadOutcome> {
    const manager = this.stdlibManager;
    if (!manager) return { ok: false, message: "Plugin is not ready." };
    return manager.forceDownload(lib);
  }

  /**
   * Intercepts the engine's stdlib bundle loader so only downloaded JSON data
   * is used (no remote scripts): `<C4/...>` includes resolve from the C4 data,
   * anything else fails with a clear message.
   */
  private installStdlibLoader(): void {
    const holder = window as unknown as GlobalsLike;
    this.previousStdlibLoader = holder.PLANTUML_STDLIB_LOADER;

    const loader = (
      url: unknown,
      ok: () => void,
      err: (message: string) => void,
    ): void => {
      const match = /(?:^|\/)([A-Za-z0-9_.-]+)\.min\.js(?:[?#].*)?$/i.exec(
        String(url),
      );
      const lib = match ? match[1].toLowerCase() : "";
      const manager = this.stdlibManager;
      if (!lib || !manager || !isSupportedStdlibLib(lib)) {
        err(
          `Standard library ${lib ? "<" + lib + ">" : String(url)} is not available in this version.`,
        );
        return;
      }
      void manager.ensure(lib).then((outcome) => {
        if (outcome.ok) ok();
        else err(outcome.message);
      });
    };

    this.stdlibLoaderRef = loader;
    holder.PLANTUML_STDLIB_LOADER = loader;
  }

  /** Source path used for linters in Markdown notes (relative includes). */
  activeNotePath(): string {
    return this.app.workspace.getActiveFile()?.path ?? "";
  }

  /** CSS class applied to rendered blocks/embeds for the alignment setting. */
  alignmentClass(): string {
    return `ps-align-${this.settings.diagramAlignment}`;
  }

  /** Updates alignment classes on already rendered blocks and embeds. */
  applyAlignmentToOpenContent(): void {
    const selector = ".ps-block-content, .ps-embed-content";
    const docs = new Set<Document>();
    docs.add(activeDocument);
    this.app.workspace.iterateAllLeaves((leaf) => {
      const doc = leaf.view?.containerEl?.ownerDocument;
      if (doc) docs.add(doc);
    });
    for (const doc of docs) {
      doc.querySelectorAll<HTMLElement>(selector).forEach((element) => {
        element.classList.remove(
          "ps-align-left",
          "ps-align-center",
          "ps-align-right",
        );
        element.classList.add(this.alignmentClass());
      });
    }
  }

  /**
   * Resolves an `!include` target to a file inside the vault, or null when it
   * is disabled, escapes the vault, or the file does not exist.
   */
  resolveIncludeVaultPath(
    path: string,
    from: string | null,
    sourcePath: string,
  ): string | null {
    if (!this.settings.enableVaultInclude) return null;
    const cleaned = path.trim().replace(/\\/g, "/");
    if (!cleaned || cleaned.startsWith("<") || /^[a-z][a-z0-9+.-]*:\/\//i.test(cleaned)) {
      return null;
    }

    const baseDir = from !== null ? dirnameVault(from) : dirnameVault(sourcePath);
    const relative = cleaned.startsWith("/")
      ? normalizeVaultPath(cleaned.slice(1))
      : normalizeVaultPath(baseDir ? `${baseDir}/${cleaned}` : cleaned);
    const rootRelative = normalizeVaultPath(cleaned.replace(/^\/+/, ""));

    const candidates: string[] = [];
    const push = (candidate: string | null) => {
      if (!candidate) return;
      if (!candidates.includes(candidate)) candidates.push(candidate);
      if (!/\.[a-z0-9]+$/i.test(candidate) && !candidates.includes(`${candidate}.puml`)) {
        candidates.push(`${candidate}.puml`);
      }
    };
    push(relative);
    push(rootRelative);

    for (const candidate of candidates) {
      if (this.app.vault.getAbstractFileByPath(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  /** Existence probe used by the static `!include` check. */
  includeExists(path: string, from: string | null, sourcePath: string): boolean {
    return this.resolveIncludeVaultPath(path, from, sourcePath) !== null;
  }

  /**
   * Synchronous cache read of a vault file used as a local `!include` target.
   * The first call schedules an async read and returns null; once the read
   * settles the cache version bumps so symbol caches refresh on the next
   * completion request.
   */
  getIncludeTextCached(path: string): string | null {
    const cached = this.includeTextCache.get(path);
    if (cached !== undefined) return cached;
    if (!this.includeTextPending.has(path)) {
      this.includeTextPending.add(path);
      void this.app.vault.adapter.read(path).then(
        (text) => {
          this.includeTextPending.delete(path);
          this.includeTextCache.set(path, text);
          this.includeCacheVersion++;
        },
        () => {
          this.includeTextPending.delete(path);
        },
      );
    }
    return null;
  }

  invalidateIncludeText(path: string): void {
    if (this.includeTextCache.delete(path)) this.includeCacheVersion++;
  }

  /** Symbols of `code` plus locally included files, for completion and hover. */
  symbolsForSource(code: string, sourcePath: string): PlantUmlSymbol[] {
    return extractSymbolsWithIncludes(code, sourcePath, (target, from) => {
      const resolved = this.resolveIncludeVaultPath(target, from, sourcePath);
      if (!resolved) return null;
      const text = this.getIncludeTextCached(resolved);
      return text === null ? null : { path: resolved, text };
    });
  }

  /**
   * Custom style classes (`.aaa`) defined in `code` or in any locally
   * included file, for style-class and stereotype-tag completion.
   */
  customStyleClassesForSource(code: string, sourcePath: string): string[] {
    return extractCustomStyleClassesWithIncludes(
      code,
      sourcePath,
      (target, from) => {
        const resolved = this.resolveIncludeVaultPath(target, from, sourcePath);
        if (!resolved) return null;
        const text = this.getIncludeTextCached(resolved);
        return text === null ? null : { path: resolved, text };
      },
    );
  }

  /** Installs the engine's local-file loader hook for vault `!include`. */
  private installFileLoader(): void {
    const holder = window as unknown as GlobalsLike;
    this.previousFileLoader = holder.PLANTUML_FILE_LOADER;

    const loader = (
      path: string,
      from: string | null,
      ok: (id: string, text: string) => void,
      err: (message: string) => void,
    ): void => {
      if (!this.settings.enableVaultInclude) {
        err(`Cannot include ${path} (vault includes are disabled)`);
        return;
      }
      const sourcePath = plantUmlEngine.activeSourcePath;
      const resolved = this.resolveIncludeVaultPath(path, from, sourcePath);
      if (!resolved) {
        err(`Cannot include ${path}`);
        return;
      }
      void this.app.vault.adapter.read(resolved).then(
        (text) => ok(resolved, text),
        (error: unknown) =>
          err(error instanceof Error ? error.message : String(error)),
      );
    };

    this.fileLoaderRef = loader;
    holder.PLANTUML_FILE_LOADER = loader;
  }

  private resolveMenuFolder(file: TAbstractFile): string | null {
    if (file instanceof TFolder) {
      return file.isRoot() ? "" : file.path;
    }
    return null;
  }

  /** Re-renders open `.puml` previews (e.g. after theme/include changes). */
  refreshPreviews(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_PUML)) {
      const view = leaf.view;
      if (view instanceof PumlView) {
        view.refreshPreview();
      }
    }
    this.app.workspace.trigger("css-change");
  }

  async updateTakeOverExtensions(value: boolean): Promise<void> {
    this.settings.takeOverExtensions = value;
    await this.saveSettings();
    this.applyTakeOverExtensions(value);
  }

  async reloadPlugin(): Promise<void> {
    // Reloading only this plugin while its own settings tab is open leaves
    // the settings page on a destroyed tab (blank). Reload the whole app
    // through the core command instead; fall back to a plugin-only reload.
    const commands = (
      this.app as unknown as {
        commands?: { executeCommandById?: (id: string) => boolean };
      }
    ).commands;
    if (commands?.executeCommandById?.("app:reload")) {
      return;
    }

    const manager = (this.app as unknown as { plugins?: PluginManagerLike }).plugins;
    if (!manager?.disablePlugin || !manager?.enablePlugin) {
      new Notice(t("notice.reloadUnavailable"));
      return;
    }

    try {
      await manager.disablePlugin(this.manifest.id);
      await manager.enablePlugin(this.manifest.id);
    } catch (error) {
      console.error("PlantUML Scribe: failed to reload the plugin", error);
      new Notice(t("notice.reloadFailed"));
    }
  }

  private registerPumlExtensions(): void {
    if (this.extensionsRegistered) return;
    this.registerExtensions(PUML_EXTENSIONS, VIEW_TYPE_PUML);
    this.extensionsRegistered = true;
  }

  private applyTakeOverExtensions(enabled: boolean): void {
    if (enabled) {
      if (this.extensionsRegistered) return;
      this.registerPumlExtensions();
      new Notice(t("notice.takeOverEnabled"));
      return;
    }

    if (!this.extensionsRegistered) return;

    const registry = (this.app as unknown as { viewRegistry?: ViewRegistryLike })
      .viewRegistry;
    if (!registry?.unregisterExtensions) {
      new Notice(t("notice.takeOverCannotRelease"));
      return;
    }

    try {
      registry.unregisterExtensions(PUML_EXTENSIONS);
      this.extensionsRegistered = false;
      new Notice(t("notice.takeOverDisabled"));
    } catch (error) {
      console.error("PlantUML Scribe: failed to unregister extensions", error);
      new Notice(t("notice.takeOverReleaseFailed"));
    }
  }

  private registerPumlEmbeds(): void {
    const registry = (this.app as unknown as { embedRegistry?: EmbedRegistryLike })
      .embedRegistry;

    const creator: EmbedCreatorLike = (context, file) => {
      const containerEl = context.containerEl ?? context.el;
      if (!containerEl) {
        throw new Error("PlantUML Scribe: embed container is unavailable.");
      }
      containerEl.dataset.plantumlScribe = "done";
      return new PumlEmbed(this, containerEl, file);
    };

    if (registry) {
      try {
        if (typeof registry.registerExtensions === "function") {
          try {
            registry.unregisterExtensions?.(PUML_EXTENSIONS);
          } catch {
            // Ignore stale registrations from a previous session.
          }
          registry.registerExtensions(PUML_EXTENSIONS, creator);
          this.embedRegistry = registry;
        } else if (typeof registry.registerExtension === "function") {
          for (const extension of PUML_EXTENSIONS) {
            try {
              registry.unregisterExtension?.(extension);
            } catch {
              // Ignore stale registrations from a previous session.
            }
            registry.registerExtension(extension, creator);
          }
          this.embedRegistry = registry;
        }
      } catch (error) {
        console.error("PlantUML Scribe: failed to register embed extensions", error);
        this.embedRegistry = null;
      }
    }

    // Safety net for reading view; also the only path on Obsidian versions
    // without the embed registry.
    this.registerMarkdownPostProcessor(async (el, ctx) => {
      const embeds = Array.from(
        el.querySelectorAll<HTMLElement>(".internal-embed"),
      );

      for (const embed of embeds) {
        const rawSrc =
          embed.getAttribute("src") ??
          embed.getAttribute("data-src") ??
          embed.getAttribute("alt") ??
          "";
        const linkpath = rawSrc.split("#")[0].split("|")[0].trim();
        if (!/\.(puml|plantuml|pu)$/i.test(linkpath)) continue;
        if (embed.dataset.plantumlScribe === "done") continue;
        if (embed.querySelector(".ps-embed-content")) continue;
        embed.dataset.plantumlScribe = "done";

        embed.empty();
        embed.addClass("ps-embed");
        const container = embed.createDiv({
          cls: `ps-embed-content ${this.alignmentClass()}`,
        });

        const file = this.app.metadataCache.getFirstLinkpathDest(
          linkpath,
          ctx.sourcePath,
        );
        if (!file) {
          container.createDiv({
            cls: "ps-error",
            text: t("embed.missing", { path: linkpath }),
          });
          continue;
        }

        try {
          const data = await this.app.vault.cachedRead(file);
          if (!data.trim()) {
            container.createDiv({
              cls: "ps-embed-empty",
              text: t("embed.empty"),
            });
            continue;
          }
          const result = await this.renderPlantUml(data.trim(), {
            sourcePath: file.path,
            coalesce: false,
          });
          if (!result.ok) {
            container.createDiv({
              cls: "ps-error",
              text: result.line
                ? `${t("preview.errorLine", { line: result.line })}: ${result.message}`
                : result.message,
            });
            continue;
          }
          container.empty();
          const parsed = new DOMParser().parseFromString(
            result.svg,
            "image/svg+xml",
          );
          const root = parsed.documentElement;
          if (root && root.nodeName.toLowerCase() !== "parsererror") {
            container.appendChild(root);
            mountFullscreenButton(
              embed,
              () => container.querySelector("svg"),
              file.basename,
              (svg) => openFullscreenExport(this.app, svg, file),
            );
          } else {
            container.createDiv({
              cls: "ps-error",
              text: "Invalid SVG from PlantUML engine.",
            });
          }
        } catch (error) {
          container.empty();
          container.createDiv({
            cls: "ps-error",
            text: String(error),
          });
        }
      }
    });
  }

  private getDefaultTemplate(): DiagramTemplate {
    return (
      findTemplateById(this.settings.defaultDiagramType) ??
      DIAGRAM_TEMPLATES[0]
    );
  }

  private insertDiagram(editor: Editor): void {
    new DiagramTypeModal(
      this.app,
      (template) => {
        editor.replaceSelection(buildPlantUmlBlock(template));
      },
      this.settings.defaultDiagramType,
    ).open();
  }

  private async createPlantUmlFile(targetFolder?: string): Promise<void> {
    let folder = targetFolder;
    if (folder === undefined) {
      const activeFile = this.app.workspace.getActiveFile();
      const parentPath = activeFile?.parent?.path;
      folder = parentPath && parentPath !== "/" ? parentPath : "";
    }
    const base = "Untitled PlantUML";

    let path = normalizePath(folder ? `${folder}/${base}.puml` : `${base}.puml`);
    let index = 1;
    while (this.app.vault.getAbstractFileByPath(path)) {
      const name = `${base} ${index}.puml`;
      path = normalizePath(folder ? `${folder}/${name}` : name);
      index++;
    }

    const template = this.getDefaultTemplate();
    const file = await this.app.vault.create(path, templateDocument(template));
    await this.app.workspace.getLeaf(true).openFile(file);
  }

  private getEditorLines(editor: Editor): string[] {
    return Array.from({ length: editor.lineCount() }, (_, index) =>
      editor.getLine(index),
    );
  }

  private insertColor(editor: Editor): void {
    const lines = this.getEditorLines(editor);
    const cursor = editor.getCursor();
    const fence = scanPumlFences(lines).find(
      (item) =>
        cursor.line >= item.contentStartLine &&
        cursor.line <= item.contentEndLine,
    );
    if (!fence) {
      new Notice(t("notice.colorOutsideFence"));
      return;
    }

    new ColorPickerModal(this.app, editor.getSelection(), (hex, alpha) => {
      editor.replaceSelection(formatPlantUmlColor(hex, alpha ?? 1));
    }).open();
  }

  private changeType(editor: Editor): void {
    const lines = this.getEditorLines(editor);
    const cursorLine = editor.getCursor().line;
    const fence = scanPumlFences(lines).find(
      (item) => cursorLine >= item.startLine && cursorLine <= item.endLine,
    );

    if (!fence) {
      new DiagramTypeModal(
        this.app,
        (template) => {
          editor.replaceSelection(buildPlantUmlBlock(template));
        },
        this.settings.defaultDiagramType,
      ).open();
      return;
    }

    new DiagramTypeModal(
      this.app,
      (template) => {
        const quote = canonicalQuotePrefix(fence.quoteDepth);
        const block = templateDocument(template)
          .split("\n")
          .map((line) =>
            fence.quoteDepth > 0
              ? line.length > 0
                ? `${quote}${line}`
                : quote.trimEnd()
              : line,
          );

        if (fence.contentStartLine > fence.contentEndLine) {
          // Empty fence: insert the template lines before the closing fence.
          editor.replaceRange(
            `${block.join("\n")}\n`,
            { line: fence.endLine, ch: 0 },
            { line: fence.endLine, ch: 0 },
          );
          return;
        }

        const from = { line: fence.contentStartLine, ch: 0 };
        const to = { line: fence.contentEndLine, ch: 0 };
        editor.replaceRange(`${block.join("\n")}\n`, from, to);
      },
      this.settings.defaultDiagramType,
    ).open();
  }
}
