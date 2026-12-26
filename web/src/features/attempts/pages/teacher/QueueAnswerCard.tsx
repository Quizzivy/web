import type { MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { FileText } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { givenName } from "@/features/assignments/studentTime";
import { ReviewGroup } from "@/features/media/components/ReviewGroup";
import type { GradingQueueItem } from "../../api";
import { AiScoreBox, type ScoreBoxFor } from "../../components/AiScoreBox";
import { GradingAnswerCard } from "../../components/GradingAnswerCard";
import { handMarked, markOf, suggestedMark } from "../../essayMark";
import { gradingItemKey } from "./gradingRecovery";
import type { GradingQueueModel } from "./useGradingQueue";

/**
 * QueueAnswerCard is the grading card in the queue: whose answer it is, the
 * AI's score box, whose suggestion goes with the answer it was made for, and a
 * chosen score or band that saves at once.
 */
export function QueueAnswerCard({
  model,
  item,
  position,
  total,
  onReview,
}: Readonly<{
  model: GradingQueueModel;
  item: GradingQueueItem;
  position: number;
  total: number;
  onReview: (event: MouseEvent<HTMLAnchorElement>, to: string) => void;
}>) {
  const { t } = useTranslation();
  const { draft, busy } = model;
  const points = draft?.points ?? item.score;
  const finishReady = model.finishReady?.attemptId === item.attemptId;
  const review = `/teacher/attempts/${item.attemptId}`;
  const group = item.sharedContext?.groups.find((entry) =>
    entry.questionIds.includes(item.questionId),
  );
  return (
    <GradingAnswerCard
      className="flex-1 min-[768px]:min-h-0"
      head={
        <>
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={item.studentName} className="size-8.5" />
            <div className="min-w-0">
              <p className="text-[14px] leading-[21px] font-semibold">
                {item.studentName}
              </p>
              <p className="text-muted-foreground text-[12.5px]">
                {item.assignmentTitle}
              </p>
            </div>
          </div>
          <span className="text-muted-foreground text-[12.5px]">
            <span className="mr-2 inline-block rounded-full border px-2.25 py-0.25">
              {t(`questionEditor.type.${item.type}`, { defaultValue: item.type })}
            </span>
            {t("grading.questionPoints", { n: item.questionNumber, max: item.points })}
          </span>
        </>
      }
      shared={
        group &&
        item.sharedContext && (
          <ReviewGroup
            group={group}
            transcripts={item.sharedContext.transcripts}
            {...(item.sharedContext.audioPlays
              ? { plays: item.sharedContext.audioPlays }
              : {})}
            numbers={new Map([[item.questionId, item.questionNumber]])}
            onRetry={() => void model.queue.refetch()}
          />
        )
      }
      question={item}
      version={item.answerVersion}
      answer={{ answer: item.answer, manualScore: points }}
      suggestion={
        handMarked(item.type) && (
          <AiScoreBox
            key={item.answerVersion}
            attemptId={item.attemptId}
            questionId={item.questionId}
            max={item.points}
            kind={scoreBoxFor(item)}
            busy={busy}
            onUse={(suggestion) =>
              item.type === "essay"
                ? model.fillMark(
                    item,
                    suggestedMark(item.rubric ?? [], suggestion),
                    suggestion.comment,
                  )
                : model.fill(item, suggestion.score, suggestion.comment)
            }
          />
        )
      }
      points={points}
      mark={draft?.mark ?? markOf(item)}
      comment={draft?.comment ?? item.comment ?? ""}
      busy={busy}
      finishReady={finishReady}
      fieldError={fieldErrorOf(model, item)}
      position={t("grading.position", {
        i: position,
        n: total,
        name: givenName(item.studentName),
      })}
      first={position <= 1}
      opened={model.moved}
      tools={
        <Button asChild variant="ghost" size="icon">
          <Link
            to={review}
            aria-disabled={busy}
            aria-label={t("grading.openReview")}
            title={t("grading.openReview")}
            onClick={(event) => onReview(event, review)}
          >
            <FileText aria-hidden="true" />
          </Link>
        </Button>
      }
      onScore={(value) => void model.pickScore(item, value)}
      onBand={(mark) => void model.pickBand(item, mark)}
      onComment={(comment) => model.comment(item, comment)}
      onMove={model.move}
      onNext={(typed) =>
        void (finishReady && typed === undefined
          ? model.confirmFinish()
          : model.next(typed))
      }
    />
  );
}

/** fieldErrorOf is the refused save's message for the open answer's marks, if it is that answer's. */
function fieldErrorOf(model: GradingQueueModel, item: GradingQueueItem) {
  const error = model.fieldError;
  return error?.key === gradingItemKey(item) ? error.message : null;
}

function scoreBoxFor(item: GradingQueueItem): ScoreBoxFor {
  if (item.type !== "essay") return "short";
  return item.rubric?.length ? "rubric" : "essay";
}
