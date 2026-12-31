/**
 * Parses a PlantUML SVG string into a DOM element, dropping active content
 * (scripts, event handler attributes, javascript: links) before insertion.
 */
export function parseSvgElement(svg: string): SVGSVGElement | null {
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = parsed.documentElement;
  if (!root || root.nodeName.toLowerCase() === "parsererror") return null;

  root.querySelectorAll("script").forEach((node) => node.remove());
  for (const element of Array.from(root.querySelectorAll("*"))) {
    for (const attr of Array.from(element.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on")) {
        element.removeAttribute(attr.name);
        continue;
      }
      if (
        (name === "href" || name === "xlink:href") &&
        /^\s*javascript:/i.test(attr.value)
      ) {
        element.removeAttribute(attr.name);
      }
    }
  }
  return root as unknown as SVGSVGElement;
}

export function injectSvg(container: HTMLElement, svg: string): SVGSVGElement | null {
  const element = parseSvgElement(svg);
  if (!element) return null;
  container.empty();
  container.appendChild(element);
  return element;
}

const TRANSPARENT_COLOR_ATTRIBUTES = new Set([
  "fill",
  "stroke",
  "stop-color",
  "flood-color",
  "lighting-color",
]);

function isFullyTransparentHex(value: string): boolean {
  return /^#[0-9a-f]{6}00$/i.test(value.trim());
}

function normalizeTransparentStyle(style: string): string {
  return style.replace(
    /((?:fill|stroke|stop-color|flood-color|lighting-color)\s*:\s*)#[0-9a-f]{6}00\b/gi,
    "$1none",
  );
}

/**
 * Rewrites fully transparent 8-digit hex colors (`#RRGGBB00`) as `none`.
 *
 * PlantUML uses `fill="#00000000"` / `stroke="#00000000"` for transparent hit
 * areas. Some SVG consumers (PDF converters, editors, older renderers) parse
 * that as opaque black, turning subtle lifelines and reference boxes into
 * black bars. `none` is understood everywhere and has the same meaning.
 */
export function normalizeSvgTransparentColors(svgMarkup: string): string {
  if (!/00/i.test(svgMarkup) || !svgMarkup.includes("#")) return svgMarkup;
  const parsed = new DOMParser().parseFromString(svgMarkup, "image/svg+xml");
  const root = parsed.documentElement;
  if (!root || root.nodeName.toLowerCase() === "parsererror") return svgMarkup;

  let changed = false;
  for (const element of [root, ...Array.from(root.querySelectorAll("*"))]) {
    for (const attr of Array.from(element.attributes)) {
      const name = attr.name.toLowerCase();
      if (name === "style") {
        const normalized = normalizeTransparentStyle(attr.value);
        if (normalized !== attr.value) {
          element.setAttribute(attr.name, normalized);
          changed = true;
        }
      } else if (
        TRANSPARENT_COLOR_ATTRIBUTES.has(name) &&
        isFullyTransparentHex(attr.value)
      ) {
        element.setAttribute(attr.name, "none");
        changed = true;
      }
    }
  }
  return changed ? new XMLSerializer().serializeToString(root) : svgMarkup;
}

/** SVG intrinsic size: width/height attributes, falling back to the viewBox. */
export function svgDimensions(svg: string): { width: number; height: number } | null {
  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = parsed.documentElement;
  if (!root || root.nodeName.toLowerCase() === "parsererror") return null;
  return dimensionsOf(root);
}

function dimensionsOf(root: Element): { width: number; height: number } | null {
  let width = parseFloat(root.getAttribute("width") ?? "");
  let height = parseFloat(root.getAttribute("height") ?? "");
  const viewBox = (root.getAttribute("viewBox") ?? "")
    .split(/[\s,]+/)
    .map(Number);
  if (
    (!Number.isFinite(width) || !Number.isFinite(height)) &&
    viewBox.length === 4 &&
    viewBox.every(Number.isFinite)
  ) {
    width = viewBox[2];
    height = viewBox[3];
  }
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  return { width, height };
}

/** Adds a white backdrop rect so SVG exports are not transparent. */
export function withOpaqueBackground(svgMarkup: string): string {
  const compatibleMarkup = normalizeSvgTransparentColors(svgMarkup);
  const parsed = new DOMParser().parseFromString(compatibleMarkup, "image/svg+xml");
  const root = parsed.documentElement as unknown as SVGSVGElement;
  if (!root || root.nodeName.toLowerCase() === "parsererror") {
    return compatibleMarkup;
  }
  const viewBox = (root.getAttribute("viewBox") ?? "")
    .split(/[\s,]+/)
    .map(Number);
  const width =
    viewBox.length === 4 && Number.isFinite(viewBox[2])
      ? viewBox[2]
      : parseFloat(root.getAttribute("width") ?? "") || 800;
  const height =
    viewBox.length === 4 && Number.isFinite(viewBox[3])
      ? viewBox[3]
      : parseFloat(root.getAttribute("height") ?? "") || 600;
  const rect = createSvg("rect", {
    attr: {
      x: "0",
      y: "0",
      width: String(width),
      height: String(height),
      fill: "#ffffff",
    },
  });
  root.insertBefore(rect, root.firstChild);
  return new XMLSerializer().serializeToString(root);
}

export async function svgToPng(
  svg: string,
  scale: number,
  transparent: boolean,
  messages: { decodeFailed: string; canvasUnavailable: string; pngEncodeFailed: string },
): Promise<ArrayBuffer> {
  const parsed = new DOMParser().parseFromString(
    normalizeSvgTransparentColors(svg),
    "image/svg+xml",
  );
  const svgEl = parsed.documentElement as unknown as SVGSVGElement;
  const size = dimensionsOf(svgEl) ?? { width: 800, height: 600 };
  const { width, height } = size;

  svgEl.setAttribute("width", String(width));
  svgEl.setAttribute("height", String(height));

  const serialized = new XMLSerializer().serializeToString(svgEl);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`;

  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(messages.decodeFailed));
    image.src = url;
  });

  const canvas = createEl("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const context = canvas.getContext("2d");
  if (!context) throw new Error(messages.canvasUnavailable);

  if (!transparent) {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error(messages.pngEncodeFailed);

  return blob.arrayBuffer();
}
