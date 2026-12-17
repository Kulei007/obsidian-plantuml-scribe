/** draw.io quick-style fills (classic mxgraph pastel set). */
export const QUICK_FILLS = [
  "#ffffff",
  "#f5f5f5",
  "#dae8fc",
  "#d5e8d4",
  "#ffe6cc",
  "#fff2cc",
  "#f8cecc",
  "#e1d5e7",
];

/** Border colors used by the draw.io quick styles (for swatch outlines). */
export const QUICK_STROKES = [
  "#000000",
  "#666666",
  "#6c8ebf",
  "#82b366",
  "#d79b00",
  "#d6b656",
  "#b85450",
  "#9673a6",
];

/** draw.io standard color grid (5 rows x 8 columns). */
export const STANDARD_COLORS = [
  "#000000",
  "#993300",
  "#333300",
  "#003300",
  "#003366",
  "#000080",
  "#333399",
  "#333333",
  "#800000",
  "#ff6600",
  "#808000",
  "#008000",
  "#008080",
  "#0000ff",
  "#666699",
  "#808080",
  "#ff0000",
  "#ff9900",
  "#99cc00",
  "#339966",
  "#33cccc",
  "#3366ff",
  "#800080",
  "#999999",
  "#ff00ff",
  "#ffcc00",
  "#ffff00",
  "#00ff00",
  "#00ffff",
  "#00ccff",
  "#993366",
  "#c0c0c0",
  "#ff99cc",
  "#ffcc99",
  "#ffff99",
  "#ccffcc",
  "#ccffff",
  "#99ccff",
  "#cc99ff",
  "#ffffff",
];

/** Normalizes `#rgb` / `rgb` / `#rrggbb` / `rrggbb` to lower-case `#rrggbb`. */
export function normalizeHex(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;

  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (/^#[0-9a-f]{6}$/.test(withHash)) return withHash;

  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(withHash);
  if (short) {
    return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  }

  return null;
}

export function hexToRgb(
  hex: string,
): { r: number; g: number; b: number } | null {
  const normalized = normalizeHex(hex);
  if (!normalized) return null;

  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16),
  };
}

function alphaByte(alpha: number): string {
  const clamped = Math.min(1, Math.max(0, alpha));
  return Math.round(clamped * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
}

/**
 * Formats a PlantUML hex color: `#RRGGBB`, or `#RRGGBBAA` when alpha < 1.
 * `forceEightDigits` keeps the 8-digit form even for fully opaque colors.
 */
export function formatPlantUmlColor(
  hex: string,
  alpha = 1,
  forceEightDigits = false,
): string {
  const normalized = normalizeHex(hex) ?? "#000000";
  const upper = normalized.toUpperCase();
  if (alpha < 1 || forceEightDigits) {
    return `${upper}${alphaByte(alpha)}`;
  }
  return upper;
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Parses a hex literal into the 6-digit color plus optional alpha byte. */
export function parseHexLiteral(
  raw: string,
): { hex: string; alpha: number; eightDigit: boolean } | null {
  const body = raw.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]+$/.test(body)) return null;
  if (body.length === 3) {
    const hex = normalizeHex(`#${body}`);
    return hex ? { hex, alpha: 1, eightDigit: false } : null;
  }
  if (body.length === 6) {
    return { hex: `#${body.toLowerCase()}`, alpha: 1, eightDigit: false };
  }
  if (body.length === 8) {
    return {
      hex: `#${body.slice(0, 6).toLowerCase()}`,
      alpha: parseInt(body.slice(6, 8), 16) / 255,
      eightDigit: true,
    };
  }
  return null;
}

/**
 * Parses user input in the color dialog: `#rrggbb`, `#rgb`, `#rrggbbaa`,
 * `rgb(r, g, b)`, `rgba(r, g, b, a)` or bare `r, g, b[, a]`.
 */
export function parseColorInput(
  text: string,
): { hex: string; alpha?: number } | null {
  const trimmed = text.trim();
  const hex8 = /^#?([0-9a-fA-F]{6})([0-9a-fA-F]{2})$/.exec(trimmed);
  if (hex8) {
    return {
      hex: `#${hex8[1].toLowerCase()}`,
      alpha: parseInt(hex8[2], 16) / 255,
    };
  }

  const hex = normalizeHex(trimmed);
  if (hex) return { hex };

  const wrapped =
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([01](?:\.\d+)?))?\s*\)$/i.exec(
      trimmed,
    );
  const bare =
    /^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([01](?:\.\d+)?))?$/.exec(
      trimmed,
    );
  const match = wrapped ?? bare;
  if (!match) return null;

  const components = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (components.some((value) => value < 0 || value > 255)) return null;

  return {
    hex: rgbToHex(components[0], components[1], components[2]),
    alpha: match[4] === undefined ? undefined : Number(match[4]),
  };
}
