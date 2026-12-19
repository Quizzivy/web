import type { TFunction } from "i18next";
import type { LessonKind } from "./api";

/** kindLine is the kind of a lesson and how long it is, in minutes, words or questions when that is known. */
export function kindLine(
  lesson: Readonly<{
    kind: LessonKind;
    minutes?: number | null;
    words?: number | null | undefined;
    questions?: number | null;
  }>,
  t: TFunction,
): string {
  const kind = t(`student.lesson.kind.${lesson.kind}`);
  if (lesson.words != null)
    return `${kind} · ${t("student.lesson.words", { count: lesson.words })}`;
  if (lesson.questions != null)
    return `${kind} · ${t("student.questions", { count: lesson.questions })}`;
  if (lesson.minutes != null)
    return `${kind} · ${t("student.home.minutes", { count: lesson.minutes })}`;
  return kind;
}
