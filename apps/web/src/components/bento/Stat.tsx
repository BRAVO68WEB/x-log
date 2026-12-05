import type { ReactNode } from "react";
import { BentoCard, BentoCardContent, BentoCardHeader } from "@/components/ui/bento-grid";

export function Stat({
  label,
  value,
  meta,
  index = 0,
}: {
  label: string;
  value: ReactNode;
  meta?: string;
  index?: number;
}) {
  return (
    <BentoCard size="1x1" index={index} accent>
      <BentoCardHeader>
        <p className="type-kicker">{label}</p>
      </BentoCardHeader>
      <BentoCardContent>
        <p className="text-2xl font-normal tabular-nums tracking-[-0.02em] text-foreground">{value}</p>
        {meta ? <p className="type-meta mt-1">{meta}</p> : null}
      </BentoCardContent>
    </BentoCard>
  );
}
