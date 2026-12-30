import {
  Notice,
  TextFileView,
  WorkspaceLeaf,
  setIcon,
} from "obsidian";
import { Compartment, EditorState, Extension } from "@codemirror/state";
import { foldGutter, foldKeymap } from "@codemirror/language";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  hoverTooltip,
  keymap,
  lineNumbers,
  ViewUpdate,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { autocompletion, Completion } from "@codemirror/autocomplete";
import {
  DIAGRAM_TEMPLATES,
  detectTemplate,
  findTemplateById,
  templateDocument,
} from "../templates";
import { createPlantUmlCompletionSource } from "../editor/completion";
import { createColorKeymap } from "../editor/color-keymap";
import { pumlColorSwatches } from "../editor/color-swatches";
import { floatingMenuTypingFilter } from "../editor/floating-menu";
import { plantUmlClipboardNormalization } from "../editor/plantuml-clipboard";
import { createCodeCompletionKeys } from "../editor/completion-keys";
import { snippetViewTracker } from "../editor/snippets";
import { plantUmlSyntaxHighlight } from "../editor/plantuml-tokens";
import { plantUmlFoldService } from "../editor/fold";
import { plantUmlDocumentLinter } from "../editor/diagnostics";
import { PlantUmlSymbol } from "../analysis/symbols";
import { ConfirmReplaceModal } from "../modals/confirm-replace-modal";
import { ExportModal } from "../modals/export-modal";
import {
  defaultPathBesideFile,
  exportDiagram,
} from "../utils/diagram-export";
import { injectSvg } from "../rendering/svg-dom";
import {
  createCopyControl,
  type CopyControlHandle,
} from "../rendering/copy-control";
import { symbolKindLabel, t, templateLabel } from "../i18n";
import type PlantUmlScribePlugin from "../main";
import {
  clampPumlSplitRatio,
  DEFAULT_PUML_SPLIT_RATIO,
  MAX_PUML_SPLIT_RATIO,
  MIN_PUML_SPLIT_RATIO,
} from "../settings";

export const VIEW_TYPE_PUML = "plantuml-scribe-puml-view";

type ViewMode = "code" | "split" | "preview";

/** Must match the narrow-layout media query in styles.css. */
const STACKED_SPLIT_QUERY = "(max-width: 720px)";

function highlightLabel(text: string, query: string): DocumentFragment {
  const fragment = createFragment();
  const index = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (index < 0) {
    fragment.appendText(text);
    return fragment;
  }
  fragment.appendText(text.slice(0, index));
  fragment.appendChild(
    createSpan({
      cls: "ps-suggest-match",
      text: text.slice(index, index + query.length),
    }),
  );
  fragment.appendText(text.slice(index + query.length));
  return fragment;
}

/** Single-row item DOM shared with the Markdown suggestions (label + name / type). */
function buildCompletionItem(
  completion: Completion,
  state: EditorState,
): HTMLElement {
  const typed = completion as Completion & { name?: string };
  const wrap = createDiv({ cls: "ps-completion-item" });
  const row = wrap.createDiv({ cls: "ps-suggest-row" });
  const label = row.createSpan({ cls: "ps-suggest-label" });

  const selection = state.selection.main;
  const line = state.doc.lineAt(selection.from);
  const before = line.text.slice(0, selection.from - line.from);
  const query = /[\w-]*$/.exec(before)?.[0] ?? "";
  label.appendChild(highlightLabel(typed.displayLabel || typed.label, query));

  if (typed.name) {
    row.createSpan({ cls: "ps-suggest-name", text: typed.name });
  }
  if (typed.detail) {
    wrap.createDiv({ cls: "ps-suggest-type", text: typed.detail });
  }

  return wrap;
}

function wordAt(
  lineStart: number,
  text: string,
  pos: number,
): { word: string; from: number; to: number } | null {
  const offset = pos - lineStart;
  for (const match of text.matchAll(/[\p{L}\p{N}_][\p{L}\p{N}_.-]*/gu)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (offset >= start && offset <= end) {
      return { word: match[0], from: lineStart + start, to: lineStart + end };
    }
  }
  return null;
}

