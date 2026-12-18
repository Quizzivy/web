import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";

/** LessonSkeleton is a lesson while it loads: its pill, its title and some text, in grey. */
export function LessonSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="flex flex-col gap-4.5"
    >
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-5.5 w-33" />
        <Skeleton className="h-6.5 w-[min(27.5rem,86%)]" />
        <Skeleton className="h-3 w-37.5" />
      </div>
      <div className="flex flex-col gap-3.25">
        <Skeleton className="h-3.25 w-full" />
        <Skeleton className="h-3.25 w-[96%]" />
        <Skeleton className="h-3.25 w-[72%]" />
        <Skeleton className="h-37.5 w-full rounded-2xl" />
        <Skeleton className="h-3.25 w-full" />
        <Skeleton className="h-3.25 w-[88%]" />
      </div>
    </div>
  );
}
