"use client";

import dynamic from "next/dynamic";
import { useMotionPrefs } from "@/components/motion/useMotionPrefs";
import { useThemePaint } from "@/components/motion/useThemePaint";
import { cn } from "@/lib/utils";

const NeonLogo = dynamic(() => import("@/components/motion/NeonLogo"), { ssr: false });
const TechText = dynamic(() => import("@/components/motion/TechText"), { ssr: false });

function readableStops(swatches: string[]): string[] {
  const bright = swatches.filter((hex) => relativeLuminance(hex) >= 0.15);
  return bright.length >= 2 ? bright : swatches;
}

function relativeLuminance(hex: string): number {
  const raw = hex.trim().replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((channel) => channel + channel)
          .join("")
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 1;
  const value = Number.parseInt(full, 16);
  const channel = (byte: number) => {
    const s = byte / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const r = channel((value >> 16) & 255);
  const g = channel((value >> 8) & 255);
  const b = channel(value & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function NeonSign({ text, className }: { text: string; className?: string }) {
  const prefs = useMotionPrefs();
  const { theme } = useThemePaint();
  const colors = readableStops(theme.swatches);
  const base = colors[colors.length - 1] ?? colors[0];

  if (!prefs.ready || !prefs.webgl2 || prefs.reduced) {
    return (
      <span className="font-heading text-2xl leading-none tracking-[-0.04em] text-foreground sm:text-3xl">
        {text}
      </span>
    );
  }

  return (
    <span className={cn("relative block", className)} role="img" aria-label={text}>
      <NeonLogo
        text={text}
        colors={colors}
        baseColor={base}
        fontWeight={500}
        scale={0.78}
        heat={0.45}
        radius={1.2}
        softness={0.3}
        swell={0.08}
        idle="drift"
        speed={0.8}
        igniteOnClick={false}
        interactive
        intro={false}
        opacity={1}
        dpr={prefs.saveData ? 1 : 1.25}
      />
    </span>
  );
}

export function TechSign({ text, className }: { text: string; className?: string }) {
  const prefs = useMotionPrefs();
  const { theme } = useThemePaint();
  const accent = readableStops(theme.swatches).at(-1);

  if (!prefs.ready || prefs.reduced) {
    return (
      <span className="font-heading text-7xl font-normal tracking-[-0.04em] text-foreground sm:text-8xl">{text}</span>
    );
  }

  return (
    <div className={cn("text-foreground", className)}>
      <TechText
        text={text}
        align="left"
        fontWeight={500}
        fontSize={160}
        letterSpacing={-0.04}
        color="currentColor"
        accentColor={accent}
        reveal="letter"
        labels
        selection
        draggable={false}
        clickKick={false}
        sweep
        speed={1}
        intro="none"
        guides={false}
        lineStyle="dashed"
        dashLength={4}
        dashGap={3}
        strokeWidth={1.5}
      />
    </div>
  );
}
