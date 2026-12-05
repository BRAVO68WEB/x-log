"use client";

import { useEffect, useState } from "react";
import { useInstanceTheme } from "@/components/InstanceThemeProvider";
import { getThemeOption, type InstanceThemeOption } from "@/lib/themes";

const MONO_FALLBACK =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export function useThemePaint() {
  const { themeId } = useInstanceTheme();
  const theme = getThemeOption(themeId);
  const [light, setLight] = useState(theme.appearance === "light");
  const [mono, setMono] = useState(MONO_FALLBACK);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const update = () => {
      const appearance = getThemeOption(themeId).appearance;
      if (appearance === "light") setLight(true);
      else if (appearance === "dark") setLight(false);
      else setLight(!document.documentElement.classList.contains("dark"));

      const fromBody = getComputedStyle(document.body).getPropertyValue("--font-mono").trim();
      const fromRoot = getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim();
      setMono(fromBody || fromRoot || MONO_FALLBACK);
      setSettled(true);
    };
    update();
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", update);
    window.addEventListener("xlog-theme-changed", update);
    return () => {
      scheme.removeEventListener("change", update);
      window.removeEventListener("xlog-theme-changed", update);
    };
  }, [themeId]);

  return { theme, light, mono, settled };
}

export function waveColors(theme: InstanceThemeOption) {
  const [first, second, third, fourth] = theme.swatches;
  return {
    horizon: first ?? "#360185",
    wave: third ?? second ?? first ?? "#DE1A58",
    crest: fourth ?? third ?? second ?? "#F4B342",
  };
}
