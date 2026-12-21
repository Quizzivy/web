import type { CourseOutline, CourseUnit } from "../api";

function inserted<T>(list: readonly T[], index: number, items: readonly T[]): T[] {
  return [...list.slice(0, index), ...items, ...list.slice(index)];
}

/** LessonPlace is where a lesson lands: a unit, and its index among that unit's other lessons. */
export type LessonPlace = Readonly<{ unitId: string; index: number }>;

/** placeOfLesson finds a lesson, or null when the outline does not have it. */
export function placeOfLesson(
  units: readonly CourseUnit[],
  lessonId: string,
): LessonPlace | null {
  for (const unit of units) {
    const index = unit.lessons.findIndex((lesson) => lesson.id === lessonId);
    if (index >= 0) return { unitId: unit.id, index };
  }
  return null;
}

/** moveLesson puts a lesson at `to`; a place it already has, or one that is not there, gives the same outline back. */
export function moveLesson(
  units: CourseUnit[],
  lessonId: string,
  to: LessonPlace,
): CourseUnit[] {
  const from = placeOfLesson(units, lessonId);
  if (from === null || !units.some((unit) => unit.id === to.unitId)) return units;
  if (from.unitId === to.unitId && from.index === to.index) return units;
  const moving = units
    .flatMap((unit) => unit.lessons)
    .filter((lesson) => lesson.id === lessonId);
  return units.map((unit) => {
    const rest = unit.lessons.filter((lesson) => lesson.id !== lessonId);
    if (unit.id === to.unitId)
      return { ...unit, lessons: inserted(rest, to.index, moving) };
    return unit.id === from.unitId ? { ...unit, lessons: rest } : unit;
  });
}

/** moveUnit puts a unit, with its lessons, at `index`; the index it already has gives the same outline back. */
export function moveUnit(
  units: CourseUnit[],
  unitId: string,
  index: number,
): CourseUnit[] {
  const from = units.findIndex((unit) => unit.id === unitId);
  if (from < 0 || from === index) return units;
  const rest = units.filter((unit) => unit.id !== unitId);
  return inserted(rest, index, units.slice(from, from + 1));
}

/** outlineBody is the outline as saveCourseOutline takes it: every unit and every lesson once. */
export function outlineBody(units: readonly CourseUnit[]): CourseOutline {
  return {
    units: units.map((unit) => ({
      id: unit.id,
      lessonIds: unit.lessons.map((lesson) => lesson.id),
    })),
  };
}

/** landingPlace is where a lesson goes when it is held over another: before it, or after it. */
export function landingPlace(
  units: readonly CourseUnit[],
  lessonId: string,
  overId: string,
  after: boolean,
): LessonPlace | null {
  const over = placeOfLesson(units, overId);
  const from = placeOfLesson(units, lessonId);
  if (over === null || from === null) return null;
  const index = over.index + (after ? 1 : 0);
  const passed = from.unitId === over.unitId && from.index < index;
  return { unitId: over.unitId, index: passed ? index - 1 : index };
}

/** endOfUnit is the place after a unit's other lessons, where a lesson dropped on a closed or an empty unit goes. */
export function endOfUnit(unit: CourseUnit, lessonId: string): LessonPlace {
  const others = unit.lessons.filter((lesson) => lesson.id !== lessonId);
  return { unitId: unit.id, index: others.length };
}

/**
 * stepLesson is the next place up or down the page from `at`, through every
 * unit. A closed unit shows no lessons, so it has one place: its end. At the
 * top and the bottom of the course the lesson stays where it is.
 */
export function stepLesson(
  units: readonly CourseUnit[],
  lessonId: string,
  at: LessonPlace,
  by: 1 | -1,
  isOpen: (unitId: string) => boolean,
): LessonPlace {
  const places = units.flatMap((unit) => {
    const end = endOfUnit(unit, lessonId);
    if (!isOpen(unit.id)) return [end];
    return Array.from({ length: end.index + 1 }, (_, index) => ({
      unitId: unit.id,
      index,
    }));
  });
  const now = places.findIndex(
    (place) => place.unitId === at.unitId && place.index === at.index,
  );
  return places[now + by] ?? at;
}
