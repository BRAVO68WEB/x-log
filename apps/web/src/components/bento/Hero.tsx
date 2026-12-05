import type { ReactNode } from "react";
import { BentoCard } from "@/components/ui/bento-grid";

export function Hero({
  children,
  size = "2x2",
  index = 0,
  className,
}: {
  children: ReactNode;
  size?: "2x2" | "full" | "2x1";
  index?: number;
  className?: string;
}) {
  return (
    <BentoCard size={size} index={index} className={className}>
      {children}
    </BentoCard>
  );
}
