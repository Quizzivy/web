import type { ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

/** SummaryFigure is one figure of a class, with a line under it; `warn` colours the figure. */
export type SummaryFigure = Readonly<{
  label: string;
  value: string;
  note?: string | undefined;
  warn?: boolean | undefined;
}>;

/** ClassSummary is a class's figures in one card, over a line with the class's settings and the button that edits them. */
export function ClassSummary({
  figures,
  settings,
  action,
}: Readonly<{
  figures: readonly SummaryFigure[];
  settings: string;
  action?: ReactNode;
}>) {
  return (
    <div className="bg-card shadow-card rounded-xl border">
      <dl className="flex flex-wrap">
        {figures.map((figure) => (
          <div key={figure.label} className="min-w-0 flex-[1_1_150px] px-4 py-3">
            <dt className="text-muted-fg text-meta">{figure.label}</dt>
            <dd
              className={cn(
                "text-title mt-0.5 font-semibold tabular-nums",
                figure.warn === true && "text-warning-ink",
              )}
            >
              {figure.value}
            </dd>
            {figure.note === undefined ? null : (
              <dd className="text-muted-fg text-meta">{figure.note}</dd>
            )}
          </div>
        ))}
      </dl>
      <div className="text-ui flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t px-4 py-2.5">
        <SlidersHorizontal
          aria-hidden="true"
          className="text-muted-fg size-3.75 flex-none"
        />
        <span className="min-w-0 flex-[1_1_220px]">{settings}</span>
        {action}
      </div>
    </div>
  );
}
