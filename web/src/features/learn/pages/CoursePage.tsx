import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { ArrowRight, CircleCheck } from "lucide-react";
import { Gone } from "@/components/shared/Gone";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { Button } from "@/components/ui/button";
import { isGone } from "@/lib/api/errors";
import { studentCourseQuery, type StudentCourse } from "../api";
import { CourseSkeleton } from "../components/CourseSkeleton";
import { LoadFailed } from "../components/LoadFailed";
import { UnitCard } from "../components/UnitCard";
import { WayBack } from "../components/WayBack";
import { LEARN_PATH, lessonPath } from "../paths";

function upNext(course: StudentCourse) {
  const lessons = course.units.flatMap((unit) => unit.lessons);
  return (
    lessons.find((lesson) => lesson.state === "current") ??
    lessons.find((lesson) => lesson.state === "available")
  );
}

/** Course is the page once it has the course: the heading, the button and the units. */
function Course({ course }: Readonly<{ course: StudentCourse }>) {
  const { t } = useTranslation();
  const next = upNext(course);
  return (
    <>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3.5">
        <div className="min-w-0 flex-[1_1_340px]">
          <p className="text-muted-fg text-sm break-words">
            {course.class.name} · {course.teacherName}
          </p>
          <h1 className="text-stat min-[768px]:text-h1-student mt-0.5 font-semibold tracking-[-0.02em] text-balance break-words">
            {course.title}
          </h1>
          <div className="text-muted-fg mt-2.5 flex items-center gap-3 text-sm tabular-nums">
            <ProgressBar
              value={course.done}
              max={course.total}
              label={course.title}
              className="flex-1"
            />
            {t("student.learn.lessons", { done: course.done, total: course.total })}
          </div>
        </div>
        {next !== undefined && (
          <Button asChild size="xl" className="flex-[1_1_100%] min-[768px]:flex-none">
            <Link to={lessonPath(next.id)}>
              {t(course.done === 0 ? "student.course.start" : "student.learn.continue")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        )}
      </div>
      {course.total > 0 && course.done === course.total && (
        <p className="bg-success-soft flex items-center gap-3 rounded-xl px-4 py-3.5 text-base text-pretty">
          <CircleCheck
            aria-hidden="true"
            className="text-success-ink size-4.5 flex-none"
          />
          {t("student.course.finished")}
        </p>
      )}
      <ol className="flex flex-col gap-3">
        {course.units.map((unit) => (
          <UnitCard key={unit.id} unit={unit} />
        ))}
      </ol>
    </>
  );
}

/**
 * CoursePage is one course as its student reads it (T-R10.16, the approved R10
 * page), a detail page of Learn at most 820px wide: how much is done, the
 * button to the lesson up next, and the units with what each waits for. A
 * finished course keeps every lesson open to look back at. A course that is
 * not the student's answers as one that does not exist.
 */
export default function CoursePage() {
  const { t } = useTranslation();
  const { courseId = "" } = useParams<{ courseId: string }>();
  const course = useQuery(studentCourseQuery(courseId));

  let body: ReactNode;
  if (isGone(course.error))
    body = (
      <Gone
        title={t("student.gone.course.title")}
        hint={t("student.gone.course.hint")}
        to="/learn"
      >
        {t("student.flashcards.backToLearn")}
      </Gone>
    );
  else if (course.data !== undefined)
    body = <Course key={course.data.id} course={course.data} />;
  else if (course.isError)
    body = (
      <LoadFailed onRetry={() => void course.refetch()}>
        {t("student.course.failed")}
      </LoadFailed>
    );
  else body = <CourseSkeleton />;

  return (
    <div className="mx-auto flex w-full max-w-205 flex-col gap-4.5">
      <WayBack to={LEARN_PATH}>{t("student.shell.learn")}</WayBack>
      {body}
    </div>
  );
}
