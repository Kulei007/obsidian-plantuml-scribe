import { themeExists } from "./plantuml-themes";
import {
  customStyleClassSet,
  findUnsupportedCustomStyleTag,
} from "./style-tags";

export type StaticIssueKind =
  | "start-missing-end"
  | "end-mismatch"
  | "end-without-start"
  | "multi-start"
  | "empty-diagram"
  | "unknown-theme"
  | "theme-source-info"
  | "include-missing"
  | "stdlib-disabled"
  | "style-tag-unsupported";

export interface StaticIssue {
  /** 0-based line index within the checked text. */
  line: number;
  severity: "warning" | "info";
  kind: StaticIssueKind;
  detail?: string;
  /** Custom style tag name for `style-tag-unsupported`. */
  tag?: string;
  /** Element keyword for `style-tag-unsupported`. */
  element?: string;
}

export interface StaticCheckOptions {
  themeSource: "obsidian" | "diagram";
  includeExists?: (path: string) => boolean;
  /** Standard libraries available at runtime (C4 is downloaded on demand). */
  isStdlibSupported?: (lib: string) => boolean;
}

const START_RE = /^\s*@start(\w+)/i;
const END_RE = /^\s*@end(\w+)/i;
const THEME_RE = /^\s*!theme\s+["']?([\w.-]+)["']?/i;
const INCLUDE_RE = /^\s*!include(?:_once|_many)?\s+(.+?)\s*$/i;

/**
 * Pure text checks that complement the engine's own error image:
 * start/end tag pairing, unknown `!theme`, `!include` availability and
 * information hints for unsupported standard-library includes.
 */
export function checkPlantUmlMarkup(
  lines: string[],
  options: StaticCheckOptions,
): StaticIssue[] {
  const issues: StaticIssue[] = [];
  const customClasses = customStyleClassSet(lines.join("\n"));
  let startLine: number | null = null;
  let startTag = "";
  let hasContent = false;
  let inBlockComment = false;

  lines.forEach((raw, index) => {
    const line = raw.trim();

    if (inBlockComment) {
      if (line.includes("'/")) inBlockComment = false;
      return;
    }
    if (!line) return;
    if (line.startsWith("'")) return;
    if (line.startsWith("/'")) {
      if (!line.slice(2).includes("'/")) inBlockComment = true;
      return;
    }

    const start = START_RE.exec(raw);
    if (start) {
      if (startLine !== null) {
        issues.push({ line: index, severity: "warning", kind: "multi-start" });
      }
      startLine = index;
      startTag = start[1].toLowerCase();
      return;
    }

    const end = END_RE.exec(raw);
    if (end) {
      const endTag = end[1].toLowerCase();
      if (startLine === null) {
        issues.push({ line: index, severity: "warning", kind: "end-without-start" });
      } else {
        if (endTag !== startTag) {
          issues.push({
            line: index,
            severity: "warning",
            kind: "end-mismatch",
            detail: `@end${endTag} / @start${startTag}`,
          });
        }
        if (!hasContent) {
          issues.push({ line: startLine, severity: "info", kind: "empty-diagram" });
        }
        startLine = null;
        startTag = "";
        hasContent = false;
      }
      return;
    }

    const theme = THEME_RE.exec(raw);
    if (theme) {
      const name = theme[1];
      if (!themeExists(name)) {
        issues.push({
          line: index,
          severity: "warning",
          kind: "unknown-theme",
          detail: name,
        });
      } else if (options.themeSource === "obsidian") {
        issues.push({
          line: index,
          severity: "info",
          kind: "theme-source-info",
          detail: name,
        });
      }
      return;
    }

    const include = INCLUDE_RE.exec(raw);
    if (include) {
      const target = include[1].trim();
      if (target.startsWith("<")) {
        const name = target.replace(/^</, "").split(/[>\s]/)[0] ?? target;
        const lib = (name.split("/")[0] ?? "").toLowerCase();
        if (!options.isStdlibSupported?.(lib)) {
          issues.push({
            line: index,
            severity: "info",
            kind: "stdlib-disabled",
            detail: name,
          });
        }
      } else if (!/^https?:\/\//i.test(target)) {
        const path = target.split("!")[0].trim();
        if (options.includeExists && path && !options.includeExists(path)) {
          issues.push({
            line: index,
            severity: "warning",
            kind: "include-missing",
            detail: path,
          });
        }
      }
      return;
    }

    const tagIssue = findUnsupportedCustomStyleTag(line, customClasses);
    if (tagIssue) {
      issues.push({
        line: index,
        severity: "warning",
        kind: "style-tag-unsupported",
        detail: tagIssue.tag,
        tag: tagIssue.tag,
        element: tagIssue.element,
      });
    }

    hasContent = true;
  });

  if (startLine !== null && startTag) {
    issues.push({ line: startLine, severity: "warning", kind: "start-missing-end" });
    if (!hasContent) {
      issues.push({ line: startLine, severity: "info", kind: "empty-diagram" });
    }
  }

  return issues;
}
