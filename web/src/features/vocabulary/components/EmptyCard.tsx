import type { ReactNode } from "react";

/** EmptyCard is the dashed card that fills the frame when there is nothing to show: one sentence, then at most one button. */
export function EmptyCard({
  children,
  action,
  alert = false,
}: Readonly<{ children: string; action?: ReactNode; alert?: boolean }>) {
  return (
    <div
      role={alert ? "alert" : undefined}
      className="bg-card flex flex-col items-center gap-3 rounded-xl border border-dashed px-4.5 py-11 text-center"
    >
      <p className="text-muted-fg max-w-[44ch] text-sm text-pretty">{children}</p>
      {action}
    </div>
  );
}
