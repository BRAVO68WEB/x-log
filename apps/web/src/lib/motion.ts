/** Matches the motion custom properties on :root in theme.css. */
export const motion = {
  durationFast: 120,
  durationBase: 200,
  durationEnter: 400,
  easeOut: [0.22, 1, 0.36, 1] as const,
  staggerMs: 60,
  staggerSteps: 6,
};

const STAGGER_S = 0.06;
const STAGGER_CAP = 6;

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
