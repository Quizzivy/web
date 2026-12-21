import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const TILE = {
  accent: "bg-brand-soft text-brand-ink",
  success: "bg-success-soft text-success-ink",
  neutral: "bg-muted text-fg",
} as const;

/** LessonCard is the middle of a lesson done somewhere else, words or a test: where it stands, in one card. */
export function LessonCard({
  icon: Icon,
  tone,
  title,
  children,
  aside,
}: Readonly<{
  icon: LucideIcon;
  tone: keyof typeof TILE;
  title: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
}>) {
  return (
    <div className="bg-card shadow-card flex flex-wrap items-center gap-4 rounded-2xl border p-5">
      <span
        aria-hidden="true"
        className={cn(
          "grid size-12 flex-none place-items-center rounded-xl",
          TILE[tone],
        )}
      >
        <Icon className="size-5.5" />
      </span>
      <div className="min-w-0 flex-[1_1_220px]">
        <div className="text-lg leading-[1.35] font-semibold">{title}</div>
        <p className="text-muted-fg text-ui text-pretty">{children}</p>
      </div>
      {aside}
    </div>
  );
}
