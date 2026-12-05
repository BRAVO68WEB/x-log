"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useMotionPrefs } from "@/components/motion/useMotionPrefs";
import { useThemePaint } from "@/components/motion/useThemePaint";

const NeonGlyphs = dynamic(() => import("@/components/Backgrounds/NeonGlyphs"), { ssr: false });
const GradientASCII = dynamic(() => import("@/components/Backgrounds/GradientASCII"), { ssr: false });
const LetterGlitch = dynamic(() => import("@/components/Backgrounds/LetterGlitch"), { ssr: false });
const GeometryLines = dynamic(
  () => import("@/components/Backgrounds/GeometryLines").then((mod) => mod.GeometryLines),
  { ssr: false }
);

const fieldClass = "pointer-events-none absolute inset-0 -z-10";

export function LoginField() {
  const prefs = useMotionPrefs();
  const { theme, light, mono } = useThemePaint();

  if (!prefs.ready || !prefs.webgl2) return null;

  return (
    <div className={fieldClass} aria-hidden="true">
      <NeonGlyphs
        colors={theme.swatches}
        fontFamily={mono}
        opacity={0.85}
        intro={false}
        mouseInteraction={!prefs.reduced}
        burstOnClick={false}
        lightMode={light}
        paused={prefs.reduced || prefs.hidden}
        dpr={prefs.saveData ? 1 : 1.25}
      />
    </div>
  );
}

export function HomeField() {
  return (
    <div className={fieldClass} aria-hidden="true">
      <GeometryLines />
    </div>
  );
}

function PostGutter({ side }: { side: "left" | "right" }) {
  const prefs = useMotionPrefs();
  const { theme, light, mono } = useThemePaint();

  if (!prefs.ready || !prefs.webgl2 || prefs.reduced) return null;

  const fade =
    side === "left"
      ? "linear-gradient(to right, #000 0%, #000 72%, transparent)"
      : "linear-gradient(to left, #000 0%, #000 72%, transparent)";

  return (
    <div
      className={
        side === "left"
          ? "pointer-events-none fixed inset-y-0 left-0 -z-10 overflow-hidden"
          : "pointer-events-none fixed inset-y-0 right-0 -z-10 overflow-hidden"
      }
      style={{
        width: "max(0px, calc(50vw - 42rem))",
        maskImage: fade,
        WebkitMaskImage: fade,
      }}
      aria-hidden="true"
    >
      <LetterGlitch
        glitchColors={theme.swatches}
        fontFamily={mono}
        lightMode={light}
        baseOpacity={0.28}
        glitchAmount={0.35}
        density={0.62}
        centerFade={0}
        edgeFade={0.12}
        flow={0.25}
        speed={0.55}
        smooth
        interactive={false}
        clickEffect="none"
        intro={false}
        dpr={1}
      />
    </div>
  );
}

export function PostField() {
  return (
    <>
      <PostGutter side="left" />
      <PostGutter side="right" />
    </>
  );
}

export function DefaultField() {
  const pathname = usePathname();
  if (pathname === "/login" || pathname.startsWith("/u/")) return null;
  return <PostField />;
}

export function ProfileField() {
  const prefs = useMotionPrefs();
  const { theme, light, mono } = useThemePaint();

  if (!prefs.ready || !prefs.webgl2 || prefs.reduced) return null;

  return (
    <div
      className="pointer-events-none absolute left-1/2 top-0 -z-10 h-full w-screen -translate-x-1/2"
      style={{
        maskImage: "linear-gradient(to bottom, #000 78%, transparent)",
        WebkitMaskImage: "linear-gradient(to bottom, #000 78%, transparent)",
      }}
      aria-hidden="true"
    >
      <GradientASCII
        colors={theme.swatches}
        shape="horizon"
        fontFamily={mono}
        lightMode={light}
        intro={false}
        mouseInteraction={false}
        clickEffect="none"
        speed={0.4}
        gradientOpacity={0.85}
        glyphOpacity={0.85}
        glow={0.22}
        flicker={0.16}
        grain={0.06}
        dpr={prefs.saveData ? 1 : 1.25}
      />
    </div>
  );
}
