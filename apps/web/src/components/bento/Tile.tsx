import type { ReactNode } from "react";
import Link from "next/link";
import { BentoCard, BentoCardContent, BentoCardHeader } from "@/components/ui/bento-grid";

type TileSize = "1x1" | "2x1" | "1x2" | "2x2" | "3x1" | "full";

export function Tile({
  kicker,
  title,
  meta,
  media,
  size = "1x1",
  index = 0,
  href,
  accent = false,
  children,
}: {
  kicker?: string;
  title?: string;
  meta?: string;
  media?: ReactNode;
  size?: TileSize;
  index?: number;
  href?: string;
  accent?: boolean;
  children?: ReactNode;
}) {
  const body = (
    <>
      {media}
      {(kicker || title) && (
        <BentoCardHeader>
          {kicker ? <p className="type-kicker">{kicker}</p> : null}
          {title ? <h2 className="type-h2">{title}</h2> : null}
        </BentoCardHeader>
      )}
      {(meta || children) && (
        <BentoCardContent>
          {meta ? <p className="type-meta">{meta}</p> : null}
          {children}
        </BentoCardContent>
      )}
    </>
  );

  return (
    <BentoCard size={size} index={index} accent={accent} className="focus-within:ring-2 focus-within:ring-ring">
      {href ? (
        <Link href={href} className="block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {body}
        </Link>
      ) : (
        body
      )}
    </BentoCard>
  );
}
