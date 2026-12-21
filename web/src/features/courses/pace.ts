import type { TFunction } from "i18next";
import type { Course, CourseClass, CoursePace } from "./api";

/** PACES are the two ways a class may work through a course; the first is its own answer. */
export const PACES = [
  "self_paced",
  "unit_per_week",
] as const satisfies readonly CoursePace[];

/** shortDay writes a day (`2026-11-16`) as day, month and year, the same in both languages. */
export function shortDay(day: string): string {
  return day.split("-").reverse().join("/");
}

/** dayAfterWeeks is the day `weeks` weeks after a day. */
export function dayAfterWeeks(day: string, weeks: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + weeks * 7);
  return date.toISOString().slice(0, 10);
}

/** unitsOut counts the units a student is shown: the ones with a published lesson. */
export function unitsOut(course: Pick<Course, "units">): number {
  return course.units.filter((unit) =>
    unit.lessons.some((lesson) => lesson.status === "published"),
  ).length;
}

/** paceLine is a class's settings in one line: the day it starts and its pace. */
export function paceLine(
  one: Pick<CourseClass, "startsOn" | "pace">,
  t: TFunction,
): string {
  return t(`courses.classTab.settings.${one.pace}`, { date: shortDay(one.startsOn) });
}
