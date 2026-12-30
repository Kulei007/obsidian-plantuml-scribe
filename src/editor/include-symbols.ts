import { extractSymbols, PlantUmlSymbol } from "../analysis/symbols";
import { extractCustomStyleClasses } from "../analysis/style-tags";
import { extractLocalIncludeRefs } from "./completion-core";

export interface ResolvedInclude {
  /** Vault path of the included file (used for cycle detection). */
  path: string;
  text: string;
}

/** Reads one `!include` target; `from` is the including file (null = source). */
export type IncludeReader = (
  target: string,
  from: string | null,
) => ResolvedInclude | null;

/**
 * Symbols of `code` plus every locally resolvable `!include` target
 * (depth-first, recursive, cycle-safe). Missing/unreadable targets are skipped
 * silently: completion must never fail because an include cannot be loaded.
 */
export function extractSymbolsWithIncludes(
  code: string,
  sourcePath: string,
  readInclude: IncludeReader,
  maxDepth = 4,
): PlantUmlSymbol[] {
  // Copy: extractSymbols returns a shared cache entry that must not be mutated.
  const symbols = [...extractSymbols(code)];
  const visited = new Set<string>(sourcePath ? [sourcePath] : []);

  const visit = (text: string, from: string | null, depth: number): void => {
    if (depth > maxDepth) return;
    for (const ref of extractLocalIncludeRefs(text)) {
      let found: ResolvedInclude | null = null;
      try {
        found = readInclude(ref.path, from);
      } catch {
        found = null;
      }
      if (!found || visited.has(found.path)) continue;
      visited.add(found.path);
      symbols.push(...extractSymbols(found.text));
      visit(found.text, found.path, depth + 1);
    }
  };

  visit(code, null, 0);
  return symbols;
}

/**
 * Custom style classes (`.aaa`) of `code` plus every locally resolvable
 * `!include` target, depth-first, recursive and cycle-safe. Classes from the
 * diagram itself come first, then included files in include order.
 */
export function extractCustomStyleClassesWithIncludes(
  code: string,
  sourcePath: string,
  readInclude: IncludeReader,
  maxDepth = 4,
): string[] {
  const classes = [...extractCustomStyleClasses(code)];
  const visited = new Set<string>(sourcePath ? [sourcePath] : []);

  const add = (names: string[]): void => {
    for (const name of names) {
      const key = name.toLowerCase();
      if (!classes.some((existing) => existing.toLowerCase() === key)) {
        classes.push(name);
      }
    }
  };

  const visit = (text: string, from: string | null, depth: number): void => {
    if (depth > maxDepth) return;
    for (const ref of extractLocalIncludeRefs(text)) {
      let found: ResolvedInclude | null = null;
      try {
        found = readInclude(ref.path, from);
      } catch {
        found = null;
      }
      if (!found || visited.has(found.path)) continue;
      visited.add(found.path);
      add(extractCustomStyleClasses(found.text));
      visit(found.text, found.path, depth + 1);
    }
  };

  visit(code, null, 0);
  return classes;
}
