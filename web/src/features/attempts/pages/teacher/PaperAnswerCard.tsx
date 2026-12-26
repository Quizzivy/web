import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useUnsavedSection } from "@/features/settings/unsavedSection";
import { useLocale } from "@/lib/i18n/useLocale";
import { ANSWER_AS_CLOSED, type AdminQuestion, type ReviewAnswer } from "../../api";
import { GradedElsewhere } from "../../components/BandScale";
import { GradingAnswerCard } from "../../components/GradingAnswerCard";
import {
  markBand,
  markFields,
  markOf,
  markSignature,
  type EssayMark,
  type GradeMarks,
} from "../../essayMark";
import { markFirst } from "../../gradingKeys";
import { useFocusWithin, useSavedSync } from "../../savedSync";

/**
 * PaperAnswerCard is the grading card on the paper's own page. The score, the
 * band and the comment are written together when the teacher goes on, since
 * this page also opens papers already graded; a mark not written yet holds the
 * page's leave guard. A grade saved elsewhere meanwhile replaces the card's
 * while it is untouched, or is named above the footer once it is not. When a
 * late answer takes the place of the one shown, the marks go and a comment not
 * saved yet stays, for the teacher to keep or change, unless the late answer
 * was given one already. Going on from an answer nothing changed in writes
 * nothing.
 */
export function PaperAnswerCard({
  number,
  status,
  shared,
  notes,
  question,
  answer,
  busy,
  error,
  position,
  first,
  opened,
  onSave,
  onMove,
  onNext,
}: Readonly<{
  number: number;
  /** The answer's verdict, as the page shows it over every answer. */
  status: ReactNode;
  shared?: ReactNode;
  notes?: ReactNode;
  question: AdminQuestion;
  answer: ReviewAnswer | undefined;
  busy: boolean;
  error: string | null;
  position: string;
  first: boolean;
  opened: boolean;
  onSave: (marks: GradeMarks, comment: string | null) => void;
  onMove: (delta: -1 | 1) => void;
  onNext: () => void;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const essay = question.type === "essay";
  const rubric = question.rubric ?? [];
  const savedPoints = answer?.manualScore ?? null;
  const savedMark = markOf(answer ?? {});
  const savedComment = answer?.graderComment ?? "";
  const version = answer?.answerVersion ?? ANSWER_AS_CLOSED;
  const [seen, setSeen] = useState({ version, comment: savedComment });
  const [points, setPoints] = useState(savedPoints);
  const [typing, setTyping] = useState(false);
  const [mark, setMark] = useState<EssayMark>(savedMark);
  const [comment, setComment] = useState(savedComment);
  const [missing, setMissing] = useState<string | null>(null);
  const signed = (score: number | null, given: EssayMark, remark: string) =>
    `${essay ? markSignature(rubric, given) : String(score)}|${remark.trim()}`;
  const saved = signed(savedPoints, savedMark, savedComment);
  const local = signed(points, mark, comment) + (typing ? "|typing" : "");
  const reset = () => {
    setPoints(savedPoints);
    setTyping(false);
    setMark(savedMark);
    const typed = comment.trim() !== seen.comment.trim();
    if (seen.version === version || !typed || savedComment.trim() !== "")
      setComment(savedComment);
    setMissing(null);
  };
  const [holding, hold] = useFocusWithin();
  const { dirty, elsewhere } = useSavedSync(saved, local, reset, holding, version);
  if (seen.version !== version || seen.comment !== savedComment)
    setSeen({ version, comment: savedComment });
  useUnsavedSection(`grade:${question.id}`, dirty);

  const goOn = (typed?: number) => {
    if (busy) return;
    const score = typed ?? points;
    if (essay ? markBand(rubric, mark) === null : score === null) {
      setMissing(markFirst(question, t));
      return;
    }
    if (typed !== undefined) setPoints(typed);
    if (signed(score, mark, comment) === saved) onNext();
    else
      onSave(
        essay ? markFields(rubric, mark) : { points: score! },
        comment.trim() === "" ? null : comment.trim(),
      );
  };
  return (
    <div {...hold}>
      <GradingAnswerCard
        head={
          <>
            <span className="text-[14px] font-semibold">
              {t("grading.questionPoints", {
                n: number,
                max: new Intl.NumberFormat(locale, {
                  maximumFractionDigits: 2,
                }).format(question.points),
              })}
            </span>
            <span className="text-muted-foreground flex items-center gap-2 text-[12.5px]">
              <span className="inline-block rounded-full border px-2.25 py-0.25">
                {t(`questionEditor.type.${question.type}`, {
                  defaultValue: question.type,
                })}
              </span>
              {status}
            </span>
          </>
        }
        shared={shared}
        question={question}
        version={version}
        answer={answer}
        notes={notes}
        points={points}
        mark={mark}
        comment={comment}
        busy={busy}
        fieldError={error ?? missing}
        notice={elsewhere && <GradedElsewhere onShow={reset} />}
        position={position}
        first={first}
        opened={opened}
        onScore={(value) => {
          setMissing(null);
          setPoints(value);
        }}
        onTyping={setTyping}
        onBand={(next) => {
          setMissing(null);
          setMark(next);
        }}
        onComment={setComment}
        onMove={onMove}
        onNext={goOn}
      />
    </div>
  );
}
