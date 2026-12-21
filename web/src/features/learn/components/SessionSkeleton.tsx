import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";

/** SessionSkeleton is a session while its words load: the bar, the card and the button, in grey. */
export function SessionSkeleton() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="flex flex-1 flex-col gap-3.5"
    >
      <Skeleton className="my-3.5 h-2 w-full" />
      <Skeleton className="min-h-75 flex-1 rounded-[1.125rem] min-[768px]:min-h-90 min-[768px]:flex-none" />
      <Skeleton className="h-15 w-full rounded-xl" />
    </div>
  );
}
