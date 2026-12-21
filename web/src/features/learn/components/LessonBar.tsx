import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { ArrowRight, Check, LoaderCircle } from "lucide-react";
import { stickyAction } from "@/components/shared/stickyAction";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { notify } from "@/lib/toast";
import {
  completeLesson,
  LEARN_QUERY_ROOT,
  studentLessonQuery,
  type StudentLesson,
} from "../api";
import { lockOf } from "../lockedLesson";
import { coursePath, lessonPath, sessionPath } from "../paths";

const CTA = "h-12 w-full min-w-0 rounded-[0.625rem] font-semibold";

/** stepOf is the lesson's next step when it leads to another page, and null when it is marking it done. */
function stepOf(lesson: StudentLesson) {
  if (lesson.kind === "flashcards" && !lesson.done)
    return {
      to: sessionPath({ lesson: lesson.id }),
      text: "student.lesson.practise",
      values: { count: lesson.wordList?.words ?? 0 },
    } as const;
  if (lesson.kind === "test" && !lesson.done && lesson.test !== null) {
    const { status, assignmentId } = lesson.test;
    if (status === "not_started" || status === "in_progress")
      return {
        to: `/assignments/${assignmentId}`,
        text: status === "in_progress" ? "student.resume" : "student.start",
        values: {},
      } as const;
  }
  const marked = !["reading", "video", "listening"].includes(lesson.kind);
  if (!lesson.done && !marked) return null;
  return lesson.next === null
    ? ({
        to: coursePath(lesson.course.id),
        text: "student.lesson.backToCourse",
        values: {},
      } as const)
    : ({
        to: lessonPath(lesson.next.id),
        text: "student.lesson.next",
        values: { title: lesson.next.name },
      } as const);
}

/**
 * LessonBar is the one button at the foot of a lesson, always the next thing
 * to do. Reading, watching and listening end with "Đánh dấu đã học", which
 * stays on the page, says how far the course is and then leads on; words lead
 * to their session and a test to its own page. After the last lesson it leads
 * back to the course.
 */
export function LessonBar({ lesson }: Readonly<{ lesson: StudentLesson }>) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const wide = useMediaQuery("(min-width: 768px)");
  const onward = useRef<HTMLAnchorElement>(null);
  const pressed = useRef(false);
  const mark = useMutation({
    mutationFn: () => completeLesson(lesson.id),
    onSuccess: ({ done, total, next }) => {
      pressed.current = true;
      client.setQueryData(studentLessonQuery(lesson.id).queryKey, (held) =>
        held === undefined ? held : { ...held, done: true, next },
      );
      notify.success(t("student.lesson.doneToast", { done, total }));
    },
    onError: (cause) => {
      if (lockOf(cause) === null) notify.error(t("student.lesson.markFailed"));
    },
    onSettled: () => client.invalidateQueries({ queryKey: [LEARN_QUERY_ROOT] }),
  });
  const step = stepOf(lesson);
  const marked = step !== null;

  useEffect(() => {
    if (!marked || !pressed.current) return;
    pressed.current = false;
    onward.current?.focus({ preventScroll: true });
  }, [marked]);

  return (
    <div data-slot="lesson-bar" className={stickyAction(wide)}>
      {step === null ? (
        <Button
          size="xl"
          className={CTA}
          aria-busy={mark.isPending || undefined}
          onClick={() => {
            if (!mark.isPending) mark.mutate();
          }}
        >
          {mark.isPending ? (
            <LoaderCircle aria-hidden="true" className="size-4.5 animate-spin" />
          ) : (
            <Check aria-hidden="true" className="size-4.5" />
          )}
          {t("student.lesson.markDone")}
        </Button>
      ) : (
        <Button asChild size="xl" className={CTA}>
          <Link ref={onward} to={step.to}>
            <span className="truncate">{t(step.text, step.values)}</span>
            {step.text !== "student.lesson.backToCourse" && (
              <ArrowRight aria-hidden="true" className="size-[17px] flex-none" />
            )}
          </Link>
        </Button>
      )}
    </div>
  );
}
