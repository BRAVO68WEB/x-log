"use client";

import GradientText from "@/components/motion/GradientText";
import { useMotionPrefs } from "@/components/motion/useMotionPrefs";
import { useThemePaint } from "@/components/motion/useThemePaint";
import { cn } from "@/lib/utils";

/** Dark stops (near-black, deep purple) vanish on a dark page. Keep them only when nothing brighter is left. */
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

export function Wordmark({
  as = "h1",
  children,
  className,
}: {
  as?: "h1" | "h2";
  children: string;
  className?: string;
}) {
  const prefs = useMotionPrefs();
  const { theme, light, settled } = useThemePaint();
  const Tag = as;
  const plain = !prefs.ready || !settled || prefs.reduced || light;

  return (
    <Tag className={cn("font-heading font-normal tracking-[-0.04em] text-foreground", className)}>
      {plain ? (
        children
      ) : (
        <GradientText
          variant="linear"
          followPointer={false}
          glow={0}
          animationSpeed={14}
          colors={readableStops(theme.swatches)}
        >
          {children}
        </GradientText>
      )}
    </Tag>
  );
}
