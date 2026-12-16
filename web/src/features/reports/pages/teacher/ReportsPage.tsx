import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCan } from "@/features/auth/permissions";
import { calendarQuery, termOn } from "@/features/calendar/api";
import { addDays } from "@/features/calendar/week";
import { fetchClass, fetchClasses } from "@/features/classes/api";
import { NewClassDialog } from "@/features/classes/components/NewClassDialog";
import { useOpensMessages } from "@/features/messages/entry";
import { PageHead } from "@/layouts/shell/PageHead";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { wallClock } from "@/lib/i18n/schedule";
import { cn } from "@/lib/utils";
import {
  classParam,
  DEFAULT_RANGE,
  isGone,
  isNoCurrentTerm,
  rangeParam,
  reportQuery,
  weeksOf,
  type ReportRange,
  type TeacherReport,
} from "../../api";
import { ClassMenu } from "../../components/ClassMenu";
import type { ShownClass } from "@/features/classes/components/ClassSwitcher";
import { RangeMenu } from "../../components/RangeMenu";
import { KpiSkeleton, ReportKpis } from "../../components/ReportKpis";
import { SkillBars, SkillSkeleton } from "../../components/SkillBars";
import { WatchList, WatchSkeleton } from "../../components/WatchList";
import { ChartSkeleton, WeeklyAverageChart } from "../../components/WeeklyAverageChart";

const FRAME = "bg-card shadow-card min-w-0 rounded-xl border";
const PAGE = "flex w-full min-w-0 flex-col gap-4";

type SetParams = ReturnType<typeof useSearchParams>[1];

/**
 * ReportsPage is the teacher's Reports (T-R9.8): four figures, the weekly
 * average, the skills and the students to check in with, over one class or
 * all of them and a range. The class picker under the title (web issue 208)
 * and the range menu in the heading write the address, and the address
 * drives the read (DG-70). One read fills every card, so they wait in their
 * own shapes together and fail together, with one sentence and "Thử lại"
 * where they were (Q2); the heading, the picker and the menu stay. A class the caller
 * cannot report on, or "This term" while no term is running, falls back to
 * every class and the default range. A teacher with no class reads how to
 * make one.
 */
export default function ReportsPage() {
  const { t } = useTranslation();
  const zone = useDisplayTimeZone();
  const [params, setParams] = useSearchParams();
  const classId = classParam(params.get("class"));
  const range = rangeParam(params.get("range"));
  const [today] = useState(() => wallClock(new Date(), zone).date);
  const classes = useQuery({
    queryKey: ["teacher-classes", "picker", { limit: 100 }],
    queryFn: ({ signal }) => fetchClasses({ limit: 100 }, signal),
    staleTime: 60_000,
  });
  const outside =
    classId !== null &&
    classes.isSuccess &&
    !classes.data.items.some((klass) => klass.id === classId);
  const addressed = useQuery({
    queryKey: ["teacher-class", classId],
    queryFn: ({ signal }) => fetchClass(classId ?? "", signal),
    enabled: outside,
    staleTime: 60_000,
  });
  const calendar = useQuery(calendarQuery(today, addDays(today, 1)));
  const report = useQuery(reportQuery(classId, range));
  const canMessage = useOpensMessages();
  const [termRefused, setTermRefused] = useState(false);

  const term =
    calendar.data === undefined ? undefined : termOn(calendar.data.terms, today);
  const gone = classId !== null && isGone(report.error);
  const refused = range === "term" && isNoCurrentTerm(report.error);
  if (refused && !termRefused) setTermRefused(true);
  const termOff = termRefused || (calendar.isSuccess && term === undefined);
  useFallback(gone, refused, setParams);

  const title = t("teacherShell.nav.reports");
  if (classes.isSuccess && classes.data.total === 0) return <NoClasses title={title} />;

  const ownClasses = classes.data?.items ?? [];
  const shown = shownClass(ownClasses, classId, classes.isSuccess, addressed.data);
  const scope = scopeOf(t, ownClasses, classId, shown);
  const write = (key: "class" | "range", value: string | null) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === null) next.delete(key);
      else next.set(key, value);
      return next;
    });

  return (
    <div className={PAGE}>
      <PageHead
        title={title}
        description={subLine(t, scope, weeksOf(range), term?.name)}
        actions={
          <RangeMenu
            value={range}
            termOff={termOff}
            onChange={(next: ReportRange) =>
              write("range", next === DEFAULT_RANGE ? null : next)
            }
          />
        }
      />
      {shown === undefined ? null : (
        <ClassMenu
          classes={ownClasses}
          shown={shown}
          onChange={(next) => write("class", next)}
        />
      )}
      {report.isError && !gone && !refused ? (
        <Notice
          alert
          message={t("reports.failed")}
          action={
            <Button
              variant="outline"
              className="shadow-card max-[767px]:h-10"
              onClick={() => void report.refetch()}
            >
              <RotateCw aria-hidden="true" />
              {t("common.retry")}
            </Button>
          }
        />
      ) : (
        <Cards
          report={report.data}
          range={range}
          canMessage={canMessage}
          busy={report.isPlaceholderData}
        />
      )}
    </div>
  );
}

