import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  ChartColumn,
  ChevronRight,
  Megaphone,
  Table,
  type LucideIcon,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { sessionLabel } from "@/features/attendance/dates";
import { useCan, useWorkspace } from "@/features/auth/permissions";
import { nextSessionQuery } from "@/features/calendar/api";
import { isoWeekOf } from "@/features/calendar/week";
import { useContentWidthAtLeast } from "@/layouts/shell/contentWidth";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { wallClock } from "@/lib/i18n/schedule";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";

/** FOUR_ACROSS is the content width that holds the next session's day and time beside three others. */
const FOUR_ACROSS = 940;

interface ClassLink {
  id: string;
  to: string;
  icon: LucideIcon;
  label: string;
  hint: ReactNode;
}

/**
 * ClassLinks leads from a class to its work elsewhere, the class carried
 * along (T-R11.22): its next session in the calendar's week, its gradebook,
 * its announcements and its report. A link is there only for a reader who may
 * open its page. A class with no session ahead reads "Chưa có lịch", and its
 * link opens this week.
 */
export function ClassLinks({ classId }: Readonly<{ classId: string }>) {
  const { t } = useTranslation();
  const teaches = useWorkspace("teacher");
  const grades = useCan("teaching.grading");
  const announces = useCan("teaching.classes.write");
  const reports = useCan("people.students.read");
  const across = useContentWidthAtLeast(FOUR_ACROSS);
  const next = useNextSession(classId, teaches);

  const links: ClassLink[] = [];
  if (teaches) links.push(next);
  if (grades)
    links.push({
      id: "gradebook",
      to: `/teacher/gradebook?class=${classId}`,
      icon: Table,
      label: t("teacherShell.nav.gradebook"),
      hint: t("classDetail.links.gradebookHint"),
    });
  if (teaches)
    links.push({
      id: "announcements",
      to: `/teacher/messages/class/${classId}`,
      icon: Megaphone,
      label: t("classDetail.links.announcements"),
      hint: t(
        announces
          ? "classDetail.links.announcementsHint"
          : "classDetail.links.announcementsRead",
      ),
    });
  if (reports)
    links.push({
      id: "reports",
      to: `/teacher/reports?class=${classId}`,
      icon: ChartColumn,
      label: t("teacherShell.nav.reports"),
      hint: t("classDetail.links.reportsHint"),
    });
  if (links.length === 0) return null;

  return (
    <nav
      aria-label={t("classDetail.links.label")}
      className="shadow-card overflow-hidden rounded-xl border"
    >
      <ul
        className={cn(
          "bg-border grid gap-px",
          across ? "auto-cols-fr grid-flow-col" : "grid-cols-2",
        )}
      >
        {links.map(({ id, to, icon: Icon, label, hint }) => (
          <li key={id} className={cn("flex", !across && "last:odd:col-span-2")}>
            <Link
              to={to}
              className="bg-card hover:bg-muted focus-visible:ring-ring flex min-w-0 flex-1 items-center gap-2.75 px-3 py-2.75 outline-none focus-visible:ring-2 focus-visible:ring-inset sm:px-4 sm:py-3.25"
            >
              <Icon aria-hidden="true" className="text-muted-fg size-4.25 flex-none" />
              <span className="min-w-0 flex-1 leading-[1.4]">
                <span className="text-ui block font-semibold">{label}</span>
                <span className="text-muted-fg text-meta block">{hint}</span>
              </span>
              {across ? (
                <ChevronRight
                  aria-hidden="true"
                  className="text-muted-fg size-3.75 flex-none"
                />
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * useNextSession is the calendar's link: the class's next session by day and
 * time, opening its week. While it is read a block stands for it; when it
 * cannot be read the link still opens the calendar and names only that.
 */
function useNextSession(classId: string, enabled: boolean): ClassLink {
  const { t } = useTranslation();
  const locale = useLocale();
  const zone = useDisplayTimeZone();
  const today = wallClock(new Date(), zone).date;
  const { data, isPending, isError } = useQuery({
    ...nextSessionQuery(classId, today),
    enabled,
  });
  let to = "/teacher/calendar";
  let hint: ReactNode = t("classDetail.links.noNext");
  if (isPending) hint = <Skeleton className="my-1 h-2.5 w-32 max-w-full" />;
  else if (isError) hint = t("teacherShell.nav.calendar");
  else if (data !== null) {
    to += `?week=${isoWeekOf(wallClock(data.startsAt, zone).date)}`;
    hint = sessionLabel(data.startsAt, locale, zone);
  }
  return {
    id: "next",
    to,
    icon: CalendarDays,
    label: t("classDetail.links.next"),
    hint,
  };
}
