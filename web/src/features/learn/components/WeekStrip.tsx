import { useTranslation } from "react-i18next";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { weekdayAbbr, weekdayOf } from "@/lib/i18n/schedule";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import type { FlashcardsHome } from "../api";
import { todayIn } from "../practice";

/**
 * WeekStrip is the student's week, Monday to Sunday: a lime bar for a day with
 * a word practised, an outlined one for today until then. It is one image,
 * whose name counts the days.
 */
export function WeekStrip({
  week,
}: Readonly<{ week: FlashcardsHome["streak"]["week"] }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const today = todayIn(useDisplayTimeZone());
  return (
    <div
      role="img"
      aria-label={t("student.learn.week", {
        count: week.filter((day) => day.practised).length,
      })}
      className="flex gap-1.5"
    >
      {week.map(({ date, practised }) => (
        <span
          key={date}
          data-practised={practised || undefined}
          data-today={date === today || undefined}
          className={cn(
            "text-caption flex flex-1 flex-col items-center gap-1.25",
            date === today ? "text-fg font-semibold" : "text-muted-fg",
          )}
        >
          <span
            className={cn(
              "h-2 w-full max-w-8.5 rounded-full",
              practised ? "bg-brand" : "bg-muted",
              date === today && !practised && "border-ring border-[1.5px]",
            )}
          />
          {weekdayAbbr(weekdayOf(date), locale)}
        </span>
      ))}
    </div>
  );
}
