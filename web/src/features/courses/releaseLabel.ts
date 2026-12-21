import type { TFunction } from "i18next";
import { CalendarClock, CircleCheck, Lock, type LucideIcon } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { formatDayLabel } from "@/lib/i18n/schedule";
import type { CourseUnit } from "./api";

/** ReleaseLabel is when a unit opens, in words, and the icon beside them. */
export type ReleaseLabel = Readonly<{ icon: LucideIcon; text: string }>;

/**
 * releaseLabel says when the unit at `index` opens: with the course, after
 * the unit before it, or on its date in the reader's language. The first unit
 * has none before it, so "after the previous one" opens it with the course.
 */
export function releaseLabel(
  unit: Pick<CourseUnit, "releaseRule" | "releaseOn">,
  index: number,
  t: TFunction,
  locale: Locale,
): ReleaseLabel {
  if (unit.releaseRule === "on_date" && unit.releaseOn !== null)
    return {
      icon: CalendarClock,
      text: t("courses.unit.onDate", { date: formatDayLabel(unit.releaseOn, locale) }),
    };
  if (unit.releaseRule === "after_previous" && index > 0)
    return { icon: Lock, text: t("courses.unit.after", { n: index }) };
  return { icon: CircleCheck, text: t("courses.unit.rule.open") };
}
