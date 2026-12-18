export type HeroStoryConfig = {
  key: string;
  tab: string;
  eye: string;
  title: string;
  sub: string;
  te: string;
  pid: number;
  v: number;
  cta: string;
  chips: string[];
  steps: Array<[string, string, (k: string) => string, ((sv: SVGSVGElement, k: string) => () => void)?]>;
};

export const STORIES: HeroStoryConfig[];
export const T: Record<string, (k: string) => string>;
export function runGhani(sv: SVGSVGElement, k: string): () => void;
export function loadLottie(): Promise<{ loadAnimation: (opts: unknown) => { destroy: () => void; addEventListener: (ev: string, fn: () => void) => void } }>;
