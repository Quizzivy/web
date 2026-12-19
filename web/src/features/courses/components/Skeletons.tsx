import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { useContentWidthAtLeast } from "@/layouts/shell/contentWidth";
import { COURSE_DOCK } from "./CourseHead";

const CARDS = [62, 80, 48, 70, 56, 66];
const UNITS = [46, 38, 52, 42];

/** CardsSkeleton is Courses' grid before its courses arrive. */
export function CardsSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-3"
    >
      {CARDS.map((width) => (
        <div key={width} className="bg-card shadow-card rounded-xl border">
          <div className="flex flex-col gap-3 p-4">
            <span className="flex items-center justify-between">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-6.5 w-22" />
            </span>
            <Skeleton className="h-4" style={{ width: `${width}%` }} />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <div className="bg-sidebar rounded-b-[11px] border-t px-4 py-3.5">
            <Skeleton className="h-1.5 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** CourseSkeleton is a course's page before it answers: its heading, its units and the side card where there is room for one. */
export function CourseSkeleton() {
  const { t } = useTranslation();
  const docked = useContentWidthAtLeast(COURSE_DOCK);
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="flex min-w-0 flex-col gap-4"
    >
      <span className="flex flex-col gap-2.5">
        <Skeleton className="h-6 w-72 max-w-full" />
        <Skeleton className="h-3.5 w-48" />
      </span>
      <div className="flex flex-wrap items-start gap-3.5">
        <div className="flex min-w-0 flex-[3_1_520px] flex-col gap-2.5">
          {UNITS.map((width) => (
            <div
              key={width}
              className="bg-card shadow-card flex items-center gap-3 rounded-xl border px-4 py-4"
            >
              <Skeleton className="rounded-seg size-7 flex-none" />
              <span className="flex min-w-0 flex-1 flex-col gap-2">
                <Skeleton className="h-3.5" style={{ width: `${width}%` }} />
                <Skeleton className="h-3 w-20" />
              </span>
            </div>
          ))}
        </div>
        {docked ? (
          <div className="bg-card shadow-card flex flex-[1_1_260px] flex-col gap-3.5 rounded-xl border p-4">
            <Skeleton className="h-3.5 w-1/3" />
            {UNITS.map((width) => (
              <Skeleton
                key={width}
                className="h-3"
                style={{ width: `${width + 40}%` }}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** LessonEditorSkeleton is a lesson's page before it answers: its heading, its card and the side column where there is room for one. */
export function LessonEditorSkeleton() {
  const { t } = useTranslation();
  const docked = useContentWidthAtLeast(900);
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="flex min-w-0 flex-col gap-4.5"
    >
      <span className="flex flex-col gap-2.5">
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="h-6 w-80 max-w-full" />
        <Skeleton className="h-3.5 w-56" />
      </span>
      <div className={docked ? "flex items-start gap-4.5" : "flex flex-col gap-4.5"}>
        <div className="bg-card shadow-card flex min-w-0 flex-1 flex-col gap-3.5 rounded-xl border p-4.5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-64 w-full rounded-[10px]" />
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-9 w-24" />
        </div>
        <div
          className={`bg-card shadow-card flex flex-col gap-3.5 rounded-xl border p-4 ${docked ? "w-75 flex-none" : ""}`}
        >
          {UNITS.map((width) => (
            <Skeleton key={width} className="h-3" style={{ width: `${width + 40}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
