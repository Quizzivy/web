import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Check, ChevronRight, Lock, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { StudentCourseLesson } from "../api";
import { KIND_ICON } from "../lessonIcons";
import { kindLine } from "../lessonKinds";
import { lessonPath } from "../paths";

const DOT = {
  done: { icon: Check, className: "bg-success border-success text-primary-fg" },
  current: { icon: Play, className: "border-brand-ink text-brand-ink" },
  available: { icon: Play, className: "text-muted-fg" },
  locked: { icon: Lock, className: "text-muted-fg" },
} as const;

/**
 * LessonStateRow is one lesson in its unit. One the student can open is a
 * link; one still closed is text, with no press and no toast, and where the
 * lessons before it are what it `waits` for the row says so. The lesson up
 * next lies on the accent's soft ground.
 */
export function LessonStateRow({
  lesson,
  waits,
}: Readonly<{ lesson: StudentCourseLesson; waits: boolean }>) {
  const { t } = useTranslation();
  const { state } = lesson;
  const current = state === "current";
  const locked = state === "locked";
  const { icon: Dot, className: dot } = DOT[state];
  const Kind = KIND_ICON[lesson.kind];
  const layout = cn(
    "flex min-h-15 items-center gap-3 px-4 py-2.5 group-last/row:rounded-b-[11px]",
    current && "bg-brand-soft",
  );
  const body = (
    <>
      <span
        className={cn(
          "grid size-6.5 flex-none place-items-center rounded-full border-[1.5px]",
          dot,
        )}
      >
        <Dot aria-hidden="true" className="size-[13px]" />
        {state === "done" && (
          <span className="sr-only">{t("student.course.lessonDone")}</span>
        )}
        {locked && <span className="sr-only">{t("student.course.lessonLocked")}</span>}
      </span>{" "}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-base leading-[1.4] break-words",
            current ? "font-semibold" : "font-medium",
            locked && "text-muted-fg",
          )}
        >
          {lesson.title}
        </span>{" "}
        <span className="text-muted-fg text-meta flex flex-wrap items-center gap-x-1.5 gap-y-0.75">
          <Kind aria-hidden="true" className="size-[13px] flex-none" />
          {kindLine(lesson, t)}
          {locked && waits && (
            <span>
              <span aria-hidden="true" className="-ml-0.75 max-[767px]:hidden">
                ·{" "}
              </span>
              {t("student.course.lessonAfter")}
            </span>
          )}
        </span>
      </span>
      {lesson.isNew && (
        <Badge variant="info" className="flex-none">
          {t("student.course.new")}
        </Badge>
      )}{" "}
      {current && (
        <span className="text-brand-ink text-meta flex-none font-semibold">
          {t("student.course.upNext")}
        </span>
      )}
      {!locked && (
        <ChevronRight aria-hidden="true" className="text-muted-fg size-4 flex-none" />
      )}
    </>
  );
  return (
    <li className="group/row border-t">
      {locked ? (
        <div className={layout}>{body}</div>
      ) : (
        <Link
          to={lessonPath(lesson.id)}
          className={cn(layout, current ? "hover:underline" : "hover:bg-muted")}
        >
          {body}
        </Link>
      )}
    </li>
  );
}
