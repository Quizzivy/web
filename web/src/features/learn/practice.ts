import type { TFunction } from "i18next";
import { daysBetween } from "@/features/calendar/week";
import type { Locale } from "@/lib/i18n";
import {
  formatDayMonth,
  wallClock,
  weekdayInSentence,
  weekdayOf,
} from "@/lib/i18n/schedule";
import type { FlashcardsHome } from "./api";

/** todayIn is the day of `now` in `zone`, as the contract writes a day. */
export function todayIn(zone: string, now: Date = new Date()): string {
  return wallClock(now, zone).date;
}

/**
 * dueSplit is what today's words are made of: those to look at again and the
 * new ones, leaving out the part there is none of, and about how long they take.
 */
export function dueSplit(home: FlashcardsHome, t: TFunction): string {
  const { review, new: fresh } = home.dueToday;
  return [
    review > 0 ? t("student.learn.review", { words: review }) : null,
    fresh > 0 ? t("student.learn.fresh", { words: fresh }) : null,
    t("student.learn.about", { minutes: home.minutes }),
  ]
    .filter((part) => part !== null)
    .join(" · ");
}

/**
 * nextReview says when words are due next and how many: tomorrow, a weekday
 * within the week, or a date. Null while some are due today, and when none
 * will be.
 */
export function nextReview(
  next: FlashcardsHome["nextDue"],
  today: string,
  locale: Locale,
  t: TFunction,
): string | null {
  if (next === null) return null;
  const days = daysBetween(today, next.on);
  let when = formatDayMonth(next.on, locale);
  if (days <= 1) when = t("student.learn.tomorrow");
  else if (days < 7) when = weekdayInSentence(weekdayOf(next.on), locale);
  return t("student.learn.next", { when, count: next.count });
}
