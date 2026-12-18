/**
 * Arrow-token helpers for arrow autocompletion. PlantUML arrows consist of
 * symbols (`- < > | . * # + } ^`) and occasionally `o`/`x` endpoint letters
 * (e.g. `o->`, `x--`, `->o`).
 */
const ARROW_QUERY_RE =
  /^(?:[-<>|.*#+^{}~][-<>|.*#+^{}~ox]*|[ox]-+>?[>ox]*)$/i;

const TRAILING_ARROW_RE =
  /(?:^|\s)([-<>|.*#+^{}~][-<>|.*#+^{}~ox]*|[ox]-+>?[>ox]*)$/i;

export function isArrowQuery(query: string): boolean {
  return ARROW_QUERY_RE.test(query);
}

/** Trailing arrow token being typed at the cursor, or null. */
export function matchTrailingArrowToken(beforeCursor: string): string | null {
  const match = TRAILING_ARROW_RE.exec(beforeCursor);
  return match ? match[1] : null;
}
