import type { TFunction } from "i18next";
import type { WeekDueItem, WeekSessionItem } from "./studentWeek";

/**
 * sessionMeta is the line under a session's class, on This week and on Home:
 * that it is cancelled, with the note its teacher left, else the date's note,
 * else its room and length.
 */
export function sessionMeta(item: WeekSessionItem, t: TFunction): string {
  if (item.cancelled) {
    const cancelled = t("student.week.cancelled");
    return item.note === null ? cancelled : `${cancelled} · ${item.note}`;
  }
  if (item.note !== null) return item.note;
  const minutes = t("student.week.minutes", { minutes: item.durationMinutes });
  return item.room === null ? minutes : `${item.room} · ${minutes}`;
}

/**
 * dueMeta is the line under a test's title, on This week and on Home: whether
 * it closes today, then that it is under way or how long it lasts.
 */
export function dueMeta(item: WeekDueItem, today: boolean, t: TFunction): string {
  const when = today ? t("student.week.closesToday") : t("student.week.due");
  if (item.state === "in_progress") return `${when} · ${t("student.week.inProgress")}`;
  if (item.durationMinutes === null) return when;
  return `${when} · ${t("student.week.testMinutes", { minutes: item.durationMinutes })}`;
}
