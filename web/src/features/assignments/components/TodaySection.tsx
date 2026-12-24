import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ArrowRight, ChevronRight } from "lucide-react";
import { itemKey, type WeekItem } from "@/features/calendar/studentWeek";
import { dueMeta, sessionMeta } from "@/features/calendar/weekWords";
import { formatTime } from "@/lib/i18n/datetime";
import { cn } from "@/lib/utils";
import { HOME_ITEM, HOME_LIST, HOME_ROW } from "./homeStyles";

/**
 * TodaySection is what today holds for the student (T-R11.21): their classes
 * and the tests that close today, in time order, in This week's words. A
 * class opens Classes and a test its intro, as they do there; a cancelled
 * class stays, struck through, and opens nothing. The page draws no section
 * for a day with none.
 */
export function TodaySection({ items }: Readonly<{ items: readonly WeekItem[] }>) {
  const { t } = useTranslation();
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <h2 id={heading} className="text-title leading-normal font-semibold">
          {t("student.home.today")}
        </h2>
        <Link
          to="/week"
          className="flex items-center gap-1.25 text-sm font-medium hover:underline"
        >
          {t("student.week.title")}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
      <ul className={HOME_LIST}>
        {items.map((item) => (
          <li key={itemKey(item)} data-kind={item.kind} className={HOME_ITEM}>
            <TodayItem item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function TodayItem({ item }: Readonly<{ item: WeekItem }>) {
  const { t } = useTranslation();
  const due = item.kind === "due";
  const cancelled = !due && item.cancelled;
  const at = due ? item.closesAt : item.startsAt;
  const body = (
    <>
      <time
        dateTime={at}
        className={cn(
          "rounded-ctl text-body grid h-11.5 w-14.5 flex-none place-items-center font-semibold tabular-nums",
          due ? "bg-warning-soft text-warning-ink" : "bg-muted text-fg",
          cancelled && "text-muted-fg line-through",
        )}
      >
        {formatTime(at)}
      </time>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "text-body block leading-[1.35] font-medium break-words",
            cancelled && "text-muted-fg line-through",
          )}
        >
          {due ? item.title : item.className}
        </span>{" "}
        <span className="text-muted-fg block text-sm break-words">
          {due
            ? dueMeta(item, true, t)
            : `${t("student.home.class")} · ${sessionMeta(item, t)}`}
        </span>
      </span>
    </>
  );
  if (cancelled)
    return (
      <div data-cancelled="" className={HOME_ROW}>
        {body}
      </div>
    );
  return (
    <Link
      to={due ? `/assignments/${item.assignmentId}` : "/classes"}
      className={cn(HOME_ROW, "hover:bg-muted")}
    >
      {body}
      <ChevronRight aria-hidden="true" className="text-muted-fg size-4 flex-none" />
    </Link>
  );
}
