import type { TFunction } from "i18next";
import { dayMonth, formatTime, getDisplayTimeZone } from "@/lib/i18n/datetime";
import {
  wallClock,
  weekdayAbbr,
  weekdayInSentence,
  weekdayOf,
} from "@/lib/i18n/schedule";
import type { Locale } from "@/lib/i18n";
import type { components } from "@/lib/api/schema";
import type { NotificationParams } from "./api";
import { hasCount, hasMoment, hasText, literalSentence } from "./sentence";

type SessionChange = components["schemas"]["SessionChange"];

function weekday(moment: string) {
  return weekdayOf(wallClock(new Date(moment), getDisplayTimeZone()).date);
}

/** meetsAt is one session's time in a sentence: "thứ Ba 23/12, 19:00"; "Tue 23 Dec, 19:00". */
function meetsAt(moment: string, locale: Locale) {
  const day =
    locale === "vi"
      ? weekdayInSentence(weekday(moment), locale)
      : weekdayAbbr(weekday(moment), locale);
  return `${day} ${dayMonth(moment, locale)}, ${formatTime(moment, locale)}`;
}

/** meetsWeekly is a weekly session's time in a sentence: "thứ Ba, 19:00"; "Tuesday, 19:00". */
function meetsWeekly(moment: string, locale: Locale) {
  return `${weekdayInSentence(weekday(moment), locale)}, ${formatTime(moment, locale)}`;
}

/** alterations are an edit's changes other than the time, each as the end of "the session on …". */
function alterations(change: SessionChange, t: TFunction): string[] {
  const parts: string[] = [];
  if (change.fields.includes("length"))
    parts.push(t("notifications.session.length", { minutes: change.durationMinutes }));
  if (change.fields.includes("room"))
    parts.push(
      hasText(change.room)
        ? literalSentence("notifications.session.newRoom", { room: change.room }, t)
        : t("notifications.session.noRoom"),
    );
  return parts;
}

function edited(change: SessionChange, weekly: boolean, t: TFunction, locale: Locale) {
  const meets = weekly ? meetsWeekly : meetsAt;
  const at = meets(change.startsAt, locale);
  const from = dayMonth(change.startsAt, locale);
  const parts = alterations(change, t);
  const moved =
    change.fields.includes("time") && hasMoment(change.previousStartsAt)
      ? meets(change.previousStartsAt, locale)
      : null;
  if (moved === null && parts.length === 0)
    parts.push(t("notifications.session.asPlanned"));
  const join = t("notifications.session.join");
  if (moved === null) {
    const key = weekly ? "weeklyKept" : "kept";
    return literalSentence(
      `notifications.session.${key}`,
      { at, from, what: parts.join(join) },
      t,
    );
  }
  const key = weekly ? "weeklyMoved" : "moved";
  const text = literalSentence(
    `notifications.session.${key}`,
    { was: moved, at, from },
    t,
  );
  return [text, ...parts].join(join);
}

function placed(text: string, change: SessionChange, t: TFunction) {
  return hasText(change.room)
    ? text + literalSentence("notifications.session.room", { room: change.room }, t)
    : text;
}

/** changeText is one change to a class's sessions, as the end of "… changed the sessions of X:". */
function changeText(
  change: SessionChange,
  t: TFunction,
  locale: Locale,
): string | null {
  if (!hasMoment(change.startsAt) || !Array.isArray(change.fields)) return null;
  const at = meetsAt(change.startsAt, locale);
  const weekly = meetsWeekly(change.startsAt, locale);
  const from = dayMonth(change.startsAt, locale);
  const say = (key: string, params: Record<string, string>) =>
    literalSentence(`notifications.session.${key}`, params, t);
  switch (change.change) {
    case "added":
      return placed(say("added", { at }), change, t);
    case "cancelled":
      return say("cancelled", { at });
    case "restored":
      return placed(say("restored", { at }), change, t);
    case "changed":
      return edited(change, false, t, locale);
    case "weekly_added":
      return placed(say("weeklyAdded", { at: weekly, from }), change, t);
    case "weekly_changed":
      return edited(change, true, t, locale);
    case "weekly_ended":
      return change.lastDate === null
        ? say("weeklyRemoved", { at: weekly })
        : say("weeklyEnded", {
            at: weekly,
            last: dayMonth(`${change.lastDate}T12:00:00Z`, locale, "UTC"),
          });
    default:
      return null;
  }
}

/**
 * sessionSentence words what changed in a class's sessions (T-V11.4): who
 * changed them, the first change by when it meets, how many more there are,
 * and the teacher's note with that first one. Times are the reader's.
 */
export function sessionSentence(p: NotificationParams, t: TFunction, locale: Locale) {
  const first = p.changes?.[0];
  if (
    !hasText(p.className) ||
    !hasText(p.teacherName) ||
    !hasCount(p.count) ||
    first === undefined
  )
    return null;
  const change = changeText(first, t, locale);
  if (change === null) return null;
  const others = p.count - 1;
  const text = literalSentence(
    others > 0 ? "notifications.session.many" : "notifications.session.one",
    {
      teacherName: p.teacherName,
      className: p.className,
      change,
      ...(others > 0 ? { count: others } : {}),
    },
    t,
  );
  return hasText(first.note)
    ? literalSentence("notifications.session.note", { text, note: first.note }, t)
    : text;
}