export class PumlView extends TextFileView {
  private editorView: EditorView | null = null;
  private previewEl: HTMLElement | null = null;
  private viewportEl: HTMLElement | null = null;
  private previewCanvasEl: HTMLElement | null = null;
  private zoomLabelEl: HTMLElement | null = null;
  private zoom = 1;
  private panX = 0;
  private panY = 0;
  private viewInitialized = false;
  private diagramWidth = 0;
  private diagramHeight = 0;
  private diagramSvgEl: SVGSVGElement | null = null;
  private lastSvg: string | null = null;
  private copyControl: CopyControlHandle | null = null;
  private selectEl: HTMLSelectElement | null = null;
  private splitEl: HTMLElement | null = null;
  private splitDividerEl: HTMLElement | null = null;
  private splitRatio = DEFAULT_PUML_SPLIT_RATIO;
  private resizePointerId: number | null = null;
  private resizeStartX = 0;
  private resizeStartRatio = DEFAULT_PUML_SPLIT_RATIO;
  private disposeSplitResize: (() => void) | null = null;
  private segEl: HTMLElement | null = null;
  private modeButtons: Array<{ mode: ViewMode; el: HTMLButtonElement }> = [];
  private viewMode: ViewMode = "split";
  private modeSwitching = false;
  private modeSwitchTimer: number | null = null;
  private wrapButtonEl: HTMLButtonElement | null = null;
  private wrapLines = false;
  private readonly wrapCompartment = new Compartment();
  private syncing = false;
  private previewTimer: number | null = null;
  private renderToken = 0;
  private symbolsDoc: string | null = null;
  private symbolsCache: PlantUmlSymbol[] = [];
  private symbolsIncludeVersion = -1;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: PlantUmlScribePlugin,
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_PUML;
  }

  getDisplayText(): string {
    return this.file?.basename ?? "PlantUML diagram";
  }

  getIcon(): string {
    return "workflow";
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    this.contentEl.addClass("ps-view");

    const toolbar = this.contentEl.createDiv({ cls: "ps-toolbar" });
    this.selectEl = toolbar.createEl("select", { cls: "dropdown" });
    for (const template of DIAGRAM_TEMPLATES) {
      this.selectEl.createEl("option", {
        text: templateLabel(template),
        attr: { value: template.id },
      });
    }
    this.selectEl.addEventListener("change", () => this.onTypeChange());
    this.createViewModeSwitch(toolbar);

    const split = this.contentEl.createDiv({
      cls: "ps-split",
      attr: { "data-mode": this.viewMode },
    });
    this.splitEl = split;
    const editorEl = split.createDiv({ cls: "ps-editor" });

    const divider = split.createDiv({
      cls: "ps-split-divider",
      attr: {
        role: "separator",
        "aria-orientation": "vertical",
        "aria-label": t("split.resize"),
        "aria-valuemin": String(Math.round(MIN_PUML_SPLIT_RATIO * 100)),
        "aria-valuemax": String(Math.round(MAX_PUML_SPLIT_RATIO * 100)),
        title: t("split.resetHint"),
        tabindex: "0",
      },
    });
    this.splitDividerEl = divider;
    this.registerSplitResize(divider);
    this.applySplitRatio(this.plugin.settings.pumlSplitRatio);

    const wrapButton = editorEl.createEl("button", {
      cls: "ps-editor-wrap",
      attr: { type: "button" },
    });
    this.wrapButtonEl = wrapButton;
    setIcon(wrapButton, "wrap-text");
    wrapButton.addEventListener("click", () => this.toggleWrap());
    this.updateWrapButton();

    this.previewEl = split.createDiv({ cls: "ps-preview" });

    // Download sits in the preview's top-left corner as an icon button.
    const downloadWrap = this.previewEl.createDiv({
      cls: "ps-preview-download",
    });
    const downloadButton = downloadWrap.createEl("button", {
      attr: {
        type: "button",
        title: t("toolbar.download"),
        "aria-label": t("toolbar.download"),
      },
    });
    setIcon(downloadButton, "download");
    downloadButton.addEventListener("click", () => this.openExportModal());
    this.copyControl = createCopyControl({
      parent: downloadWrap,
      variant: "preview",
      getSvg: () => this.renderSvgForExport(),
    });

    const controls = this.previewEl.createDiv({
      cls: "ps-preview-controls",
    });
    this.zoomLabelEl = controls.createSpan({
      cls: "ps-preview-zoom-label",
      text: "100%",
    });
    const controlButton = (
      icon: string,
      tooltip: string,
      onClick: () => void,
    ) => {
      const button = controls.createEl("button", {
        attr: { type: "button", title: tooltip, "aria-label": tooltip },
      });
      setIcon(button, icon);
      button.addEventListener("click", onClick);
    };
    controlButton("zoom-in", t("preview.zoomIn"), () => this.zoomBy(1.25));
    controlButton("zoom-out", t("preview.zoomOut"), () => this.zoomBy(1 / 1.25));
    controlButton("rotate-ccw", t("preview.reset"), () => this.fitToWindow());

    this.viewportEl = this.previewEl.createDiv({
      cls: "ps-preview-viewport",
    });
    this.previewCanvasEl = this.viewportEl.createDiv({
      cls: "ps-preview-canvas",
    });
    this.registerPanning(this.viewportEl);
    this.registerWheelZoom(this.viewportEl);

    // Re-fit once the pane has a real size (first open renders before layout),
    // and keep the diagram inside the bounds when the pane is resized.
    const resizeObserver = new ResizeObserver(() => {
      if (!this.previewCanvasEl) return;
      if (this.modeSwitching) return;
      if (!this.viewInitialized) {
        this.fitToWindow();
      } else {
        this.applyViewportTransform();
      }
    });
    resizeObserver.observe(this.viewportEl);
    this.register(() => resizeObserver.disconnect());

    const initialDoc = this.data ?? "";

    this.editorView = new EditorView({
      state: EditorState.create({
        doc: initialDoc,
        extensions: [
          lineNumbers(),
          foldGutter({
            markerDOM: (open) => {
              const marker = createSpan({ cls: "ps-fold-marker" });
              marker.toggleClass("is-collapsed", !open);
              setIcon(marker, open ? "chevron-down" : "chevron-right");
              return marker;
            },
          }),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          drawSelection(),
          history(),
          keymap.of([
            ...defaultKeymap,
            ...historyKeymap,
            ...foldKeymap,
            indentWithTab,
          ]),
          this.wrapCompartment.of(
            this.wrapLines ? EditorView.lineWrapping : [],
          ),
          plantUmlSyntaxHighlight(),
          pumlColorSwatches(this.plugin.app),
          plantUmlFoldService,
          floatingMenuTypingFilter(),
          plantUmlClipboardNormalization(),
          snippetViewTracker(),
          createCodeCompletionKeys(
            this.plugin.app,
            () => true,
            false,
            () => this.file?.path ?? "",
          ),
          autocompletion({
            override: [
              createPlantUmlCompletionSource(
                () => this.getSymbols(),
                this.plugin.app,
                () => this.file?.path ?? "",
                (code, path) =>
                  this.plugin.customStyleClassesForSource(code, path),
              ),
            ],
            icons: false,
            addToOptions: [
              {
                position: 10,
                render: (completion, state) =>
                  buildCompletionItem(completion, state),
              },
            ],
          }),
          createColorKeymap(this.plugin, () => true),
          this.symbolHoverTooltip(),
          plantUmlDocumentLinter(this.plugin, () => this.file?.path ?? ""),
          EditorView.updateListener.of((update) => this.onEditorUpdate(update)),
          EditorView.theme({
            "&": {
              height: "100%",
              fontSize: "14px",
              backgroundColor: "var(--background-primary)",
              color: "var(--text-normal)",
            },
            ".cm-content": { caretColor: "var(--text-normal)" },
            ".cm-scroller": {
              fontFamily: "var(--font-monospace)",
              overflow: "auto",
            },
            ".cm-gutters": {
              backgroundColor: "var(--background-secondary)",
              color: "var(--text-muted)",
              border: "none",
            },
            ".cm-activeLine": {
              backgroundColor: "var(--background-modifier-hover)",
            },
            ".cm-activeLineGutter": {
              backgroundColor: "var(--background-modifier-hover)",
            },
            ".cm-selectionBackground, ::selection": {
              backgroundColor: "var(--text-selection)",
            },
            // Completion popup: editor-theme rules take precedence over
            // CodeMirror's baseTheme, so no forced-priority declarations are needed.
            ".cm-tooltip.cm-tooltip-autocomplete > ul > li": {
              padding: "6px 12px",
              marginBottom: "1px",
              borderRadius: "var(--radius-s, 4px)",
              whiteSpace: "normal",
            },
            ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
              backgroundColor: "var(--background-modifier-hover)",
              color: "var(--text-normal)",
            },
            ".cm-tooltip-autocomplete .cm-completionLabel, .cm-tooltip-autocomplete .cm-completionDetail":
              {
                display: "none",
              },
            "&.cm-focused": { outline: "none" },
          }),
        ],
      }),
      parent: editorEl,
    });

    this.registerEvent(
      this.app.workspace.on("css-change", () => this.schedulePreview()),
    );

    this.updateSelectFromDoc();
    this.schedulePreview();
  }

  async onClose(): Promise<void> {
    this.copyControl?.destroy();
    this.copyControl = null;
    if (this.previewTimer !== null) {
      window.clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
    this.editorView?.destroy();
    this.editorView = null;
    if (this.modeSwitchTimer !== null) {
      window.clearTimeout(this.modeSwitchTimer);
      this.modeSwitchTimer = null;
    }
    this.modeSwitching = false;
    this.previewEl = null;
    this.viewportEl = null;
    this.previewCanvasEl = null;
    this.zoomLabelEl = null;
    this.selectEl = null;
    this.clearSplitResizeState(true);
    this.disposeSplitResize?.();
    this.disposeSplitResize = null;
    this.splitDividerEl = null;
    this.resizePointerId = null;
    this.splitEl = null;
    this.segEl = null;
    this.modeButtons = [];
    this.wrapButtonEl = null;
  }

  getViewData(): string {
    return this.editorView?.state.doc.toString() ?? this.data ?? "";
  }

  setViewData(data: string, _clear: boolean): void {
    this.data = data;

    if (!this.editorView) return;

    const current = this.editorView.state.doc.toString();
    if (current !== data) {
      this.syncing = true;
      this.editorView.dispatch({
        changes: { from: 0, to: current.length, insert: data },
      });
      this.syncing = false;
    }

    this.updateSelectFromDoc();
    this.viewInitialized = false;
    this.schedulePreview();
  }

  clear(): void {
    this.data = "";
    if (this.editorView) {
      const length = this.editorView.state.doc.length;
      this.syncing = true;
      this.editorView.dispatch({
        changes: { from: 0, to: length, insert: "" },
      });
      this.syncing = false;
    }
    this.previewCanvasEl?.empty();
    this.viewInitialized = false;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.diagramWidth = 0;
    this.diagramHeight = 0;
    this.diagramSvgEl = null;
    this.lastSvg = null;
    this.applyViewportTransform();
  }

  private onEditorUpdate(update: ViewUpdate): void {
    if (!update.docChanged || this.syncing) return;
    this.requestSave();
    this.updateSelectFromDoc();
    this.schedulePreview();
  }

  private getSymbols(): PlantUmlSymbol[] {
    const doc = this.getViewData();
    if (
      this.symbolsDoc !== doc ||
      this.symbolsIncludeVersion !== this.plugin.includeCacheVersion
    ) {
      this.symbolsDoc = doc;
      this.symbolsIncludeVersion = this.plugin.includeCacheVersion;
      this.symbolsCache = this.plugin.symbolsForSource(
        doc,
        this.file?.path ?? "",
      );
    }
    return this.symbolsCache;
  }

  private symbolHoverTooltip(): Extension {
    return hoverTooltip((view, pos) => {
      const line = view.state.doc.lineAt(pos);
      const word = wordAt(line.from, line.text, pos);
      if (!word) return null;

      const symbol = this.getSymbols().find((item) => item.name === word.word);
      if (!symbol) return null;

      return {
        pos: word.from,
        end: word.to,
        above: true,
        create: () => {
          const dom = createDiv({ cls: "ps-hover" });
          dom.createDiv({ cls: "ps-hover-title", text: symbol.name });
          dom.createDiv({
            text: t("hover.definition", {
              kind: symbolKindLabel(symbol.kind),
              line: symbol.line,
            }),
          });
          if (symbol.label) {
            dom.createDiv({ cls: "ps-hover-label", text: symbol.label });
          }
          return { dom };
        },
      };
    });
  }

  /** Re-renders the preview (e.g. after changing the theme source setting). */
  refreshPreview(): void {
    this.schedulePreview();
  }

  private schedulePreview(): void {
    if (this.previewTimer !== null) {
      window.clearTimeout(this.previewTimer);
    }
    const delay = Math.max(0, this.plugin.settings.previewDebounceMs);
    this.previewTimer = window.setTimeout(() => {
      this.previewTimer = null;
      void this.renderPreview();
    }, delay);
  }

  private async renderPreview(): Promise<void> {
    const canvas = this.previewCanvasEl;
    if (!canvas) return;

    const code = this.getViewData().trim();
    const token = ++this.renderToken;

    if (!code) {
      canvas.empty();
      this.diagramSvgEl = null;
      this.lastSvg = null;
      this.diagramWidth = 0;
      this.diagramHeight = 0;
      this.viewInitialized = false;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.applyViewportTransform();
      return;
    }

    if (!this.diagramSvgEl) {
      canvas.empty();
      canvas.createDiv({ cls: "ps-preview-loading", text: t("preview.loading") });
    }

    const result = await this.plugin.renderPlantUml(code, {
      sourcePath: this.file?.path ?? "",
      coalesce: true,
    });
    if (token !== this.renderToken) return;

    if (!result.ok) {
      if (result.kind === "stale") return;
      canvas.empty();
      this.diagramSvgEl = null;
      this.lastSvg = null;
      this.diagramWidth = 0;
      this.diagramHeight = 0;
      this.viewInitialized = false;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.applyViewportTransform();

      const card = canvas.createDiv({ cls: "ps-error ps-preview-error" });
      card.createDiv({ cls: "ps-error-title", text: t("block.errorTitle") });
      if (result.line !== undefined) {
        card.createDiv({
          cls: "ps-error-line",
          text: t("preview.errorLine", { line: result.line }),
        });
      }
      card.createDiv({ cls: "ps-error-message", text: result.message });
      return;
    }

    const svgEl = injectSvg(canvas, result.svg);
    if (!svgEl) {
      canvas.empty();
      canvas.createDiv({
        cls: "ps-error",
        text: "Invalid SVG from PlantUML engine.",
      });
      return;
    }

    this.lastSvg = result.svg;
    this.diagramSvgEl = svgEl;
    const measured = this.pinDiagramSize(svgEl);
    if (measured && !this.viewInitialized) {
      this.fitToWindow();
    } else {
      this.applyViewportTransform();
    }
  }

  private updateSelectFromDoc(): void {
    if (!this.selectEl) return;
    const template = detectTemplate(this.getViewData());
    this.selectEl.value = template?.id ?? "";
  }

  private onTypeChange(): void {
    const id = this.selectEl?.value;
    if (!id) return;

    const template = findTemplateById(id);
    if (!template) return;

    const applyTemplate = () => {
      this.replaceWholeDocument(templateDocument(template));
    };

    if (!this.getViewData().trim()) {
      applyTemplate();
      return;
    }

    new ConfirmReplaceModal(
      this.app,
      templateLabel(template),
      applyTemplate,
      () => this.updateSelectFromDoc(),
    ).open();
  }

  private replaceWholeDocument(text: string): void {
    const view = this.editorView;
    if (!view) {
      this.data = text;
      this.schedulePreview();
      return;
    }

    const length = view.state.doc.length;
    this.syncing = true;
    view.dispatch({
      changes: { from: 0, to: length, insert: text },
    });
    this.syncing = false;

    this.requestSave();
    this.updateSelectFromDoc();
    // A different diagram type: start from the fitted view again.
    this.viewInitialized = false;
    this.schedulePreview();
  }

  /** Segmented 代码 / 分屏 / 预览 switch in the toolbar. */
  private createViewModeSwitch(toolbar: HTMLElement): void {
    const seg = toolbar.createDiv({
      cls: "ps-seg",
      attr: {
        role: "group",
        "aria-label": t("toolbar.viewMode"),
        "data-mode": this.viewMode,
      },
    });
    this.segEl = seg;
    seg.createDiv({ cls: "ps-seg-thumb" });
    const defs: Array<{ mode: ViewMode; icon: string; label: string }> = [
      { mode: "code", icon: "code", label: t("toolbar.modeCode") },
      { mode: "split", icon: "columns-2", label: t("toolbar.modeSplit") },
      { mode: "preview", icon: "eye", label: t("toolbar.modePreview") },
    ];
    this.modeButtons = defs.map((def) => {
      const button = seg.createEl("button", {
        cls: "ps-seg-btn",
        attr: {
          type: "button",
          "aria-pressed": String(def.mode === this.viewMode),
        },
      });
      setIcon(button, def.icon);
      button.createSpan({ text: def.label });
      button.addEventListener("click", () => this.setViewMode(def.mode));
      return { mode: def.mode, el: button };
    });
    this.updateModeButtons();
  }

  private updateModeButtons(): void {
    for (const { mode, el } of this.modeButtons) {
      const active = mode === this.viewMode;
      el.toggleClass("is-active", active);
      el.setAttribute("aria-pressed", String(active));
    }
  }

  private setViewMode(mode: ViewMode): void {
    if (this.viewMode === mode) return;
    this.viewMode = mode;
    if (this.splitEl) this.splitEl.dataset.mode = mode;
    if (this.segEl) this.segEl.dataset.mode = mode;
    this.updateModeButtons();

    // The panes animate their flex-basis; ignore intermediate sizes and
    // re-fit/re-clamp once the layout settles.
    this.modeSwitching = true;
    if (this.modeSwitchTimer !== null) {
      window.clearTimeout(this.modeSwitchTimer);
    }
    this.modeSwitchTimer = window.setTimeout(() => {
      this.modeSwitchTimer = null;
      this.modeSwitching = false;
      if (!this.viewportEl) return;
      if (!this.viewInitialized) {
        this.fitToWindow();
      } else {
        this.applyViewportTransform();
      }
      this.editorView?.requestMeasure();
    }, 480);
  }

  /**
   * The boundary is only operable in split mode while the panes sit side by
   * side; the narrow-layout media query stacks them vertically.
   */
  private isSplitResizeEnabled(): boolean {
    const split = this.splitEl;
    if (!split || this.viewMode !== "split") return false;
    const win = split.ownerDocument.defaultView ?? window;
    return !win.matchMedia(STACKED_SPLIT_QUERY).matches;
  }

  private applySplitRatio(ratio: number): void {
    const next = clampPumlSplitRatio(ratio);
    const changed = next !== this.splitRatio;
    this.splitRatio = next;
    const percent = next * 100;
    this.splitEl?.style.setProperty("--ps-split-ratio", `${percent}%`);
    this.splitDividerEl?.setAttribute(
      "aria-valuenow",
      String(Math.round(percent)),
    );
    // The editor's box changes width while dragging; keep CodeMirror's
    // measurable layout (gutters, line wrapping, tooltips) in sync.
    if (changed) this.editorView?.requestMeasure();
  }

  private persistSplitRatio(): void {
    if (this.plugin.settings.pumlSplitRatio === this.splitRatio) return;
    this.plugin.settings.pumlSplitRatio = this.splitRatio;
    void this.plugin.saveSettings();
  }

  /**
   * Pointer drag (mouse / touch / pen), keyboard resize and double-click
   * reset for the code / preview boundary.
   */
  private registerSplitResize(divider: HTMLElement): void {
    const controller = new AbortController();
    this.disposeSplitResize?.();
    this.disposeSplitResize = () => controller.abort();
    const listenerOptions = { signal: controller.signal };

    divider.addEventListener(
      "pointerdown",
      (event) => {
        const split = this.splitEl;
        if (
          event.button !== 0 ||
          this.resizePointerId !== null ||
          !split ||
          !this.isSplitResizeEnabled()
        ) {
          return;
        }
        event.preventDefault();
        this.resizePointerId = event.pointerId;
        this.resizeStartX = event.clientX;
        this.resizeStartRatio = this.splitRatio;
        split.addClass("is-resizing");
        divider.addClass("is-dragging");
        divider.setPointerCapture(event.pointerId);
      },
      listenerOptions,
    );

    divider.addEventListener(
      "pointermove",
      (event) => {
        const split = this.splitEl;
        if (this.resizePointerId !== event.pointerId || !split) return;
        if (!this.isSplitResizeEnabled()) return;
        const width = split.getBoundingClientRect().width;
        if (!width) return;
        this.applySplitRatio(
          this.resizeStartRatio + (event.clientX - this.resizeStartX) / width,
        );
      },
      listenerOptions,
    );

    const finishResize = (event: PointerEvent) => {
      if (this.resizePointerId === event.pointerId) {
        this.clearSplitResizeState(true);
      }
    };
    divider.addEventListener("pointerup", finishResize, listenerOptions);
    divider.addEventListener("pointercancel", finishResize, listenerOptions);
    divider.addEventListener(
      "lostpointercapture",
      finishResize,
      listenerOptions,
    );

    divider.addEventListener(
      "dblclick",
      (event) => {
        if (event.button !== 0 || !this.isSplitResizeEnabled()) return;
        event.preventDefault();
        this.applySplitRatio(DEFAULT_PUML_SPLIT_RATIO);
        this.persistSplitRatio();
      },
      listenerOptions,
    );

    divider.addEventListener(
      "keydown",
      (event) => {
        if (
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          !this.isSplitResizeEnabled()
        ) {
          return;
        }
        const step = event.shiftKey ? 0.1 : 0.02;
        let next: number | null = null;
        switch (event.key) {
          case "ArrowLeft":
            next = this.splitRatio - step;
            break;
          case "ArrowRight":
            next = this.splitRatio + step;
            break;
          case "Home":
            next = MIN_PUML_SPLIT_RATIO;
            break;
          case "End":
            next = MAX_PUML_SPLIT_RATIO;
            break;
          case "Enter":
          case " ":
            next = DEFAULT_PUML_SPLIT_RATIO;
            break;
        }
        if (next === null) return;
        event.preventDefault();
        this.applySplitRatio(next);
        this.persistSplitRatio();
      },
      listenerOptions,
    );
  }

  /**
   * Ends a drag exactly once and drops the pointer capture / visual state.
   * Persisting here also covers pointercancel, lostpointercapture and view
   * close in the middle of a drag.
   */
  private clearSplitResizeState(persistRatio: boolean): void {
    const pointerId = this.resizePointerId;
    if (pointerId === null) return;
    this.resizePointerId = null;
    this.splitEl?.removeClass("is-resizing");
    this.splitDividerEl?.removeClass("is-dragging");
    if (this.splitDividerEl?.hasPointerCapture(pointerId)) {
      this.splitDividerEl.releasePointerCapture(pointerId);
    }
    if (persistRatio) this.persistSplitRatio();
  }

  private toggleWrap(): void {
    this.wrapLines = !this.wrapLines;
    this.editorView?.dispatch({
      effects: this.wrapCompartment.reconfigure(
        this.wrapLines ? EditorView.lineWrapping : [],
      ),
    });
    this.updateWrapButton();
  }

  private updateWrapButton(): void {
    const button = this.wrapButtonEl;
    if (!button) return;
    const label = this.wrapLines
      ? t("editor.noWrapLines")
      : t("editor.wrapLines");
    button.setAttribute("aria-label", label);
    button.setAttribute("title", label);
    button.setAttribute("aria-pressed", String(this.wrapLines));
    button.toggleClass("is-active", this.wrapLines);
  }

  /** Drag-to-pan on the preview viewport. */
  private registerPanning(viewport: HTMLElement): void {
    viewport.addEventListener("mousedown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const startX = event.clientX;
      const startY = event.clientY;
      const startPanX = this.panX;
      const startPanY = this.panY;
      viewport.addClass("is-panning");

      const onMove = (moveEvent: MouseEvent) => {
        this.panX = startPanX + (moveEvent.clientX - startX);
        this.panY = startPanY + (moveEvent.clientY - startY);
        this.applyViewportTransform();
      };
      const onUp = () => {
        viewport.removeClass("is-panning");
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  }

  /** Mouse wheel zoom anchored at the pointer position. */
  private registerWheelZoom(viewport: HTMLElement): void {
    viewport.addEventListener(
      "wheel",
      (event) => {
        if (!this.diagramWidth || !this.diagramHeight) return;
        event.preventDefault();

        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
        const delta = event.deltaY * unit;
        if (delta === 0) return;

        // One wheel notch (~100px) ≈ 1.16x; clamped for fast/trackpad wheels.
        const factor = Math.min(1.5, Math.max(0.67, Math.pow(1.0015, -delta)));
        const rect = viewport.getBoundingClientRect();
        this.zoomAtPoint(
          factor,
          event.clientX - rect.left,
          event.clientY - rect.top,
        );
      },
      { passive: false },
    );
  }

  /** Zooms keeping the given viewport point fixed under the cursor. */
  private zoomAtPoint(factor: number, pointX: number, pointY: number): void {
    const viewport = this.viewportEl;
    if (!viewport || !this.diagramWidth || !this.diagramHeight) return;
    const next = Math.min(8, Math.max(0.1, this.zoom * factor));
    if (next === this.zoom) return;
    this.panX = pointX - (pointX - this.panX) * (next / this.zoom);
    this.panY = pointY - (pointY - this.panY) * (next / this.zoom);
    this.zoom = next;
    this.applyViewportTransform();
  }

  /**
   * Pins the SVG to its intrinsic pixel size so CSS zoom scales it cleanly.
   * PlantUML SVGs carry numeric width/height plus a viewBox.
   */
  private pinDiagramSize(svg: SVGSVGElement): boolean {
    let width = parseFloat(svg.getAttribute("width") ?? "");
    let height = parseFloat(svg.getAttribute("height") ?? "");
    if (!Number.isFinite(width) || !Number.isFinite(height)) {
      const viewBox = (svg.getAttribute("viewBox") ?? "")
        .split(/[\s,]+/)
        .map(Number);
      if (viewBox.length === 4 && viewBox.every(Number.isFinite)) {
        width = viewBox[2];
        height = viewBox[3];
      }
    }
    if (!width || !height) {
      const rect = svg.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
    }
    if (!width || !height) {
      this.diagramWidth = 0;
      this.diagramHeight = 0;
      this.diagramSvgEl = null;
      return false;
    }
    svg.style.removeProperty("max-width");
    svg.style.removeProperty("max-height");
    svg.style.width = `${width}px`;
    svg.style.height = `${height}px`;
    this.diagramWidth = width;
    this.diagramHeight = height;
    return true;
  }

  /**
   * Image-viewer style bounds: when the diagram is larger than the viewport
   * it may not be dragged past its edges; when smaller it stays centred.
   */
  private clampPan(): void {
    const viewport = this.viewportEl;
    if (!viewport || !this.diagramWidth || !this.diagramHeight) return;
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    if (!vw || !vh) return;
    const scaledW = this.diagramWidth * this.zoom;
    const scaledH = this.diagramHeight * this.zoom;
    if (scaledW <= vw) {
      this.panX = (vw - scaledW) / 2;
    } else {
      this.panX = Math.min(0, Math.max(vw - scaledW, this.panX));
    }
    if (scaledH <= vh) {
      this.panY = (vh - scaledH) / 2;
    } else {
      this.panY = Math.min(0, Math.max(vh - scaledH, this.panY));
    }
  }

  private applyViewportTransform(): void {
    const canvas = this.previewCanvasEl;
    if (!canvas) return;
    this.clampPan();
    // CSS `zoom` is a layout-level scale, so text and vector content stay
    // crisp at any zoom level. The element's own `transform` is expressed in
    // the zoomed coordinate space, so divide pan values by the zoom to keep
    // them in viewport pixels.
    canvas.style.zoom = String(this.zoom);
    canvas.style.transform = `translate(${this.panX / this.zoom}px, ${this.panY / this.zoom}px)`;
    if (this.zoomLabelEl) {
      this.zoomLabelEl.setText(`${Math.round(this.zoom * 100)}%`);
    }
  }

  /** Zoom keeping the viewport centre stable. */
  private zoomBy(factor: number): void {
    const viewport = this.viewportEl;
    if (!viewport || !this.diagramWidth || !this.diagramHeight) return;
    const next = Math.min(8, Math.max(0.1, this.zoom * factor));
    const cx = viewport.clientWidth / 2;
    const cy = viewport.clientHeight / 2;
    this.panX = cx - (cx - this.panX) * (next / this.zoom);
    this.panY = cy - (cy - this.panY) * (next / this.zoom);
    this.zoom = next;
    this.applyViewportTransform();
  }

  /** Scales the diagram down to fit the window and centres it. */
  private fitToWindow(): void {
    const viewport = this.viewportEl;
    const width = this.diagramWidth;
    const height = this.diagramHeight;
    if (
      !viewport ||
      !width ||
      !height ||
      !viewport.clientWidth ||
      !viewport.clientHeight
    ) {
      return;
    }
    const pad = 24;
    const availW = Math.max(1, viewport.clientWidth - pad * 2);
    const availH = Math.max(1, viewport.clientHeight - pad * 2);
    const scale = Math.max(0.1, Math.min(1, availW / width, availH / height));
    this.zoom = scale;
    this.panX = (viewport.clientWidth - width * scale) / 2;
    this.panY = (viewport.clientHeight - height * scale) / 2;
    this.viewInitialized = true;
    this.applyViewportTransform();
  }

  /** Opens the export dialog with a live preview of the diagram. */
  private openExportModal(): void {
    const svg = this.renderSvgForExport();
    if (!svg) {
      new Notice(t("export.empty"));
      return;
    }
    new ExportModal(
      this.app,
      svg,
      this.file?.basename ?? "diagram",
      (options) => {
        void exportDiagram({
          app: this.app,
          svg,
          options,
          defaultPath: (kind) =>
            defaultPathBesideFile(
              this.app,
              this.file?.path,
              this.file?.basename ?? "diagram",
              kind,
            ),
          folder: this.file?.parent?.path ?? "",
          baseName: this.file?.basename ?? "diagram",
        });
      },
    ).open();
  }

  /** Returns the last successful SVG string from the engine. */
  private renderSvgForExport(): string | null {
    return this.lastSvg;
  }
}
