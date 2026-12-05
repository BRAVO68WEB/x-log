"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

export function GeometryLines({ motion = false }: { motion?: boolean }) {
  const id = useId();
  const patternId1 = `geo-diag-1-${id}`;
  const patternId2 = `geo-diag-2-${id}`;
  const maskId = `geo-mask-${id}`;

  return (
    <svg
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 -z-10 h-full w-full",
        motion && "geo-lines-motion"
      )}
    >
      <defs>
        <pattern id={patternId1} width="160" height="160" patternUnits="userSpaceOnUse">
          <line
            x1="0"
            y1="0"
            x2="160"
            y2="160"
            className="stroke-primary/[0.22]"
            strokeWidth="0.5"
          />
        </pattern>
        <pattern id={patternId2} width="160" height="160" patternUnits="userSpaceOnUse">
          <line
            x1="160"
            y1="0"
            x2="0"
            y2="160"
            className="stroke-accent/[0.18]"
            strokeWidth="0.5"
          />
        </pattern>
        <radialGradient id={maskId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="white" stopOpacity="1" />
          <stop offset="70%" stopColor="white" stopOpacity="0.5" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id={`${maskId}-mask`}>
          <rect width="100%" height="100%" fill={`url(#${maskId})`} />
        </mask>
      </defs>

      <g mask={`url(#${maskId}-mask)`}>
        <rect width="100%" height="100%" fill={`url(#${patternId1})`} />
        <rect width="100%" height="100%" fill={`url(#${patternId2})`} />
        <polyline
          points="0,80 40,80 80,40 80,0"
          fill="none"
          className="geo-dash stroke-primary/[0.28]"
          strokeWidth="0.5"
        />
        <circle cx="40" cy="80" r="2" className="fill-primary/[0.22]" />
        <circle cx="80" cy="40" r="2" className="fill-primary/[0.22]" />
        <polyline
          points="100%,80 calc(100%-40),80 calc(100%-80),40 calc(100%-80),0"
          fill="none"
          className="geo-dash stroke-accent/[0.24]"
          strokeWidth="0.5"
        />
        <polyline
          points="0,calc(100%-80) 40,calc(100%-80) 80,calc(100%-40) 80,100%"
          fill="none"
          className="geo-dash stroke-accent/[0.24]"
          strokeWidth="0.5"
        />
        <polyline
          points="100%,calc(100%-80) calc(100%-40),calc(100%-80) calc(100%-80),calc(100%-40) calc(100%-80),100%"
          fill="none"
          className="geo-dash stroke-primary/[0.28]"
          strokeWidth="0.5"
        />
        <circle cx="160" cy="160" r="2" className="fill-primary/[0.2]" />
        <circle cx="320" cy="320" r="2" className="fill-accent/[0.2]" />
        <circle cx="480" cy="160" r="2" className="fill-accent/[0.2]" />
        <circle cx="160" cy="480" r="2" className="fill-primary/[0.2]" />
        <circle cx="640" cy="320" r="2" className="fill-primary/[0.2]" />
        <circle cx="320" cy="640" r="2" className="fill-accent/[0.2]" />
      </g>
    </svg>
  );
}
