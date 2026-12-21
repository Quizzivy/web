import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Flashcard, FlashcardGrade } from "../api";
import { GRADES } from "../sessionKeys";

const TONES: Record<FlashcardGrade, string> = {
  again:
    "border-transparent bg-danger-soft text-danger-ink hover:bg-danger-soft/80 hover:text-danger-ink dark:border-transparent dark:bg-danger-soft dark:hover:bg-danger-soft/80",
  hard: "",
  good: "",
  easy: "border-transparent bg-success-soft text-success-ink hover:bg-success-soft/80 hover:text-success-ink dark:border-transparent dark:bg-success-soft dark:hover:bg-success-soft/80",
};

/**
 * GradeButtons asks how well the word was known and takes one of the four
 * grades, each with when the word comes back. `question` is the sentence above
 * them, which takes focus as the card turns so that Tab reaches "Quên" first.
 */
export function GradeButtons({
  intervals,
  question,
  onGrade,
}: Readonly<{
  intervals: Flashcard["intervals"];
  question: Ref<HTMLParagraphElement>;
  onGrade: (grade: FlashcardGrade) => void;
}>) {
  const { t } = useTranslation();
  return (
    <>
      <p
        ref={question}
        tabIndex={-1}
        className="text-ui text-center font-medium outline-none!"
      >
        {t("student.flashcards.howWell")}
      </p>
      <div className="flex gap-2">
        {GRADES.map((grade) => {
          const label = t(`student.flashcards.grade.${grade}`);
          const when =
            grade === "again"
              ? t("student.flashcards.minute")
              : t("student.flashcards.days", { count: intervals[grade] });
          return (
            <Button
              key={grade}
              variant="outline"
              aria-label={`${label}, ${when}`}
              onClick={() => onGrade(grade)}
              className={cn(
                "h-15 min-w-0 flex-[1_1_0] flex-col gap-px rounded-xl px-1 leading-[1.3] shadow-none",
                TONES[grade],
              )}
            >
              <span className="text-md font-semibold">{label}</span>
              <span className="text-xs opacity-85">{when}</span>
            </Button>
          );
        })}
      </div>
    </>
  );
}
