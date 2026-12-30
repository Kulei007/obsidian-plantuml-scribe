import { stripPlantUmlCommentsWithState } from "./plantuml-context";

/**
 * Helpers for PlantUML custom style tags.
 *
 * PlantUML applies a custom style class declared inside `<style>` as a
 * stereotype: `.warn { BackgroundColor #FFD966 }` is used on an element with
 * `<<warn>>` (for example `note "Hi" as N <<warn>>`). Only elements that
 * support stereotypes can carry such a tag.
 */

const STYLE_TAG_RE = /<\/?style\b[^>]*>/gi;
const CUSTOM_CLASS_RE =
  /(?:^|[,\s}>])\.([\p{L}_][\p{L}\p{N}_-]*)(?=\s*(?:,|\{))/gu;

/**
 * Extracts custom style class names (without the leading dot) declared inside
 * `<style>` blocks. Comments are ignored; duplicate names are removed
 * case-insensitively, keeping the first spelling and declaration order.
 */
export function extractCustomStyleClasses(code: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  let inStyle = false;
  let inBlockComment = false;

  for (const raw of code.split(/\r?\n/)) {
    const scan = stripPlantUmlCommentsWithState(raw, inBlockComment);
    inBlockComment = scan.inBlockComment;
    const cleaned = scan.cleaned;

    let openedHere = false;
    STYLE_TAG_RE.lastIndex = 0;
    let tag: RegExpExecArray | null;
    while ((tag = STYLE_TAG_RE.exec(cleaned)) !== null) {
      const closing = /^<\//.test(tag[0]);
      inStyle = !closing;
      if (!closing) openedHere = true;
    }
    if (!inStyle && !openedHere) continue;

    CUSTOM_CLASS_RE.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = CUSTOM_CLASS_RE.exec(cleaned)) !== null) {
      const name = match[1];
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        names.push(name);
      }
    }
  }
  return names;
}

export interface CustomStyleTagIssue {
  /** Tag name without angle brackets. */
  tag: string;
  /** Leading keyword of the unsupported element (e.g. "alt", ":"). */
  element: string;
}

const STEREOTYPE_TAG_RE = /<<\s*([\p{L}\p{N}_-]+)\s*>>/gu;

/**
 * Element forms that cannot carry a PlantUML stereotype / style tag. The
 * check is deliberately conservative: only clearly unsupported constructs
 * are reported, so plain text lines and unknown element kinds are ignored.
 */
function unsupportedElement(line: string): string | null {
  if (/^(?:alt|opt|loop|par|par2|group|break|critical|else|and|also)\b/i.test(line)) {
    return line.split(/[\s#:{(]/)[0] ?? line;
  }
  if (
    /^(?:if|elseif|else|endif|while|endwhile|repeat|backward|fork|split|partition|swimlane|switch|case|endswitch|start|stop|detach|kill|return)\b/i.test(
      line,
    )
  ) {
    return line.split(/[\s#:{(]/)[0] ?? line;
  }
  if (line.startsWith(":")) return ":";
  if (/^(?:title|caption|header|footer|legend)\b/i.test(line)) {
    return line.split(/\s+/)[0] ?? line;
  }
  return null;
}

/**
 * Finds the first custom style tag on an unsupported element line. `line`
 * must already have comments stripped; `customClasses` are lower-cased names
 * declared in `<style>` blocks of the diagram.
 */
export function findUnsupportedCustomStyleTag(
  line: string,
  customClasses: Set<string>,
): CustomStyleTagIssue | null {
  if (customClasses.size === 0 || !line.includes("<<")) return null;
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("@")) return null;
  const element = unsupportedElement(trimmed);
  if (!element) return null;
  STEREOTYPE_TAG_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = STEREOTYPE_TAG_RE.exec(trimmed)) !== null) {
    if (customClasses.has(match[1].toLowerCase())) {
      return { tag: match[1], element };
    }
  }
  return null;
}

/** Lower-cased custom class names declared in the `<style>` blocks of `code`. */
export function customStyleClassSet(code: string): Set<string> {
  return new Set(
    extractCustomStyleClasses(code).map((name) => name.toLowerCase()),
  );
}
