"use client";

import dynamic from "next/dynamic";
import { GeometryLines } from "@/components/Backgrounds/GeometryLines";
import { useMotionPrefs } from "@/components/motion/useMotionPrefs";
import { useThemeCanvas } from "@/components/motion/useThemeCanvas";
import { landingFieldMode } from "@/lib/landing-field";
import { fieldPixelRatio } from "@/lib/motion";

const MagnetLines = dynamic(() => import("@/components/reactbits/MagnetLines"), {
  ssr: false,
});

export function LandingField() {
  const prefs = useMotionPrefs();
  const theme = useThemeCanvas();
  const mode = landingFieldMode(process.env.NEXT_PUBLIC_LANDING_FIELD);
  const magnet = mode === "magnet" && prefs.ready && prefs.webgl2 && !prefs.reduced;
  const line = theme.colors[2] ?? theme.baseColor;
  const accent = theme.colors[3] ?? theme.colors[1] ?? line;

  return (
    <>
      {magnet ? (
        <div className="pointer-events-none fixed inset-0 -z-10 opacity-45" aria-hidden="true">
          <MagnetLines
            spacing={56}
            lineColor={line}
            accentColor={accent}
            intro={false}
            idle={false}
            clickPulse={false}
            edgeFade={0.35}
            lineWidth={1.25}
            lineHeight={14}
            maxDevicePixelRatio={fieldPixelRatio({
              saveData: prefs.saveData,
              smallScreen: prefs.smallScreen,
              interactive: true,
            })}
          />
        </div>
      ) : (
        <GeometryLines motion={prefs.ready && !prefs.reduced} />
      )}
    </>
  );
}
