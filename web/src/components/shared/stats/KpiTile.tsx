import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { LiveDot } from "@/components/shared/LiveDot";
import { cn } from "@/lib/utils";

type KpiTone = "warning" | "danger" | "success" | "muted";

/**
 * KpiFigure is what a tile shows: its label, with an icon in a tone when it
 * has one, the value, the hint under it, and a `delta` set beside the value
 * (Reports' change against the previous period). `compact` sets the value a
 * size down, as Reports draws its four; `paired` makes the tile fit two to a
 * row on a phone, where its arrow stands for the action's words.
 */
type KpiFigure = {
  label: string;
  icon?: LucideIcon | undefined;
  tone?: KpiTone | undefined;
  value: string;
  hint: string;
  live?: boolean | undefined;
  delta?: ReactNode;
  compact?: boolean | undefined;
  paired?: boolean | undefined;
};

type KpiDestination = { to: string; action: string } | { to?: never; action?: never };

const ICONS: Record<KpiTone, string> = {
  warning: "text-warning",
  danger: "text-danger",
  success: "text-success",
  muted: "text-muted-fg",
};

const FRAME =
  "group/kpi bg-card text-fg shadow-card flex flex-col gap-1.5 rounded-xl border px-4.5 py-4";

const FOOT =
  "text-muted-fg text-meta flex items-center justify-between gap-2 leading-4";

/** KpiTileProps requires a destination and action label together for linked tiles. */
export type KpiTileProps = Readonly<KpiFigure & KpiDestination>;

/** KpiTile shows a linked figure or noninteractive card, pausing its live dot on tile hover or focus. */
export function KpiTile({
  label,
  icon: Icon,
  tone = "muted",
  value,
  hint,
  live = false,
  delta,
  compact = false,
  paired = false,
  to,
  action,
}: KpiTileProps) {
  const figureClass = cn(
    compact ? "text-kpi-sm" : "text-kpi",
    "leading-[1.15] font-semibold tracking-[-0.02em] tabular-nums",
  );
  const figure = (
    <>
      <div className="text-muted-fg flex items-center justify-between gap-2 text-sm leading-4 font-medium">
        <div className="flex min-w-0 items-center gap-1.75">
          {live && (
            <LiveDot className="group-focus-within/kpi:[animation-play-state:paused]! group-hover/kpi:[animation-play-state:paused]!" />
          )}
          <span className="line-clamp-2 min-w-0 break-words">{label}</span>
        </div>
        {Icon !== undefined && (
          <Icon aria-hidden="true" className={cn("size-4 shrink-0", ICONS[tone])} />
        )}
      </div>
      {delta === undefined ? (
        <div className={figureClass}>{value}</div>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className={figureClass}>{value}</span>
          {delta}
        </div>
      )}
    </>
  );

  const frame = cn(FRAME, paired && "max-md:gap-1 max-md:px-3 max-md:py-3");
  if (to === undefined) {
    return (
      <div className={frame}>
        {figure}
        <div className={FOOT}>
          <div>{hint}</div>
        </div>
      </div>
    );
  }
  return (
    <Link
      to={to}
      className={cn(frame, "hover:border-ring transition-colors ease-[ease]")}
    >
      {figure}
      <div className={FOOT}>
        <div>{hint}</div>
        <div className="text-fg flex items-center gap-0.75 font-medium whitespace-nowrap">
          <span className={cn(paired && "max-md:sr-only")}>{action}</span>
          <ArrowRight aria-hidden="true" className="size-[0.8125rem] shrink-0" />
        </div>
      </div>
    </Link>
  );
}
