import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ChevronRight, Hourglass } from "lucide-react";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { HOME_ITEM, HOME_ROW } from "@/features/assignments/components/homeStyles";
import { formatBand } from "@/lib/bands";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { formatDayLabel, wallClock } from "@/lib/i18n/schedule";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import type { StudentGradeItem } from "../studentGrades";

/** The deck's row tone: success from 80%, lime from 60%, warning below. */
function tone(value: number) {
  if (value >= 80) return "success";
  return value >= 60 ? "accent" : "warning";
}

function Outcome({ item }: Readonly<{ item: StudentGradeItem }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  if (item.display === "pending")
    return (
      <span className="bg-warning-soft text-warning-ink text-meta inline-flex flex-none items-center gap-[5px] rounded-full px-[9px] py-0.5 leading-4 whitespace-nowrap">
        <Hourglass aria-hidden="true" className="size-3" />
        {t("student.home.beingGraded")}
      </span>
    );
  // A held-back score has no keys at all, so nothing here may assume them.
  const { score, max, percent, band } = item;
  if (item.display !== "score" || percent === undefined)
    return (
      <span className="text-muted-fg flex-none text-base whitespace-nowrap">
        {t("student.home.submitted")}
      </span>
    );
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  let text: string;
  if (band !== undefined)
    text = t("student.home.band", { band: formatBand(band, locale) });
  else if (score !== undefined && max !== undefined)
    text = t("student.home.score", { earned: n.format(score), total: n.format(max) });
  else text = `${Math.round(percent)}%`;
  return (
    <span className="flex min-w-21 flex-none flex-col items-end gap-1">
      <span className="text-md leading-5 font-semibold whitespace-nowrap tabular-nums">
        {text}
      </span>
      <span aria-hidden="true" className="w-21">
        <ProgressBar value={percent} label={text} tone={tone(percent)} />
      </span>
    </span>
  );
}

/**
 * GradeRow is one result on Grades (T-R9.9), a link to its result page: the
 * title over "{class} · {day}" ("Th 6, 19 thg 9", as This week names a day), then the score ("8 / 10", or R6's "Band 6,0")
 * over a bar at its percentage, the deck's "Chờ chấm" chip while an answer
 * waits for the teacher, or "Đã nộp" alone when the teacher has not shown
 * the score: neither has a bar. `footed` squares the row's foot when "Xem
 * thêm" sits under it.
 */
export function GradeRow({
  item,
  footed,
}: Readonly<{ item: StudentGradeItem; footed: boolean }>) {
  const locale = useLocale();
  const zone = useDisplayTimeZone();
  const day = formatDayLabel(wallClock(item.submittedAt, zone).date, locale);
  return (
    <li className={HOME_ITEM}>
      <Link
        to={`/attempts/${item.attemptId}/result`}
        className={cn(
          HOME_ROW,
          "hover:bg-muted",
          footed && "group-last/row:rounded-b-none",
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="text-body block leading-[1.35] font-medium break-words">
            {item.title}
          </span>
          <span className="text-muted-fg text-meta block">
            {item.class === null ? day : `${item.class.name} · ${day}`}
          </span>
        </span>
        <Outcome item={item} />
        <ChevronRight aria-hidden="true" className="text-muted-fg size-4 flex-none" />
      </Link>
    </li>
  );
}
