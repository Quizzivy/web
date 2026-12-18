import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDetailBack } from "@/layouts/detailShell";
import type { Locale } from "@/lib/i18n";
import { formatDayLabel } from "@/lib/i18n/schedule";
import { useLocale } from "@/lib/i18n/useLocale";
import type { LessonLock } from "../lockedLesson";
import { coursePath, lessonPath } from "../paths";

function reasonOf(lock: LessonLock, locale: Locale, t: TFunction): string {
  if (lock.lesson !== null)
    return t("student.lesson.lockedAfterLesson", { title: lock.lesson.name });
  if (lock.opensOn !== null)
    return t("student.lesson.lockedUntil", {
      unit: lock.unitNo,
      date: formatDayLabel(lock.opensOn, locale),
    });
  return t("student.lesson.lockedAfterUnit", {
    unit: lock.unitNo,
    after: lock.afterUnitNo ?? lock.unitNo - 1,
  });
}

/**
 * LockedLesson is a lesson opened by its address before its time: what it
 * waits for, and a button to the lesson that comes first or, when a whole
 * unit or a day does, to the course.
 */
export function LockedLesson({ lock }: Readonly<{ lock: LessonLock }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const course = coursePath(lock.courseId);
  useDetailBack(course);
  return (
    <div className="bg-card shadow-card flex flex-col items-center gap-3 rounded-2xl border px-5.5 py-7 text-center">
      <span
        aria-hidden="true"
        className="bg-muted text-muted-fg grid size-13 place-items-center rounded-[0.875rem]"
      >
        <Lock className="size-6" />
      </span>
      <h1 className="text-xl font-semibold">{t("student.lesson.lockedTitle")}</h1>
      <p className="text-muted-fg max-w-[44ch] text-base text-pretty wrap-anywhere">
        {reasonOf(lock, locale, t)}
      </p>
      <Button asChild size="lg" className="mt-1.5 h-10.5 max-w-full font-semibold">
        <Link to={lock.lesson === null ? course : lessonPath(lock.lesson.id)}>
          <span className="truncate">
            {lock.lesson === null
              ? t("student.lesson.backToCourse")
              : t("student.lesson.goFirst", { title: lock.lesson.name })}
          </span>
        </Link>
      </Button>
    </div>
  );
}
