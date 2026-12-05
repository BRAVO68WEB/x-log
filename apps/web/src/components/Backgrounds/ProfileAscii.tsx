"use client";

import dynamic from "next/dynamic";
import { fieldPixelRatio } from "@/lib/motion";
import { useMotionPrefs } from "@/components/motion/useMotionPrefs";
import { useThemeCanvas } from "@/components/motion/useThemeCanvas";

const GradientASCII = dynamic(() => import("@/components/reactbits/GradientASCII"), {
  ssr: false,
});

export function ProfileAscii() {
  const prefs = useMotionPrefs();
  const theme = useThemeCanvas();
  if (!prefs.ready || !prefs.webgl2 || prefs.reduced) return null;

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <GradientASCII
        colors={theme.colors}
        lightMode={theme.lightMode}
        fontFamily={theme.monoFamily}
        mouseInteraction={!prefs.coarsePointer}
        clickEffect="none"
        intro
        speed={prefs.hidden ? 0 : 0.6}
        flow={prefs.hidden ? 0 : 0.35}
        cellSize={prefs.smallScreen ? 22 : 16}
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
