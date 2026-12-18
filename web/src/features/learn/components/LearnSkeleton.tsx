import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";

const COURSES = ["first", "second"] as const;

/** LearnSkeleton is Learn while it loads: today's card and two courses, in grey. */
export function LearnSkeleton() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("common.loading")} className="flex flex-col gap-5">
      <div className="flex items-center gap-4 rounded-2xl border p-5">
        <Skeleton className="size-12 flex-none rounded-xl" />
        <div className="flex flex-1 flex-col gap-2.25">
          <Skeleton className="h-4 w-42.5 max-w-full" />
          <Skeleton className="h-2.75 w-57.5 max-w-full" />
        </div>
      </div>
      {COURSES.map((course) => (
        <div key={course} className="flex flex-col gap-2.75 rounded-2xl border p-5">
          <Skeleton className="h-2.5 w-30 max-w-full" />
          <Skeleton className="h-3.75 w-60 max-w-full" />
          <Skeleton className="h-1.5 w-full" />
        </div>
      ))}
    </div>
  );
}
