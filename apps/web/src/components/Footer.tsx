"use client";

import { BrandMark } from "@/components/brand/BrandMark";
import { Separator } from "@/components/ui/separator";
import { useInstanceSummary } from "@/hooks/useInstanceSummary";

export function Footer() {
  const { data: settings } = useInstanceSummary();

  return (
    <footer className="relative z-10 mt-auto bg-background">
      <Separator />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center justify-between gap-4 text-sm text-muted-foreground sm:flex-row">
          <div className="flex flex-col items-center gap-1 sm:items-start">
            {settings?.instance_name && (
              <span className="font-heading font-normal tracking-[-0.01em] text-foreground">
                {settings.instance_name}
              </span>
            )}
            {settings?.instance_description && <span>{settings.instance_description}</span>}
            {settings?.instance_domain && (
              <span className="text-xs">{settings.instance_domain}</span>
            )}
          </div>
          <a
            href="https://github.com/BRAVO68WEB/x-log"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 transition-colors hover:text-primary"
          >
            <span>Powered by</span>
            <BrandMark variant="footer" />
          </a>
        </div>
      </div>
    </footer>
  );
}
