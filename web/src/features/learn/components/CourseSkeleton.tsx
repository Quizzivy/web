import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";

const UNITS = ["first", "second"] as const;
const LESSONS = ["first", "second", "third"] as const;

/** CourseSkeleton is a course while it loads: its heading, its bar and two units, in grey. */
export function CourseSkeleton() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t("common.loading")} className="flex flex-col gap-4">
      <Skeleton className="h-3 w-40 max-w-full" />
      <Skeleton className="h-6.5 w-80 max-w-full" />
      <Skeleton className="h-1.5 w-full" />
      {UNITS.map((unit) => (
        <div key={unit} className="flex flex-col gap-4 rounded-xl border px-4 py-4.5">
          {LESSONS.map((lesson) => (
            <div key={lesson} className="flex items-center gap-3">
              <Skeleton className="size-7 flex-none rounded-[0.5rem]" />
              <div className="flex flex-1 flex-col gap-1.75">
                <Skeleton className="h-3.25 w-[55%]" />
                <Skeleton className="h-2.5 w-27.5 max-w-full" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
