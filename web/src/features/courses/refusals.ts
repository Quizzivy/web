import type { TFunction } from "i18next";
import { namesIn, refusalOf } from "@/features/learning/refusals";
import { ApiError } from "@/lib/api/errors";

/**
 * deleteRefusal says why a course was not deleted. One that is assigned names
 * the reader's classes that have it, and counts other teachers'.
 */
export function deleteRefusal(cause: unknown, t: TFunction, locale: string): string {
  if (!(cause instanceof ApiError) || cause.code !== "COURSE_ASSIGNED")
    return refusalOf(cause, t);
  const names = namesIn(cause.details?.["classes"]);
  const count = Number(cause.details?.["others"]) || 0;
  if (names.length === 0)
    return count > 0
      ? t("courses.course.assignedOthers", { count })
      : t("courses.course.assignedSomewhere");
  const join = new Intl.ListFormat(locale, { type: "conjunction" });
  const own = t("courses.course.assigned", { classes: join.format(names) });
  return count > 0 ? `${own} ${t("courses.course.assignedAlso", { count })}` : own;
}
