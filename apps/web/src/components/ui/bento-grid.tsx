"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { staggerDelay } from "@/lib/motion";
import { usePrefersReducedMotion } from "@/components/motion/usePrefersReducedMotion";

type BentoDensity = "editorial" | "compact";

interface BentoLayout {
  progressive: boolean;
  density: BentoDensity;
}

const BentoLayoutContext = React.createContext<BentoLayout>({
  progressive: false,
  density: "editorial",
});

interface BentoGridProps extends React.HTMLAttributes<HTMLDivElement> {
  columns?: 2 | 3;
  /**
   * Feed and profile: two columns from md, three from lg.
   * Login keeps three columns from md so the brand and form stay side by side.
   */
  progressive?: boolean;
  density?: BentoDensity;
}

function BentoGrid({
  columns = 3,
  progressive = false,
  density = "editorial",
  className,
  children,
  ...props
}: BentoGridProps) {
  const columnClass =
    columns === 2
      ? "md:grid-cols-2"
      : progressive
        ? "md:grid-cols-2 lg:grid-cols-3"
        : "md:grid-cols-3";

  return (
    <BentoLayoutContext.Provider value={{ progressive, density }}>
      <div
        className={cn(
          "grid grid-cols-1 auto-rows-auto [grid-auto-flow:dense]",
          density === "compact" ? "auto-rows-[minmax(7.5rem,auto)] gap-3" : "gap-4",
          columnClass,
          className
        )}
        {...props}
      >
        {children}
      </div>
    </BentoLayoutContext.Provider>
  );
}

type BentoSize = "1x1" | "2x1" | "1x2" | "2x2" | "3x1" | "full";

function sizeClass(size: BentoSize, progressive: boolean): string {
  switch (size) {
    case "1x1":
      return "";
    case "2x1":
      return "md:col-span-2";
    case "1x2":
      return "md:row-span-2";
    case "2x2":
      return "md:col-span-2 md:row-span-2";
    case "3x1":
      return progressive ? "md:col-span-2 lg:col-span-3" : "md:col-span-3";
    case "full":
      return "md:col-span-full";
  }
}

interface BentoCardProps extends React.HTMLAttributes<HTMLDivElement> {
  size?: BentoSize;
  accent?: boolean;
  index?: number;
  children?: React.ReactNode;
}

function BentoCard({
  size = "1x1",
  accent = false,
  index = 0,
  className,
  style,
  children,
  ...props
}: BentoCardProps) {
  const layout = React.useContext(BentoLayoutContext);
  // Confirmed reduce drops the entrance. Until then the stylesheet's
  // prefers-reduced-motion rule keeps the same markup on server and client.
  const reduced = usePrefersReducedMotion();

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg border border-border bg-card text-card-foreground",
        sizeClass(size, layout.progressive),
        !reduced && "bento-enter",
        className
      )}
      style={reduced ? style : { ...style, animationDelay: `${staggerDelay(index)}s` }}
      {...props}
    >
      {accent && (
        <svg className="pointer-events-none absolute right-0 top-0 h-12 w-12" aria-hidden="true">
          <polyline
            points="48,0 48,12 36,12"
            fill="none"
            className="stroke-border"
            strokeWidth="1"
          />
          <circle cx="48" cy="0" r="2" className="fill-border" />
          <circle cx="36" cy="12" r="1.5" className="fill-border" />
        </svg>
      )}
      {children}
    </div>
  );
}

function BentoCardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const { density } = React.useContext(BentoLayoutContext);
  return (
    <div
      className={cn(
        "flex flex-col space-y-1.5",
        density === "compact" ? "p-4 pb-1" : "p-6 pb-2",
        className
      )}
      {...props}
    />
  );
}

function BentoCardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const { density } = React.useContext(BentoLayoutContext);
  return (
    <div className={cn(density === "compact" ? "p-4 pt-0" : "p-6 pt-0", className)} {...props} />
  );
}

export { BentoGrid, BentoCard, BentoCardHeader, BentoCardContent };
