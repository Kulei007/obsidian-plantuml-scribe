export interface ErrorSvgInfo {
  isError: boolean;
  /** 1-based line reported by PlantUML (`[From textarea (line N)]`). */
  line?: number;
  message?: string;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCharCode(parseInt(code, 16)),
    )
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/** Extracts the visible text lines of an SVG produced by PlantUML. */
export function extractSvgTextLines(svg: string): string[] {
  const lines: string[] = [];
  const textRe = /<text\b[^>]*>([\s\S]*?)<\/text>/gi;
  let match: RegExpExecArray | null;
  while ((match = textRe.exec(svg)) !== null) {
    const raw = match[1].replace(/<[^>]+>/g, "");
    const text = decodeEntities(raw).replace(/\u00a0/g, " ").trim();
    if (text) lines.push(text);
  }
  return lines;
}

const ERROR_PATTERNS: RegExp[] = [
  /Syntax Error\?/i,
  /cannot include/i,
  /Cannot load theme/i,
  /An error has occurred/i,
  /contains errors/i,
  /Error line \d+/i,
  /Cannot find Graphviz/i,
  /File not found/i,
  /\[From textarea \(line \d+\)\]/i,
];

const LINE_RE = /\(line (\d+)\)/i;
const MESSAGE_LINE_RE =
  /Syntax Error|Cannot include|Cannot load theme|An error has occurred|contains errors|Error line \d+|Cannot find Graphviz|File not found/i;

/**
 * PlantUML reports syntax / include / theme failures by rendering an error
 * image SVG through the normal success callback. This detects that image and
 * extracts the offending line plus the human-readable reason.
 */
export function parseErrorSvg(svg: string): ErrorSvgInfo {
  const lines = extractSvgTextLines(svg);
  let line: number | undefined;
  let message: string | undefined;
  let matched = false;

  for (const text of lines) {
    const lineMatch = LINE_RE.exec(text);
    if (lineMatch) {
      line = Number(lineMatch[1]);
      matched = true;
      continue;
    }
    if (MESSAGE_LINE_RE.test(text)) {
      matched = true;
      if (!message) message = text;
    }
  }

  if (!matched) {
    // Fall back to the raw markup for error text set outside <text> nodes.
    for (const pattern of ERROR_PATTERNS) {
      const match = pattern.exec(svg);
      if (match) {
        matched = true;
        message = message ?? match[0];
        break;
      }
    }
  }

  if (!matched) return { isError: false };

  if (!message) {
    message =
      lines.find((text) => !/^PlantUML version/i.test(text) && !/^@start/i.test(text) && !LINE_RE.test(text)) ??
      "PlantUML error";
  }
  // Strip PlantUML's line label prefix when it got merged into the message.
  if (line !== undefined && message.includes("(line")) {
    message = message.replace(/\[?\s*From textarea\s*\(line \d+\)\s*\]?\s*/i, "").trim() || message;
  }

  return { isError: true, line, message };
}
