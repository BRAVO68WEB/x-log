import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

const widths = {
  feed: "max-w-7xl",
  profile: "max-w-6xl",
  read: "max-w-6xl",
  write: "max-w-7xl",
  list: "max-w-3xl",
  form: "max-w-4xl",
  admin: "max-w-7xl",
} as const;

export function PageShell({
  variant = "feed",
  className,
  children,
}: {
  variant?: keyof typeof widths;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("relative mx-auto w-full px-4", widths[variant], className)}>{children}</div>
  );
}
