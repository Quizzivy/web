import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { UserPlus, UsersRound } from "lucide-react";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { Button } from "@/components/ui/button";
import { assignedTo, formatPercent } from "@/features/learning/figures";
import { useLocale } from "@/lib/i18n/useLocale";
import type { CourseSummary } from "../api";
import { CourseStatusBadge } from "./CourseStatusBadge";

/**
 * CourseCard is one course on Courses: whether it is out, its level, its
 * title, its units and lessons and the classes that have it, and over a band
 * at its foot how much of it their students have done, a dash when nothing
 * can be said. The whole card opens the course; Share, which says how many
 * teachers have it, sits above that link, for a reader who may share.
 */
export function CourseCard({
  course,
  onShare,
}: Readonly<{
  course: CourseSummary;
  onShare?: ((course: CourseSummary) => void) | undefined;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const done = course.averageCompletion;
  const shared = course.sharedWith > 0;
  const ShareIcon = shared ? UsersRound : UserPlus;
  return (
    <article
      data-course={course.id}
      className="bg-card shadow-card hover:border-ring relative flex min-w-0 flex-col rounded-xl border transition-colors duration-150"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 p-4">
        <div className="flex min-h-6.5 items-center justify-between gap-2">
          <CourseStatusBadge status={course.status} />
          <span className="flex min-w-0 items-center gap-2">
            {course.level === null ? null : (
              <span className="text-muted-fg text-xs whitespace-nowrap">
                {t(`bank.level.${course.level}`)}
              </span>
            )}
            {onShare === undefined ? null : (
              <Button
                type="button"
                variant="outline"
                size="xs"
                data-course-share={course.id}
                aria-label={
                  shared
                    ? t("sharing.entry.manage", { count: course.sharedWith })
                    : t("sharing.entry.shareNamed", { name: course.title })
                }
                className="rounded-seg relative z-10 flex-none shadow-none max-[767px]:h-9"
                onClick={() => onShare(course)}
              >
                <ShareIcon aria-hidden="true" />
                {shared
                  ? t("sharing.entry.shared", { count: course.sharedWith })
                  : t("sharing.share")}
              </Button>
            )}
          </span>
        </div>
        <h2 className="text-md leading-[1.35] font-semibold wrap-anywhere">
          <Link
            to={`/teacher/courses/${course.id}`}
            className="after:absolute after:inset-0 after:rounded-xl"
          >
            {course.title}
          </Link>
        </h2>
        <p className="text-muted-fg text-meta wrap-anywhere">
          {[
            t("courses.units", { count: course.unitCount }),
            t("courses.lessons", { count: course.lessonCount }),
            assignedTo(
              course.classes.map((klass) => klass.name),
              t,
            ),
          ].join(" · ")}
        </p>
      </div>
      <div className="bg-sidebar text-muted-fg text-meta flex items-center gap-2.5 rounded-b-[11px] border-t px-4 py-2.5">
        <span className="whitespace-nowrap">{t("courses.completion")}</span>
        {done === null ? (
          <span aria-hidden="true" className="bg-muted h-1.5 flex-1 rounded-md" />
        ) : (
          <ProgressBar
            value={done}
            label={t("courses.completionOf", { name: course.title })}
            className="flex-1"
          />
        )}
        <span className="text-fg w-9 text-right font-medium tabular-nums">
          {done === null ? "—" : formatPercent(done, locale)}
        </span>
      </div>
    </article>
  );
}
