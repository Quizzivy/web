import { useTranslation } from "react-i18next";
import { Check, Layers } from "lucide-react";
import { LessonCard } from "./LessonCard";

/** LessonWords is a flashcards lesson: how many words there are to practise, or that each has been. */
export function LessonWords({
  words,
  done,
}: Readonly<{ words: number; done: boolean }>) {
  const { t } = useTranslation();
  return (
    <LessonCard
      icon={done ? Check : Layers}
      tone={done ? "success" : "accent"}
      title={t(done ? "student.lesson.wordsDone" : "student.lesson.wordsTodo", {
        count: words,
      })}
    >
      {t(done ? "student.lesson.wordsDoneHint" : "student.lesson.wordsTodoHint")}
    </LessonCard>
  );
}
