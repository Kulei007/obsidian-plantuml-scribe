declare module "@plantuml/core" {
  export interface PlantUmlRenderOptions {
    dark?: boolean;
    maxSvgSize?: number;
  }

  export function render(
    lines: string[],
    targetId: string,
    options?: PlantUmlRenderOptions | null,
  ): void;

  export function renderToString(
    lines: string[],
    onSuccess: (svg: string) => void,
    onError: (message: string) => void,
    options?: PlantUmlRenderOptions | null,
  ): void;
}

declare module "@plantuml/core/themes.js";

declare module "@plantuml/core/viz-global.js" {
  export const engines: string[];
  export const formats: string[];
  export const graphvizVersion: string;
  export const instance: unknown;
  const Viz: {
    engines: string[];
    formats: string[];
    graphvizVersion: string;
    instance: unknown;
  };
  export default Viz;
}
