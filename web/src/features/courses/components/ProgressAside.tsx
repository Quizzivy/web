import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPercent } from "@/features/learning/figures";
import { formatAgo } from "@/lib/i18n/datetime";
import { useLocale } from "@/lib/i18n/useLocale";
import { courseProgressQuery } from "../api";

const CARD = "bg-card shadow-card flex flex-col rounded-xl border p-4";

/** ATTENTION is the filter that keeps the students who need a look, as the address of the second tab names it. */
export const ATTENTION = "attention";

/**
 * ProgressAside is how a course is going with the reader's classes, beside
 * its units: four figures, and while some students need a look, how many and
 * the way to each of them on the second tab.
 */
export function ProgressAside({ courseId }: Readonly<{ courseId: string }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const progress = useQuery(courseProgressQuery(courseId));
  const data = progress.data;
  const unit = data?.currentUnitForMost ?? null;
  const rows =
    data === undefined
      ? []
      : [
          {
            label: t("courses.progress.students"),
            value: new Intl.NumberFormat(locale).format(data.students),
          },
          {
            label: t("courses.progress.average"),
            value:
              data.averageCompletion === null
                ? "—"
                : formatPercent(data.averageCompletion, locale),
          },
          {
            label: t("courses.progress.unit"),
            value: unit === null ? "—" : t("courses.unit.named", { n: unit.no }),
          },
          {
            label: t("courses.progress.last"),
            value:
              data.lastActivityAt === null
                ? "—"
                : formatAgo(data.lastActivityAt, locale, t("courses.progress.justNow")),
          },
        ];
  return (
    <div className="flex flex-col gap-3">
      <section aria-labelledby="course-progress" className={`${CARD} gap-3`}>
        <h2 id="course-progress" className="text-base font-semibold">
          {t("courses.progress.title")}
        </h2>
        {data === undefined && progress.isError ? (
          <div role="alert" className="flex flex-col items-start gap-2.5 text-sm">
            {t("courses.progress.failed")}
            <Button variant="outline" size="sm" onClick={() => void progress.refetch()}>
              <RotateCw aria-hidden="true" />
              {t("common.retry")}
            </Button>
          </div>
        ) : null}
        {progress.isPending ? (
          <div
            role="status"
            aria-label={t("common.loading")}
            className="flex flex-col gap-3"
          >
            {["w-4/5", "w-full", "w-11/12", "w-3/4"].map((width) => (
              <Skeleton key={width} className={`h-3.5 ${width}`} />
            ))}
          </div>
        ) : null}
        {data === undefined ? null : (
          <dl className="flex flex-col gap-3 text-sm">
            {rows.map(({ label, value }) => (
              <div key={label} className="flex justify-between gap-2.5">
                <dt className="text-muted-fg">{label}</dt>
                <dd className="text-right font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      {data !== undefined && data.needAttention > 0 ? (
        <section aria-labelledby="course-attention" className={`${CARD} gap-2.5`}>
          <h2
            id="course-attention"
            className="flex items-center gap-2 text-base font-semibold"
          >
            <span
              aria-hidden="true"
              className="bg-warning size-2 flex-none rounded-full"
            />
            {t("courses.classTab.needLook", { count: data.needAttention })}
          </h2>
          <p className="text-muted-fg text-meta text-pretty">
            {t("courses.progress.why")}
          </p>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="self-start shadow-none max-[767px]:h-10"
          >
            <Link to={`?tab=classes&show=${ATTENTION}`}>
              {t("courses.progress.open")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </section>
      ) : null}
    </div>
  );
}
