import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { pageShellClass, type PageShellVariant } from "@/lib/page-shell";

export function PageShell({
  variant,
  className,
  children,
  as: Tag = "main",
}: {
  variant: PageShellVariant;
  className?: string;
  children: ReactNode;
  as?: "main" | "div";
}) {
  return <Tag className={cn(pageShellClass(variant), className)}>{children}</Tag>;
}
