"use client";

import dynamic from "next/dynamic";
import { cn } from "@/lib/utils";
import { BRAND_TEXT, brandMarkIsInteractive, shouldMountBrandWebgl, type BrandMarkVariant } from "@/lib/brand-mark";
import { fieldPixelRatio } from "@/lib/motion";
import { useMotionPrefs } from "@/components/motion/useMotionPrefs";
import { useThemeCanvas } from "@/components/motion/useThemeCanvas";

const NeonLogo = dynamic(() => import("@/components/reactbits/NeonLogo"), {
  ssr: false,
});

const boxes: Record<BrandMarkVariant, string> = {
  nav: "h-8 w-24 sm:h-9 sm:w-28",
  footer: "h-6 w-16",
  tile: "h-20 w-56",
  hero: "h-24 w-64 sm:h-28 sm:w-72",
};

const fallbackType: Record<BrandMarkVariant, string> = {
  nav: "text-2xl sm:text-3xl",
  footer: "text-sm",
  tile: "text-5xl",
  hero: "text-5xl sm:text-6xl",
};

export function BrandMark({
  variant = "nav",
  className,
}: {
  variant?: BrandMarkVariant;
  className?: string;
}) {
  const prefs = useMotionPrefs();
  const theme = useThemeCanvas();
  const interactive = brandMarkIsInteractive(variant);
  const live = shouldMountBrandWebgl(prefs);

  return (
    <span
      role="img"
      aria-label={BRAND_TEXT}
      className={cn("relative inline-block shrink-0 align-middle", boxes[variant], className)}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-0 flex items-center justify-center font-heading font-normal leading-none tracking-[-0.04em] text-foreground",
          fallbackType[variant],
          live && "opacity-0"
        )}
      >
        {BRAND_TEXT}
      </span>
      {live ? (
        <NeonLogo
          text={BRAND_TEXT}
          interactive={interactive}
          intro={interactive}
          idle={interactive ? "drift" : "none"}
          igniteOnClick={interactive}
          speed={interactive ? 0.65 : 0}
          dpr={fieldPixelRatio({
            saveData: prefs.saveData,
            smallScreen: prefs.smallScreen,
            interactive,
          })}
          fontWeight={400}
          fontFamily={theme.sansFamily}
          colors={theme.colors}
          baseColor={theme.baseColor}
          scale={0.82}
          aria-hidden="true"
          className={cn("absolute inset-0", !interactive && "pointer-events-none")}
        />
      ) : null}
    </span>
  );
}
