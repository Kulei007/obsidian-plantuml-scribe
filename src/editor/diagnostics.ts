import { Diagnostic, linter } from "@codemirror/lint";
import type { Text } from "@codemirror/state";
import {
  checkPlantUmlMarkup,
  type StaticIssue,
} from "../analysis/static-checks";
import { fenceCodeLines, getPumlFences, stripQuotePrefix } from "./puml-fence";
import { t } from "../i18n";
import type PlantUmlScribePlugin from "../main";

const LINT_DELAY_MS = 500;

function issueSeverity(issue: StaticIssue): "warning" | "info" {
  return issue.severity;
}

function issueMessage(issue: StaticIssue): string {
  switch (issue.kind) {
    case "unknown-theme":
      return t("diagnostics.unknownTheme", { name: issue.detail ?? "" });
    case "theme-source-info":
      return t("diagnostics.themeSourceInfo", { name: issue.detail ?? "" });
    case "start-missing-end":
      return t("diagnostics.startMissingEnd");
    case "end-mismatch":
      return t("diagnostics.endMismatch", { detail: issue.detail ?? "" });
    case "end-without-start":
      return t("diagnostics.endWithoutStart");
    case "multi-start":
      return t("diagnostics.multiStart");
    case "empty-diagram":
      return t("diagnostics.emptyDiagram");
    case "include-missing":
      return t("diagnostics.includeMissing", { path: issue.detail ?? "" });
    case "stdlib-disabled":
      return t("diagnostics.stdlibDisabled", { name: issue.detail ?? "" });
    case "style-tag-unsupported":
      return t("diagnostics.styleTagUnsupported", {
        tag: issue.tag ?? issue.detail ?? "",
        element: issue.element ?? "",
      });
    default:
      return "";
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** 1-based line number -> whole-line diagnostic. */
function lineDiagnostic(
  doc: Text,
  lineNo: number,
  severity: "error" | "warning" | "info",
  message: string,
): Diagnostic {
  const line = doc.line(clamp(lineNo, 1, doc.lines));
  return { from: line.from, to: line.to, severity, message };
}

/** 0-based doc line index -> whole-line diagnostic. */
function indexDiagnostic(
  doc: Text,
  lineIndex0: number,
  severity: "error" | "warning" | "info",
  message: string,
): Diagnostic {
  return lineDiagnostic(doc, lineIndex0 + 1, severity, message);
}

async function engineDiagnostics(
  plugin: PlantUmlScribePlugin,
  code: string,
  sourcePath: string,
): Promise<{ line?: number; message: string } | null> {
  const result = await plugin.renderPlantUml(code, {
    sourcePath,
    coalesce: false,
  });
  if (result.ok || result.kind === "stale") return null;
  if (result.kind === "diagram-error") {
    return {
      line: result.line,
      message: t("diagnostics.syntaxError", { message: result.message }),
    };
  }
  return {
    line: result.line ?? 1,
    message: t("diagnostics.engineFailed", { message: result.message }),
  };
}

/** Whole-document linter for `.puml` views. */
export function plantUmlDocumentLinter(
  plugin: PlantUmlScribePlugin,
  getSourcePath: () => string,
) {
  return linter(
    async (view): Promise<Diagnostic[]> => {
      const doc = view.state.doc;
      const code = doc.toString();
      if (!code.trim()) return [];

      const diagnostics: Diagnostic[] = [];
      const sourcePath = getSourcePath();

      const staticIssues = checkPlantUmlMarkup(code.split("\n"), {
        themeSource: plugin.settings.diagramThemeSource,
        includeExists: (path) => plugin.includeExists(path, null, sourcePath),
        isStdlibSupported: (lib) => plugin.isSupportedStdlib(lib),
      });
      for (const issue of staticIssues) {
        diagnostics.push(
          indexDiagnostic(doc, issue.line, issueSeverity(issue), issueMessage(issue)),
        );
      }

      const failure = await engineDiagnostics(plugin, code, sourcePath);
      if (failure) {
        diagnostics.push(
          lineDiagnostic(doc, failure.line ?? 1, "error", failure.message),
        );
      }

      return diagnostics;
    },
    { delay: LINT_DELAY_MS },
  );
}

/** Scoped linter for `plantuml` / `puml` fences inside Markdown notes. */
export function plantUmlFenceLinter(plugin: PlantUmlScribePlugin) {
  return linter(
    async (view): Promise<Diagnostic[]> => {
      const doc = view.state.doc;
      const diagnostics: Diagnostic[] = [];
      const sourcePath = plugin.activeNotePath();

      // Only lint fences that touch the viewport (or the selection): rendering
      // every PlantUML block of a long note would be expensive.
      const visibleLines: Array<{ first: number; last: number }> = [];
      for (const visible of view.visibleRanges) {
        visibleLines.push({
          first: doc.lineAt(visible.from).number,
          last: doc.lineAt(visible.to).number,
        });
      }
      const selection = view.state.selection.main;
      const selectionLine = doc.lineAt(selection.from).number;
      const inVisible = (startLine1: number, endLine1: number): boolean => {
        if (selectionLine >= startLine1 && selectionLine <= endLine1) return true;
        return visibleLines.some(
          (range) => range.first <= endLine1 && range.last >= startLine1,
        );
      };

      for (const fence of getPumlFences(doc)) {
        if (fence.contentStartLine > fence.contentEndLine) continue;
        if (
          !inVisible(
            fence.contentStartLine + 1,
            fence.contentEndLine + 1,
          )
        ) {
          continue;
        }

        const codeLines = fenceCodeLines(doc, fence);
        const code = codeLines.join("\n");
        if (!code.trim()) continue;

        const staticIssues = checkPlantUmlMarkup(codeLines, {
          themeSource: plugin.settings.diagramThemeSource,
          includeExists: (path) => plugin.includeExists(path, null, sourcePath),
          isStdlibSupported: (lib) => plugin.isSupportedStdlib(lib),
        });
        for (const issue of staticIssues) {
          diagnostics.push(
            indexDiagnostic(
              doc,
              fence.contentStartLine + issue.line,
              issueSeverity(issue),
              issueMessage(issue),
            ),
          );
        }

        const failure = await engineDiagnostics(plugin, code, sourcePath);
        if (!failure) continue;
        const offset = clamp(
          (failure.line ?? 1) - 1,
          0,
          Math.max(0, codeLines.length - 1),
        );
        diagnostics.push(
          indexDiagnostic(
            doc,
            fence.contentStartLine + offset,
            "error",
            failure.message,
          ),
        );
      }

      return diagnostics;
    },
    { delay: LINT_DELAY_MS },
  );
}

/** Exposed for tests: strip helper re-export. */
export { stripQuotePrefix };
