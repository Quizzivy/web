import { useTranslation } from "react-i18next";
import { TrendingDown, TrendingUp } from "lucide-react";
import { KpiTile } from "@/components/shared/stats/KpiTile";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { weeksOf, type ReportRange, type TeacherReport } from "../api";
import { change, DASH, percentText, type Change } from "../view";

const GRID = "grid grid-cols-[repeat(auto-fit,minmax(min(210px,100%),1fr))] gap-3";

/**
 * Delta is a figure's change beside it: the deck's arrow and the change, up
 * in success ink and down in danger ink. Nothing shows without a change.
 */
function Delta({ change: moved, text }: Readonly<{ change: Change; text: string }>) {
  const Icon = moved.up ? TrendingUp : TrendingDown;
  return (
    <span
      data-slot="kpi-delta"
      className={cn(
        "text-meta flex items-center gap-0.5 font-medium whitespace-nowrap",
        moved.up ? "text-success-ink" : "text-danger-ink",
      )}
    >
      <Icon aria-hidden="true" className="size-3.25 shrink-0" />
      {text}
    </span>
  );
}

/**
 * ReportKpis are the report's four figures: the average score, its change
 * in points; the completion rate; the active students over all of them; and
 * attendance, with the sessions it was taken in. A figure with nothing to
 * count reads "—" and keeps its hint; a change of zero or none shows no
 * arrow.
 */
export function ReportKpis({
  report,
  range,
}: Readonly<{ report: TeacherReport; range: ReportRange }>) {
  const { t } = useTranslation();
  const { averageScore, completionRate, activeStudents, attendance } = report.kpis;
  const weeks = weeksOf(range);
  const delta = (moved: Change | null, text: (moved: Change) => string) =>
    moved === null ? undefined : <Delta change={moved} text={text(moved)} />;
  const average = change(averageScore.delta);
  const completion = change(completionRate.delta);
  const active = change(activeStudents.delta);
  const present = attendance === null ? null : change(attendance.delta);
  return (
    <div className={GRID}>
      <KpiTile
        compact
        label={t("reports.kpi.average")}
        value={percentText(averageScore.value)}
        delta={delta(average, (moved) =>
          t("reports.kpi.points", { delta: moved.text }),
        )}
        hint={
          weeks === null
            ? t("reports.kpi.averageHintTerm")
            : t("reports.kpi.averageHint", { count: weeks })
        }
      />
      <KpiTile
        compact
        label={t("reports.kpi.completion")}
        value={percentText(completionRate.value)}
        delta={delta(completion, (moved) => `${moved.text}%`)}
        hint={t("reports.kpi.completionHint")}
      />
      <KpiTile
        compact
        label={t("reports.kpi.active")}
        value={`${activeStudents.active} / ${activeStudents.total}`}
        delta={delta(active, (moved) => moved.text)}
        hint={t("reports.kpi.activeHint")}
      />
      <KpiTile
        compact
        label={t("reports.kpi.attendance")}
        value={attendance === null ? DASH : percentText(attendance.rate)}
        delta={delta(present, (moved) => `${moved.text}%`)}
        hint={
          attendance === null
            ? t("reports.kpi.attendanceNone")
            : t("reports.kpi.attendanceHint", { count: attendance.sessions })
        }
      />
    </div>
  );
}

/** KpiSkeleton is the four figures waiting: each label known, its value not. */
export function KpiSkeleton() {
  const { t } = useTranslation();
  const labels = ["average", "completion", "active", "attendance"] as const;
  return (
    <div className={GRID}>
      {labels.map((label) => (
        <div
          key={label}
          className="bg-card shadow-card flex flex-col gap-2.5 rounded-xl border px-4.5 py-4"
        >
          <span className="text-muted-fg text-sm leading-4 font-medium">
            {t(`reports.kpi.${label}`)}
          </span>
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-2.5 w-[70%]" />
        </div>
      ))}
    </div>
  );
}
