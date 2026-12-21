import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowLeft } from "lucide-react";
import { useMediaQuery } from "@/hooks/useMediaQuery";

/** WayBack is the link above the title from 768px, where the phone has the arrow in its bar. */
export function WayBack({
  to,
  children,
}: Readonly<{ to: string; children: ReactNode }>) {
  const wide = useMediaQuery("(min-width: 768px)");
  if (!wide) return null;
  return (
    <Link
      to={to}
      className="text-muted-fg hover:text-fg text-ui inline-flex max-w-full items-center gap-1.5 self-start leading-4.5"
    >
      <ArrowLeft aria-hidden="true" className="size-[15px] flex-none" />
      <span className="truncate">{children}</span>
    </Link>
  );
}