/**
 * useFallback takes out of the address a class the caller cannot report on
 * (404) and "This term" while no term is running (422 NO_CURRENT_TERM), so
 * the page reads every class and the default range instead.
 */
function useFallback(gone: boolean, refused: boolean, setParams: SetParams) {
  useEffect(() => {
    if (!gone && !refused) return;
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (gone) next.delete("class");
        if (refused) next.delete("range");
        return next;
      },
      { replace: true },
    );
  }, [gone, refused, setParams]);
}

/**
 * shownClass is the class the report is on, for the menu: null for every
 * class, one of the caller's classes, or a class opened by its address that
 * is not among them (an archived one), read on its own. Undefined while
 * that is not known yet.
 */
function shownClass(
  own: readonly { id: string; name: string }[],
  classId: string | null,
  ready: boolean,
  addressed: { id: string; name: string; archivedAt: string | null } | undefined,
): ShownClass | null | undefined {
  if (classId === null) return null;
  const mine = own.find((klass) => klass.id === classId);
  if (mine !== undefined) return { id: mine.id, name: mine.name, archived: false };
  if (!ready || addressed === undefined) return undefined;
  return {
    id: addressed.id,
    name: addressed.name,
    archived: addressed.archivedAt !== null,
  };
}

/**
 * scopeOf names what the report is over: the class shown, "All classes", or
 * with one class that class, since the two are the same report. Null while
 * the class's name is unknown.
 */
function scopeOf(
  t: TFunction,
  own: readonly { name: string }[],
  classId: string | null,
  shown: ShownClass | null | undefined,
): string | null {
  if (shown !== null && shown !== undefined) return shown.name;
  if (classId !== null) return null;
  return own.length === 1 ? own[0]!.name : t("reports.allClasses");
}

/**
 * subLine is the line under the title: "{class or All classes} · last
 * {weeks}", or "{class} · {term}". None while the class's name is unknown.
 */
function subLine(
  t: TFunction,
  scope: string | null,
  weeks: number | null,
  term: string | undefined,
): string | undefined {
  if (scope === null) return undefined;
  if (weeks !== null) return t("reports.sub", { scope, weeks });
  return t("reports.subTerm", { scope, term: term ?? t("reports.thisTerm") });
}

