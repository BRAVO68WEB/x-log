"use client";

import dynamic from "next/dynamic";
import { fieldPixelRatio } from "@/lib/motion";
import { useMotionPrefs } from "@/components/motion/useMotionPrefs";
import { useThemeCanvas } from "@/components/motion/useThemeCanvas";

const NeonGlyphs = dynamic(() => import("@/components/reactbits/NeonGlyphs"), {
  ssr: false,
});

export function LoginGlyphs() {
  const prefs = useMotionPrefs();
  const theme = useThemeCanvas();
  if (!prefs.ready || !prefs.webgl2 || prefs.reduced) return null;

  return (
    <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden="true">
      <NeonGlyphs
        colors={theme.colors}
        lightMode={theme.lightMode}
        fontFamily={theme.monoFamily}
        opacity={0.85}
        intro={false}
        paused={prefs.hidden}
        burstOnClick={false}
        dpr={fieldPixelRatio({
          saveData: prefs.saveData,
          smallScreen: prefs.smallScreen,
          interactive: true,
        })}
        className="h-full w-full"
      />
    </div>
  );
}
