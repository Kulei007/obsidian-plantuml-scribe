import { stripPlantUmlComments } from "../templates";

export interface DefaultFontInjection {
  code: string;
  injected: boolean;
  /** 1-based line number of the injected `skinparam defaultFontName` line. */
  injectedLine: number;
}

/**
 * Cleans Obsidian's `textFontFamily` value (a CSS font stack) for use as an
 * unquoted PlantUML skinparam value. PlantUML wraps quoted values containing
 * commas in single quotes, which turns the whole stack into one family name;
 * leaving it unquoted makes it pass through as a valid CSS font list.
 */
export function sanitizeFontStack(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let stack = raw
    .split("")
    .map((ch) => {
      if (ch === "\r" || ch === "\n") return " ";
      return ch.charCodeAt(0) < 32 ? "" : ch;
    })
    .join("")
    .trim();
  if (stack.length >= 2) {
    const first = stack[0];
    const last = stack[stack.length - 1];
    if ((first === '"' || first === "'") && first === last) {
      const inner = stack.slice(1, -1);
      if (!inner.includes(first)) stack = inner.trim();
    }
  }
  return stack;
}

const CJK_FONT_NAME_RE = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/;
const CJK_REGION_RE = /(?:^|[\s_-])(?:SC|TC|HK|TW|JP|KR|CN|CJK)(?:$|[\s_-])/i;
const CJK_KNOWN_FONT_RE =
  /noto\s+(?:sans|serif)\s+(?:sc|tc|hk|jp|kr|cjk)|source\s+han|sarasa|lxgw|pingfang|yahei|simsun|simhei|fangsong|kaiti|dengxian|mingliu|hiragino|meiryo|malgun|yu\s*gothic|ms\s*gothic|batang|gulim|wenquanyi|songti|heiti|harmonyos|droid\s+sans\s+fallback|st(?:song|heiti|kaiti|fangsong|xihei)/i;
const GENERIC_FAMILY_RE =
  /^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|-apple-system|blinkmacsystemfont)$/i;

function unquoteFamily(token: string): string {
  const trimmed = token.trim();
  if (trimmed.length >= 2) {
    const first = trimmed[0];
    if (
      (first === '"' || first === "'") &&
      trimmed[trimmed.length - 1] === first
    ) {
      return trimmed.slice(1, -1).trim();
    }
  }
  return trimmed;
}

/** Splits a CSS font stack on commas outside quotes. */
export function splitFontFamilies(stack: string): string[] {
  const families: string[] = [];
  let current = "";
  let quote: string | null = null;
  for (const ch of stack) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
    } else if ((ch === '"' || ch === "'") && current.trim() === "") {
      quote = ch;
      current += ch;
    } else if (ch === ",") {
      if (current.trim()) families.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) families.push(current.trim());
  return families;
}

/** Whether a font family name implies CJK glyph coverage. */
export function isCjkCapableFontFamily(family: string): boolean {
  const name = unquoteFamily(family);
  if (!name) return false;
  return (
    CJK_FONT_NAME_RE.test(name) ||
    CJK_REGION_RE.test(name) ||
    CJK_KNOWN_FONT_RE.test(name)
  );
}

/**
 * Builds the default `skinparam defaultFontName` stack from Obsidian's Text
 * font (`textFontFamily`) and Monospace font (`monospaceFontFamily`) settings
 * so that CSS per-glyph fallback renders Latin characters with the monospace
 * font and CJK characters with the text font:
 *   Latin-only monospace fonts → text font stack → CJK-capable monospace
 *   fonts → generic/system fallbacks.
 * CJK-capable monospace fonts are placed after the text stack so they do not
 * capture Chinese glyphs; generic families go last so system CJK fallback
 * cannot bypass the text font.
 */
export function buildDiagramFontStack(
  textFontFamily: unknown,
  monospaceFontFamily: unknown,
): string {
  const textStack = sanitizeFontStack(textFontFamily);
  const monoStack = sanitizeFontStack(monospaceFontFamily);
  if (!textStack) return monoStack;
  if (!monoStack) return textStack;

  const latinMono: string[] = [];
  const cjkMono: string[] = [];
  const genericMono: string[] = [];
  for (const family of splitFontFamilies(monoStack)) {
    const name = unquoteFamily(family).toLowerCase();
    if (GENERIC_FAMILY_RE.test(name)) {
      genericMono.push(family);
    } else if (isCjkCapableFontFamily(family)) {
      cjkMono.push(family);
    } else {
      latinMono.push(family);
    }
  }

  const ordered = [
    ...latinMono,
    ...splitFontFamilies(textStack),
    ...cjkMono,
    ...genericMono,
  ];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const family of ordered) {
    const key = unquoteFamily(family).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(family);
  }
  return result.join(", ");
}

/** Whether the diagram code already sets `skinparam defaultFontName`. */
export function hasExplicitDefaultFontName(code: string): boolean {
  let inSkinparamBlock = false;
  for (const rawLine of stripPlantUmlComments(code).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (inSkinparamBlock) {
      if (/^defaultFontName\b/i.test(line)) return true;
      if (line.startsWith("}")) inSkinparamBlock = false;
      continue;
    }
    if (/^skinparam\s*\{[^}]*\bdefaultFontName\b/i.test(line)) return true;
    if (/^skinparam\s+defaultFontName\b/i.test(line)) return true;
    if (/^skinparam\s*\{\s*$/i.test(line)) {
      inSkinparamBlock = true;
    }
  }
  return false;
}

/** 0-based index of the first `@start...` line, skipping comments. */
export function findStartLineIndex(lines: string[]): number {
  let inBlockComment = false;
  for (let i = 0; i < lines.length; i++) {
    let text = lines[i];
    if (inBlockComment) {
      const close = text.indexOf("'/");
      if (close < 0) continue;
      text = text.slice(close + 2);
      inBlockComment = false;
    }
    text = text.replace(/\/'[\s\S]*?'\//g, " ");
    const open = text.indexOf("/'");
    if (open >= 0) {
      text = text.slice(0, open);
      inBlockComment = true;
    }
    const trimmed = text.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("'")) continue;
    if (/^@start\w+/i.test(trimmed)) return i;
    if (trimmed.startsWith("@")) break;
  }
  return -1;
}

/**
 * Prepends `skinparam defaultFontName <stack>` right after the `@start...`
 * line (or at the very top when there is none). Later skinparam, theme or
 * `<style>` font declarations in the diagram still win, so the Obsidian text
 * font is only a default.
 */
export function applyDefaultFont(
  code: string,
  fontStack: string,
): DefaultFontInjection {
  const stack = sanitizeFontStack(fontStack);
  if (!stack || hasExplicitDefaultFontName(code)) {
    return { code, injected: false, injectedLine: 0 };
  }
  const lines = code.split(/\r?\n/);
  const startIndex = findStartLineIndex(lines);
  const insertAt = startIndex >= 0 ? startIndex + 1 : 0;
  lines.splice(insertAt, 0, `skinparam defaultFontName ${stack}`);
  return {
    code: lines.join("\n"),
    injected: true,
    injectedLine: insertAt + 1,
  };
}

/**
 * Maps an engine-reported 1-based error line back to the user's code when the
 * default-font line was injected.
 */
export function mapErrorLineAfterInjection(
  line: number | undefined,
  injection: DefaultFontInjection,
): number | undefined {
  if (line === undefined || !injection.injected) return line;
  return line > injection.injectedLine ? line - 1 : line;
}
