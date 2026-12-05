/** Shared with the CSS variables in theme.css. Framer and CSS must use these numbers. */
export const motionDuration = {
  fast: 0.12,
  base: 0.2,
  enter: 0.4,
} as const;

export const motionEase = [0.22, 1, 0.36, 1] as const;

export const STAGGER_S = 0.06;
export const STAGGER_CAP = 6;

export function staggerDelay(index: number): number {
  const step = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  return Math.min(step, STAGGER_CAP) * STAGGER_S;
}

export function fieldPixelRatio(options: {
  saveData: boolean;
  smallScreen: boolean;
  interactive: boolean;
}): number {
  if (options.saveData || options.smallScreen) return 1;
  return options.interactive ? 1.25 : 1;
}
