import type { TFunction } from "i18next";
import {
  BookOpenText,
  CirclePlay,
  FileText,
  Headphones,
  Layers,
  type LucideIcon,
} from "lucide-react";
import type { LessonKind } from "./api";

/** KIND_ICON is the icon of each kind of lesson, on its row and on its page. */
export const KIND_ICON: Record<LessonKind, LucideIcon> = {
  reading: BookOpenText,
  video: CirclePlay,
  listening: Headphones,
  flashcards: Layers,
  test: FileText,
};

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
