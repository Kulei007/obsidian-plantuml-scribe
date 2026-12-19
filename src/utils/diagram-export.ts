import { App, Notice, normalizePath } from "obsidian";
import { ExportOptions } from "../modals/export-modal";
import { svgToPng, withOpaqueBackground } from "../rendering/svg-dom";
import { t } from "../i18n";
import { saveFileWithDialog } from "./save-file";

export interface DiagramExportRequest {
  app: App;
  svg: string;
  options: ExportOptions;
  /** Default absolute path for the native "Save as" dialog. */
  defaultPath: (kind: "svg" | "png") => string;
  /** Vault folder used when the desktop dialog bridge is unavailable. */
  folder: string;
  /** Base file name (without suffix) used for the vault fallback. */
  baseName: string;
}

/**
 * Exports a rendered diagram according to the export dialog options: SVG or
 * PNG (scale / transparent background), preferring the native "Save as"
 * dialog and falling back to a unique file inside the vault.
 */
export async function exportDiagram(
  request: DiagramExportRequest,
): Promise<void> {
  const { app, options, defaultPath, folder, baseName } = request;
  try {
    const svg = options.transparent
      ? request.svg
      : withOpaqueBackground(request.svg);
    const data: string | ArrayBuffer =
      options.format === "svg"
        ? svg
        : await svgToPng(svg, options.scale, options.transparent, {
            decodeFailed: t("export.decodeFailed"),
            canvasUnavailable: t("export.canvasUnavailable"),
            pngEncodeFailed: t("export.pngEncodeFailed"),
          });

    // Preferred: native "Save as" dialog (any folder, any file name).
    const saved = saveFileWithDialog(data, {
      title: t("export.saveTitle"),
      defaultPath: defaultPath(options.format),
      filterName:
        options.format === "svg"
          ? t("export.filterSvg")
          : t("export.filterPng"),
      extensions: [options.format],
    });
    if (saved.status === "canceled") return;
    if (saved.status === "saved") {
      new Notice(t("export.done", { path: saved.path }));
      return;
    }

    // Fallback (no desktop dialog bridge): save into the vault.
    const build = (suffix: string) =>
      normalizePath(
        folder && folder !== "/"
          ? `${folder}/${baseName}${suffix}.${options.format}`
          : `${baseName}${suffix}.${options.format}`,
      );
    let candidate = build("");
    let index = 1;
    while (app.vault.getAbstractFileByPath(candidate)) {
      candidate = build(` ${index}`);
      index++;
    }
    if (options.format === "svg") {
      await app.vault.create(candidate, svg);
    } else {
      await app.vault.createBinary(candidate, data as ArrayBuffer);
    }
    new Notice(t("export.done", { path: candidate }));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    new Notice(t("export.failed", { message }));
  }
}

/** Computes the default "Save as" path next to a vault file. */
export function defaultPathBesideFile(
  app: App,
  filePath: string | null | undefined,
  baseName: string,
  kind: "svg" | "png",
): string {
  const name = `${baseName}.${kind}`;
  const adapter = app.vault.adapter as unknown as {
    getFullPath?: (path: string) => string;
  };
  try {
    if (filePath && typeof adapter.getFullPath === "function") {
      const full = adapter.getFullPath(filePath).replace(/\\/g, "/");
      const dir = full.slice(0, full.lastIndexOf("/") + 1);
      if (dir) return `${dir}${name}`;
    }
  } catch {
    // Ignore: fall back to a bare file name.
  }
  return name;
}
