import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";

const CARDS = [62, 80, 48, 70, 56, 66];
const ROWS = [46, 38, 52, 42, 58, 40];

/** CardsSkeleton is Vocabulary's grid before its lists arrive. */
export function CardsSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-3"
    >
      {CARDS.map((width) => (
        <div
          key={width}
          className="bg-card shadow-card flex flex-col gap-3 rounded-xl border p-4"
        >
          <span className="flex items-center justify-between">
            <Skeleton className="h-5 w-10 rounded-full" />
            <Skeleton className="h-6.5 w-22" />
          </span>
          <Skeleton className="h-4" style={{ width: `${width}%` }} />
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="h-1.5 w-full" />
        </div>
      ))}
    </div>
  );
}

/** WordsSkeleton is the word table before its words arrive. */
export function WordsSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="bg-card shadow-card overflow-hidden rounded-xl border"
    >
      <div className="bg-muted h-10" />
      {ROWS.map((width) => (
        <div key={width} className="flex items-center gap-3 border-t px-4 py-3">
          <Skeleton className="size-4 flex-none rounded-[0.25rem]" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton className="h-3.5" style={{ width: `${width}%` }} />
            <Skeleton className="h-3 w-24" />
          </span>
        </div>
      ))}
    </div>
  );
}

/** ListSkeleton is a word list's page before it answers: its heading, the progress card and the table. */
export function ListSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t("common.loading")}
      className="flex min-w-0 flex-col gap-4"
    >
      <div className="flex flex-col gap-2 py-1">
        <Skeleton className="h-6.5 w-[min(280px,70%)]" />
        <Skeleton className="h-3.5 w-[min(200px,50%)]" />
      </div>
      <Skeleton className="h-13 w-full rounded-xl" />
      <WordsSkeleton />
    </div>
  );
}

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
      {ROWS.slice(0, 4).map((width) => (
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
