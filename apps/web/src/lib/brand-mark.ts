export const BRAND_TEXT = "x-log";

export type BrandMarkVariant = "nav" | "footer" | "tile" | "hero";

/** Interactive neon only on the login tile and the landing masthead. */
export function brandMarkIsInteractive(variant: BrandMarkVariant): boolean {
  return variant === "hero";
}

export function shouldMountBrandWebgl(options: {
  ready: boolean;
  reduced: boolean;
  webgl2: boolean;
}): boolean {
  return options.ready && options.webgl2 && !options.reduced;
}
