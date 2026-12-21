import { useTranslation } from "react-i18next";
import { skipToken, useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { FileText } from "lucide-react";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getMyAssignment } from "@/features/assignments/api";
import { ringTone } from "@/features/results/resultView";
import { useLocale } from "@/lib/i18n/useLocale";
import type { StudentLesson } from "../api";
import { LessonCard } from "./LessonCard";

type Test = NonNullable<StudentLesson["test"]>;

const STATUS = {
  not_started: { badge: "secondary", text: "student.lesson.status.todo" },
  in_progress: { badge: "info", text: "student.lesson.status.going" },
  submitted: { badge: "success", text: "student.lesson.status.handedIn" },
  graded: { badge: "success", text: "student.lesson.status.handedIn" },
} as const;

/**
 * LessonTest is a test lesson: where the student is with the test, the score
 * once it is released, and the way to the result once it is handed in. The
 * test itself opens on its own page, from the button under the card.
 */
export function LessonTest({ test }: Readonly<{ test: Test }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const { status, score, assignmentId } = test;
  const handedIn = status === "submitted" || status === "graded";
  const assignment = useQuery({
    queryKey: ["my-assignment", assignmentId],
    queryFn: handedIn
      ? ({ signal }) => getMyAssignment(assignmentId, signal)
      : skipToken,
  });
  const attemptId = assignment.data?.lastAttemptId ?? null;
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const points =
    score === null
      ? null
      : t("student.lesson.score", {
          earned: n.format(score.earned),
          total: n.format(score.total),
        });
  return (
    <LessonCard
      icon={FileText}
      tone="neutral"
      title={
        <Badge variant={STATUS[status].badge} dot className="mb-1 align-top">
          {t(STATUS[status].text)}
        </Badge>
      }
      aside={
        <>
          {score !== null && points !== null && (
            <span className="flex min-w-24 flex-col items-end gap-1">
              <span className="text-xl font-semibold whitespace-nowrap tabular-nums">
                {points}
              </span>
              <span aria-hidden="true" className="w-24">
                <ProgressBar
                  value={score.earned}
                  max={score.total}
                  tone={ringTone(score.earned, score.total)}
                  label={points}
                />
              </span>
            </span>
          )}
          {attemptId !== null && (
            <Button asChild variant="outline" className="max-[767px]:h-10">
              <Link to={`/attempts/${attemptId}/result`}>
                {t("student.lesson.viewResult")}
              </Link>
            </Button>
          )}
        </>
      }
    >
      {t(`student.lesson.test.${status}`)}
    </LessonCard>
  );
}
