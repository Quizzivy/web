import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { Button } from "@/components/ui/button";
import type { StudentCourseCard } from "../api";
import { coursePath, lessonPath } from "../paths";

/** courseMeta is whose course it is: the class, then the level when it has one. */
export function courseMeta(course: StudentCourseCard, t: TFunction): string {
  if (course.level === null) return course.class.name;
  const level = t(`student.learn.level.${course.level}`);
  return `${course.class.name} · ${level}`;
}

/**
 * CourseCard is one course in progress: where the student is in it, how much is
 * done, and the button to the lesson up next. With no lesson open yet, the
 * button opens the course, which says what it waits for, as its title does.
 */
export function CourseCard({ course }: Readonly<{ course: StudentCourseCard }>) {
  const { t } = useTranslation();
  const { upNext } = course;
  return (
    <li className="bg-card shadow-card flex flex-wrap items-center gap-x-4.5 gap-y-3.5 rounded-2xl border p-4 min-[768px]:px-5 min-[768px]:py-4.5">
      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-0.75">
        <p className="text-muted-fg text-meta break-words">{courseMeta(course, t)}</p>
        <h3 className="text-title leading-[1.35] font-semibold break-words">
          <Link to={coursePath(course.id)} className="hover:underline">
            {course.title}
          </Link>
        </h3>
        {upNext === null ? null : (
          <p className="text-muted-fg text-ui text-pretty break-words">
            {t("student.learn.at", {
              unit: upNext.unitNo,
              title: upNext.unitTitle,
              lesson: upNext.lessonNo,
              lessons: upNext.lessonsInUnit,
            })}
          </p>
        )}
        <div className="text-muted-fg text-meta mt-1.75 flex items-center gap-2.5 tabular-nums">
          <ProgressBar
            value={course.done}
            max={course.total}
            label={course.title}
            className="flex-1"
          />
          {t("student.learn.lessons", { done: course.done, total: course.total })}
        </div>
      </div>
      <Button
        asChild
        variant="outline"
        size="lg"
        className="flex-[1_1_100%] min-[768px]:flex-none"
      >
        <Link
          to={upNext === null ? coursePath(course.id) : lessonPath(upNext.lessonId)}
        >
          {t("student.learn.continue")}
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    </li>
  );
}