/** NoClasses is the page of a teacher with no class: how to make one. */
function NoClasses({ title }: Readonly<{ title: string }>) {
  const { t } = useTranslation();
  const canWrite = useCan("teaching.classes.write");
  const [creating, setCreating] = useState(false);
  const newButton = useRef<HTMLButtonElement>(null);
  return (
    <div className={PAGE}>
      <PageHead title={title} />
      <Notice
        message={t("reports.noClasses")}
        action={
          canWrite ? (
            <Button
              ref={newButton}
              variant="outline"
              className="shadow-card max-[767px]:h-10"
              onClick={() => setCreating(true)}
            >
              <Plus aria-hidden="true" />
              {t("classes.new")}
            </Button>
          ) : null
        }
      />
      {canWrite ? (
        <NewClassDialog
          open={creating}
          onOpenChange={setCreating}
          returnFocus={newButton}
        />
      ) : null}
    </div>
  );
}

/**
 * Cards are the report's cards, filled from `report`, or each waiting in its
 * own shape, titled, while there is none yet.
 */
function Cards({
  report,
  range,
  canMessage,
  busy,
}: Readonly<{
  report: TeacherReport | undefined;
  range: ReportRange;
  canMessage: boolean;
  busy: boolean;
}>) {
  const { t } = useTranslation();
  const waiting = report === undefined;
  return (
    <div
      className="flex min-w-0 flex-col gap-4"
      aria-busy={waiting || busy}
      {...(waiting ? { role: "status", "aria-label": t("common.loading") } : {})}
    >
      {report === undefined ? (
        <KpiSkeleton />
      ) : (
        <ReportKpis report={report} range={range} />
      )}
      <div className="flex flex-wrap gap-3">
        <section
          aria-labelledby="reports-chart"
          className={cn(FRAME, "flex-[2_1_460px] p-4.5")}
        >
          <h2 id="reports-chart" className="text-md font-semibold">
            {t("reports.chartTitle")}
          </h2>
          <CardBody
            skeleton={<ChartSkeleton />}
            empty={report?.weekly.every((week) => week.average === null)}
          >
            {report && <WeeklyAverageChart weeks={report.weekly} />}
          </CardBody>
        </section>
        <section
          aria-labelledby="reports-skills"
          className={cn(FRAME, "flex-[1_1_300px] p-4.5")}
        >
          <h2 id="reports-skills" className="text-md mb-3.5 font-semibold">
            {t("reports.skillTitle")}
          </h2>
          <CardBody skeleton={<SkillSkeleton />} empty={report?.skills.length === 0}>
            {report && <SkillBars skills={report.skills} />}
          </CardBody>
        </section>
      </div>
      <section aria-labelledby="reports-watch" className={cn(FRAME, "overflow-hidden")}>
        <h2
          id="reports-watch"
          className="text-md px-3.5 pt-4 pb-3 font-semibold min-[768px]:px-4.5"
        >
          {t("reports.watchTitle")}
        </h2>
        {report === undefined ? (
          <WatchSkeleton />
        ) : (
          <WatchList rows={report.watchList} canMessage={canMessage} />
        )}
      </section>
    </div>
  );
}

/**
 * CardBody is a card's content: its skeleton while the report is on its
 * way (`empty` undefined), the range's sentence when it has nothing to
 * show, else `children`.
 */
function CardBody({
  skeleton,
  empty,
  children,
}: Readonly<{ skeleton: ReactNode; empty: boolean | undefined; children: ReactNode }>) {
  const { t } = useTranslation();
  if (empty === undefined) return <>{skeleton}</>;
  if (!empty) return <>{children}</>;
  return (
    <div className="flex justify-center px-3 py-6.5">
      <p className="text-muted-fg text-ui max-w-[40ch] text-center text-pretty">
        {t("reports.noResults")}
      </p>
    </div>
  );
}

/** Notice is a sentence in the cards' place, with what to do about it. */
function Notice({
  message,
  action,
  alert = false,
}: Readonly<{ message: string; action: ReactNode; alert?: boolean }>) {
  return (
    <div
      role={alert ? "alert" : undefined}
      className="bg-card flex flex-col items-center gap-3 rounded-xl border border-dashed px-4.5 py-11 text-center"
    >
      <p className="text-muted-fg text-ui max-w-[46ch] text-pretty">{message}</p>
      {action}
    </div>
  );
}
