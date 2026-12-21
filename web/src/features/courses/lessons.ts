import type { TFunction } from "i18next";
import type { Course, CourseLessonRow, CourseUnit } from "./api";

type Line = Pick<
  CourseLessonRow,
  "kind" | "minutes" | "wordCount" | "questionCount" | "missing"
>;

/** missingReason says what a lesson lacks to be published. */
export function missingReason(
  lesson: Pick<CourseLessonRow, "kind" | "missing">,
  t: TFunction,
): string {
  if (lesson.missing === "media")
    return t(
      lesson.kind === "video" ? "courses.missing.video" : "courses.missing.recording",
    );
  return t(`courses.missing.${lesson.missing ?? "body"}`);
}

function amount(lesson: Line, t: TFunction): string | null {
  if (lesson.missing !== null) return missingReason(lesson, t);
  if (lesson.wordCount !== null) return t("courses.words", { count: lesson.wordCount });
  if (lesson.questionCount !== null)
    return t("courses.questions", { count: lesson.questionCount });
  return lesson.minutes === null
    ? null
    : t("courses.minutes", { count: lesson.minutes });
}

/** lessonLine is a lesson's kind with how long it is, or with what it still lacks. */
export function lessonLine(lesson: Line, t: TFunction): string {
  return [t(`courses.kind.${lesson.kind}`), amount(lesson, t)]
    .filter((part) => part !== null)
    .join(" · ");
}

/** lessonsOf are a course's lessons in the order students meet them. */
export function lessonsOf(course: Readonly<{ units: readonly CourseUnit[] }>) {
  return course.units.flatMap((unit) => unit.lessons);
}

/** PublishPlan is what publishing a course would do to its lessons: the drafts ready to go with it, the ones that are not, and the ones already out. */
export type PublishPlan = Readonly<{
  ready: readonly CourseLessonRow[];
  unfinished: readonly CourseLessonRow[];
  published: number;
}>;

/** publishPlan sorts a course's lessons by what publishing it would do to them. */
export function publishPlan(course: Pick<Course, "units">): PublishPlan {
  const lessons = lessonsOf(course);
  const drafts = lessons.filter((lesson) => lesson.status === "draft");
  return {
    ready: drafts.filter((lesson) => lesson.missing === null),
    unfinished: drafts.filter((lesson) => lesson.missing !== null),
    published: lessons.length - drafts.length,
  };
}
