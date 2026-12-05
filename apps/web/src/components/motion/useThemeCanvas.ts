"use client";

import { useEffect, useState } from "react";
import { useInstanceTheme } from "@/components/InstanceThemeProvider";
import { appearanceIsLight, themeFieldColors } from "@/lib/theme-field";
import { getThemeOption } from "@/lib/themes";

export interface ThemeCanvas {
  colors: string[];
  baseColor: string;
  lightMode: boolean;
  sansFamily: string;
  monoFamily: string;
}

const fallback: ThemeCanvas = {
  ...themeFieldColors("system"),
  sansFamily: "Inter, system-ui, sans-serif",
  monoFamily: '"JetBrains Mono", ui-monospace, monospace',
};

function tokenColor(name: string): string | null {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (!raw) return null;
  if (raw.startsWith("#") || raw.startsWith("hsl") || raw.startsWith("rgb")) return raw;
  return `hsl(${raw})`;
}

export function useThemeCanvas(): ThemeCanvas {
  const { themeId } = useInstanceTheme();
  const [canvas, setCanvas] = useState<ThemeCanvas>(fallback);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const theme = getThemeOption(themeId);
      const body = getComputedStyle(document.body);
      const mono = body.getPropertyValue("--font-mono").trim();
      const field = themeFieldColors(themeId, {
        light: appearanceIsLight(theme.appearance, media.matches),
        foreground: tokenColor("--foreground"),
      });
      setCanvas({
        ...field,
        sansFamily: body.fontFamily || fallback.sansFamily,
        monoFamily: mono || fallback.monoFamily,
      });
    };
    apply();
    media.addEventListener("change", apply);
    window.addEventListener("xlog-theme-changed", apply);
    return () => {
      media.removeEventListener("change", apply);
      window.removeEventListener("xlog-theme-changed", apply);
    };
  }, [themeId]);

  return canvas;
}
