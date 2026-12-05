import { getThemeOption, type InstanceThemeId, type ThemeAppearance } from "@/lib/themes";

export function appearanceIsLight(appearance: ThemeAppearance, prefersDark: boolean): boolean {
  if (appearance === "light") return true;
  if (appearance === "dark") return false;
  return !prefersDark;
}

/**
 * Canvas colors from the operator swatches. Order is deep, mid, hot, highlight.
 * An optional foreground token is appended so light and dark themes both keep a readable stop.
 */
export function themeFieldColors(
  themeId: InstanceThemeId,
  options?: { light?: boolean; foreground?: string | null }
): { colors: string[]; baseColor: string; lightMode: boolean } {
  const theme = getThemeOption(themeId);
  const swatches = theme.swatches.filter((color) => color.trim().length > 0);
  const palette = swatches.length > 0 ? swatches : ["#26251e"];
  const lightMode = options?.light ?? theme.appearance === "light";
  const colors = [...palette];
  const foreground = options?.foreground?.trim();
  if (foreground && !colors.includes(foreground)) {
    colors.push(foreground);
  }
  const baseColor = lightMode
    ? palette[palette.length - 1]
    : palette[Math.min(1, palette.length - 1)];
  return {
    colors: colors.slice(0, 8),
    baseColor,
    lightMode,
  };
}
