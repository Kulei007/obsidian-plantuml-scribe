export interface PlantUmlTheme {
  name: string;
  displayName: string;
  description: string;
}

interface ThemesGlobal {
  PLANTUML_THEMES?: Record<string, string>;
}

function parseHeaderValue(source: string, key: string): string {
  const match = new RegExp(`^${key}:\\s*(.+)$`, "m").exec(source);
  if (!match) return "";
  return match[1].trim().replace(/^["']|["']$/g, "");
}

function readThemeMap(): Record<string, string> {
  const holder = window as unknown as ThemesGlobal;
  return holder.PLANTUML_THEMES ?? {};
}

/** All bundled `!theme` definitions (themes.js registers the global). */
export function listThemes(): PlantUmlTheme[] {
  const map = readThemeMap();
  const themes: PlantUmlTheme[] = [];
  for (const [name, body] of Object.entries(map)) {
    if (name === "_none_") continue;
    themes.push({
      name,
      displayName: parseHeaderValue(body, "display_name") || name,
      description: parseHeaderValue(body, "description"),
    });
  }
  themes.sort((a, b) => a.name.localeCompare(b.name));
  return themes;
}

export function themeExists(name: string): boolean {
  const map = readThemeMap();
  if (name === "_none_") return true;
  return Object.prototype.hasOwnProperty.call(map, name);
}

export function themeDisplayName(name: string): string {
  const body = readThemeMap()[name];
  if (!body) return name;
  return parseHeaderValue(body, "display_name") || name;
}

/** `!theme` candidates filtered by a typed prefix (case-insensitive). */
export function findThemes(prefix: string): PlantUmlTheme[] {
  const lower = prefix.trim().toLowerCase();
  const themes = listThemes();
  if (!lower) return themes;
  return themes.filter(
    (theme) =>
      theme.name.toLowerCase().startsWith(lower) ||
      theme.displayName.toLowerCase().includes(lower),
  );
}
