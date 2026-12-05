import { BrandMark } from "@/components/brand/BrandMark";
import { BentoCard } from "@/components/ui/bento-grid";
import { cn } from "@/lib/utils";

export function AuthBrandPanel({ interactive = false }: { interactive?: boolean }) {
  return (
    <BentoCard
      size="2x2"
      index={0}
      className={cn("hidden md:flex", interactive && "border-border bg-card/80 backdrop-blur-md")}
    >
      <div className="flex min-h-[300px] flex-col justify-end gap-3 p-8">
        <h2>
          <BrandMark variant={interactive ? "hero" : "tile"} />
        </h2>
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
          A federated writing space built on ActivityPub.
        </p>
      </div>
    </BentoCard>
  );
}
