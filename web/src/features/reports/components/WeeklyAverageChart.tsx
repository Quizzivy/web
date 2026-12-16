import { useTranslation } from "react-i18next";
import { BarChart, type BarChartDatum } from "@/components/shared/charts/BarChart";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useLocale } from "@/lib/i18n/useLocale";
import type { ReportWeek } from "../api";
import { chartDomain, percentText, weekLabel } from "../view";

/** Past this many weeks a phone writes a value on every other bar only. */
const THIN_PAST = 8;

/** The skeleton's bars, as the deck waits them. */
const WAITING = [
  "h-[34%]",
  "h-[46%]",
  "h-[40%]",
  "h-[58%]",
  "h-[52%]",
  "h-[66%]",
  "h-[60%]",
  "h-[78%]",
];

/** gap is the space between the bars: 10px, 6px on a phone, 4px past eight weeks there. */
function gap(phone: boolean, thin: boolean): string {
  if (thin) return "gap-1";
  return phone ? "gap-1.5" : "gap-2.5";
}

/**
 * WeeklyAverageChart is "Average score by week": a bar a week, oldest first,
 * each with its average above it and its Monday under it (Q1). The bars are
 * scaled over the averages' range rounded out to tens, and the lowest keeps
 * 4px. The current week, the last, is lime. A week with no average has no
 * bar and "—". On a phone every other date shows, and past eight weeks every
 * other value too, counted back from this week.
 */
export function WeeklyAverageChart({
  weeks,
}: Readonly<{ weeks: readonly ReportWeek[] }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const phone = !useMediaQuery("(min-width: 768px)");
  const thin = phone && weeks.length > THIN_PAST;
  const data: BarChartDatum[] = weeks.map((week) => {
    const label = weekLabel(week.from, locale);
    const display = percentText(week.average);
    return {
      key: week.isoWeek,
      label,
      value: week.average,
      display,
      ...(thin && week.average !== null
        ? { short: String(Math.round(week.average)) }
        : {}),
      title: t("reports.weekTip", { date: label, value: display }),
    };
  });
  return (
    <BarChart
      className="mt-4.5"
      caption={t("reports.chartTitle")}
      columns={[t("reports.week"), t("reports.chartTitle")]}
      data={data}
      domain={chartDomain(weeks.map((week) => week.average))}
      labelEvery={phone ? 2 : 1}
      valueEvery={thin ? 2 : 1}
      cadenceFromEnd
      gapClassName={gap(phone, thin)}
      barClassName="mx-auto max-w-11"
    />
  );
}

/** ChartSkeleton is the chart waiting, its bars in the deck's shape. */
export function ChartSkeleton() {
  return (
    <div className="mt-4.5 flex h-45 items-end gap-2.5 border-b" aria-hidden="true">
      {WAITING.map((height) => (
        <div
          key={height}
          className="flex h-full min-w-0 flex-1 items-end justify-center"
        >
          <Skeleton
            className={`w-full max-w-11 rounded-t-[0.25rem] rounded-b-[0.125rem] ${height}`}
          />
        </div>
      ))}
    </div>
  );
}
