import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";

const ROWS = [46, 38, 52, 42];

/** ClassesSkeleton is the classes' table before they arrive. */
export function ClassesSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="bg-card shadow-card overflow-hidden rounded-xl border"
    >
      <div className="bg-muted h-10" />
      {ROWS.map((width) => (
        <div key={width} className="flex items-center gap-5 border-t px-4 py-3.75">
          <span className="flex min-w-0 flex-1 flex-col gap-1.75">
            <Skeleton className="h-3.25" style={{ width: `${width}%` }} />
            <Skeleton className="h-2.5 w-22.5" />
          </span>
          <Skeleton className="h-1.5 w-[22%]" />
          <Skeleton className="h-3 w-[26%]" />
        </div>
      ))}
    </div>
  );
}
