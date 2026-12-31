/**
 * Activity-diagram (beta syntax) arrow helpers.
 *
 * Besides a plain `->`, PlantUML accepts styled arrows whose bracket contains
 * optional colors (`;`-separated) followed by line-style modifiers
 * (`,`-separated), for example `-[dashed]->`, `-[#green,dashed]->`,
 * `-[#red;#green]->` or `-[#blue,dashed;dotted]->`.
 */
export const ACTIVITY_ARROW_STYLES = [
  "dashed",
  "dotted",
  "bold",
  "plain",
  "hidden",
  "norank",
  "thickness=1",
  "thickness=2",
  "thickness=3",
] as const;

export const ACTIVITY_ARROW_COLORS = [
  "#red",
  "#blue",
  "#green",
  "#orange",
  "#gray",
  "#black",
  "#white",
  "#purple",
  "#maroon",
  "#yellow",
] as const;

/** Ready-to-insert activity arrows offered by general keyword completion. */
export const ACTIVITY_ARROW_OPTIONS = [
  "->",
  "-[dashed]->",
  "-[dotted]->",
  "-[bold]->",
  "-[plain]->",
  "-[hidden]->",
] as const;

/**
 * Completes an activity arrow being typed. `prefix` starts at `-[` and holds
 * everything up to the cursor, optionally including a closing `]`/`-`.
 */
export function activityArrowCandidates(prefix: string): string[] {
  const match = /^-\[([^\]\n]*?)(?:\])?(?:-)?$/.exec(prefix);
  if (!match) return [];
  const content = match[1];
  const sepIndex = Math.max(
    content.lastIndexOf(","),
    content.lastIndexOf(";"),
  );
  const head = sepIndex >= 0 ? content.slice(0, sepIndex + 1) : "";
  const token = (
    sepIndex >= 0 ? content.slice(sepIndex + 1) : content
  ).trim();
  const lower = token.toLowerCase();
  const existing = new Set(
    head
      .split(/[;,]/)
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean),
  );
  const styles = ACTIVITY_ARROW_STYLES.filter(
    (style) =>
      !existing.has(style) && (lower === "" || style.startsWith(lower)),
  );
  const colors = ACTIVITY_ARROW_COLORS.filter(
    (color) =>
      !existing.has(color) && (lower === "" || color.startsWith(lower)),
  );
  let tokens: string[];
  if (lower.startsWith("#")) {
    tokens = colors;
  } else if (sepIndex >= 0 && content[sepIndex] === ";") {
    // After `;` comes another color, unless a comma already opened the style
    // part (e.g. `-[#blue,dashed;dotted]->`).
    tokens = content.includes(",") ? styles : colors;
  } else if (sepIndex >= 0) {
    tokens = styles;
  } else {
    tokens = [...styles, ...colors];
  }
  return tokens.map((tokenValue) => `-[${head}${tokenValue}]->`);
}
