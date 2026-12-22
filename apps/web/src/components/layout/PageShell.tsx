import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/** Public reading column. Between max-w-5xl (64rem) and max-w-6xl (72rem). */
export const publicColumnWidth = "max-w-[65rem]";

const widths = {
  feed: "max-w-7xl",
  profile: publicColumnWidth,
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
