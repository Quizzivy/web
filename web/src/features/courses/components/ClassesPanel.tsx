import { useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { Callout } from "@/components/shared/Callout";
import { Pager } from "@/components/shared/data/Pager";
import { SearchInput, TOOLBAR_SEARCH } from "@/components/shared/SearchInput";
import { Segmented } from "@/components/ui/segmented";
import { useCan } from "@/features/auth/permissions";
import {
  ClassActs,
  ClassBar,
  ClassesFailed,
  NoClasses,
  TakeAwayDialog,
} from "@/features/learning/components/ClassPanelParts";
import { ClassesSkeleton } from "@/features/learning/components/ClassesSkeleton";
import {
  ClassesTable,
  type AssignedClass,
  type ClassAct,
} from "@/features/learning/components/ClassesTable";
import { ClassSettingsDialog } from "@/features/learning/components/ClassSettingsDialog";
import {
  ClassStudents,
  type ClassStudent,
} from "@/features/learning/components/ClassStudents";
import {
  ClassSummary,
  type SummaryFigure,
} from "@/features/learning/components/ClassSummary";
import { formatPercent } from "@/features/learning/figures";
import { useOpensMessages } from "@/features/messages/entry";
import { trimmed, useDebouncedInput } from "@/hooks/useDebouncedInput";
import { useListFilters } from "@/hooks/useListFilters";
import { usePage, usePageSize } from "@/hooks/usePage";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { wallClock } from "@/lib/i18n/schedule";
import { useLocale } from "@/lib/i18n/useLocale";
import { notify } from "@/lib/toast";
import {
  courseProgressQuery,
  courseStudentsQuery,
  refreshCourse,
  removeCourseClass,
  updateCourseClass,
  type Course,
  type CourseClass,
  type CourseProgress,
  type CourseStudent,
} from "../api";
import { publishPlan } from "../lessons";
import { paceLine, shortDay, unitsOut } from "../pace";
import { PaceFields } from "./PaceFields";
import { ATTENTION } from "./ProgressAside";

function rowOf(one: CourseClass, t: TFunction): AssignedClass {
  const need = one.needAttention ?? 0;
  return {
    id: one.class.id,
    name: one.class.name,
    archived: one.archived,
    settings: paceLine(one, t),
    figures:
      one.students === null
        ? null
        : {
            students: one.students,
            percent: one.averageCompletion,
            attention:
              need === 0 ? null : t("courses.classTab.needLook", { count: need }),
          },
  };
}

/**
 * ClassesPanel is the tab "Classes and progress" of a course: the reader's
 * classes that have it, then the students of the one pressed, which the
 * address names (`?class=`). With one class the tab opens on its students.
 * Without `people.students.read` it stays at the classes and their settings,
 * and without `teaching.assignments.write` nothing here changes a class. A
 * draft course says it has to be published first.
 */
export function ClassesPanel({
  course,
  classes,
  onAssign,
}: Readonly<{
  course: Course;
  classes: UseQueryResult<{ items: CourseClass[] }>;
  onAssign: () => void;
}>) {
  const { t } = useTranslation();
  const assigns = useCan("teaching.assignments.write");
  const items = classes.data?.items;
  if (items === undefined)
    return classes.isError ? (
      <ClassesFailed onRetry={() => void classes.refetch()} />
    ) : (
      <ClassesSkeleton />
    );
  if (items.length > 0)
    return <Classes course={course} items={items} assigns={assigns} />;
  const draft = course.status === "draft";
  return (
    <NoClasses
      hint={t(draft ? "courses.classTab.noneDraft" : "courses.classTab.none")}
      resting={draft}
      onAssign={assigns ? onAssign : undefined}
    />
  );
}

type Act = (
  act: ClassAct,
  one: CourseClass,
  opener: RefObject<HTMLElement | null>,
) => void;

function Classes({
  course,
  items,
  assigns,
}: Readonly<{
  course: Course;
  items: readonly CourseClass[];
  assigns: boolean;
}>) {
  const { t } = useTranslation();
  const readsStudents = useCan("people.students.read");
  const [params, setParams] = useSearchParams();
  const [asking, setAsking] = useState<ClassAct | null>(null);
  const [acted, setActed] = useState<CourseClass | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const act: Act = (next, one, trigger) => {
    opener.current = trigger.current;
    setActed(one);
    setAsking(next);
  };
  const asked = items.find((one) => one.class.id === params.get("class"));
  const only = items.length === 1 ? items[0] : undefined;
  const shown = readsStudents ? (asked ?? only) : undefined;
  const kept: Record<string, string> =
    params.get("show") === ATTENTION ? { show: ATTENTION } : {};
  const classAt = (id: string) => ({ tab: "classes", class: id, ...kept });

  const actOnRow = (
    next: ClassAct,
    row: AssignedClass,
    trigger: RefObject<HTMLElement | null>,
  ) => {
    const one = items.find((item) => item.class.id === row.id);
    if (one !== undefined) act(next, one, trigger);
  };
  const hrefOf = (row: AssignedClass) =>
    `?${new URLSearchParams(classAt(row.id)).toString()}`;

  return (
    <>
      {shown === undefined ? (
        <ClassesTable
          label={t("learning.classes.tab")}
          percentHeader={t("courses.classTab.done")}
          rows={items.map((one) => rowOf(one, t))}
          rowHref={readsStudents ? hrefOf : undefined}
          onAct={assigns ? actOnRow : undefined}
        />
      ) : (
        <ClassView
          key={shown.class.id}
          course={course}
          one={shown}
          classes={items}
          onPick={(id) => setParams(classAt(id))}
          onAct={assigns ? act : undefined}
        />
      )}
      {acted === null ? null : (
        <ClassDialogs
          key={`dialogs-${acted.class.id}`}
          course={course}
          one={acted}
          asking={asking}
          returnFocus={opener}
          onClose={() => setAsking(null)}
          onTaken={() => setParams({ tab: "classes" }, { replace: true })}
        />
      )}
    </>
  );
}

function ClassDialogs({
  course,
  one,
  asking,
  returnFocus,
  onClose,
  onTaken,
}: Readonly<{
  course: Course;
  one: CourseClass;
  asking: ClassAct | null;
  returnFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
  onTaken: () => void;
}>) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { id, name } = one.class;
  return (
    <>
      <ClassSettingsDialog
        open={asking === "edit"}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        className={name}
        returnFocus={returnFocus}
        initial={{ startsOn: one.startsOn, pace: one.pace }}
        fields={(value, change) => (
          <PaceFields value={value} units={unitsOut(course)} onChange={change} />
        )}
        note={t("courses.assign.opened")}
        onSave={(value) => updateCourseClass(course.id, id, value)}
        onSaved={() => {
          onClose();
          notify.success(t("learning.settings.saved", { name }));
          void refreshCourse(client, course.id);
        }}
      />
      <TakeAwayDialog
        open={asking === "remove"}
        name={name}
        description={
          one.students === null
            ? t("courses.assign.removePlain")
            : t("courses.assign.remove", { count: one.students })
        }
        returnFocus={returnFocus}
        onTake={() => removeCourseClass(course.id, id)}
        onTaken={() => {
          onTaken();
          void refreshCourse(client, course.id);
        }}
        onClose={onClose}
      />
    </>
  );
}

function statusOf(row: CourseStudent, t: TFunction): string {
  if (row.reason === null) return t("courses.classTab.onTrack");
  if (row.reason === "not_started") return t("courses.classTab.reason.not_started");
  return row.reason === "stuck"
    ? t("courses.classTab.reason.stuck", { count: row.days ?? 0 })
    : t("courses.classTab.reason.behind_pace", { count: row.unitsBehind ?? 1 });
}

function studentOf(row: CourseStudent, t: TFunction): ClassStudent {
  const lesson = row.lesson?.name;
  return {
    id: row.student.id,
    name: row.student.name,
    done: row.done,
    total: row.total,
    detail: lesson ?? "—",
    status: statusOf(row, t),
    warn: row.reason !== null,
    calm: row.reason === null,
    brief: null,
    note:
      lesson === undefined ? undefined : t("courses.classTab.nowAt", { title: lesson }),
  };
}

function figuresOf(
  one: CourseClass,
  progress: CourseProgress | undefined,
  lessons: number,
  t: TFunction,
  locale: string,
): readonly SummaryFigure[] {
  const students = one.students ?? 0;
  const need = one.needAttention ?? 0;
  const average = one.averageCompletion;
  const unit = progress?.currentUnitForMost ?? null;
  return [
    {
      label: t("courses.classTab.attention"),
      value: String(need),
      note: t("courses.classTab.ofStudents", { count: students }),
      warn: need > 0,
    },
    {
      label: t("courses.classTab.doneAverage"),
      value:
        average === null
          ? "—"
          : t("learning.classes.of", {
              part: Math.round((average * lessons) / 100),
              whole: lessons,
            }),
      note: average === null ? undefined : formatPercent(average, locale),
    },
    {
      label: t("courses.classTab.most"),
      value: unit === null ? "—" : t("courses.unit.named", { n: unit.no }),
      note: unit?.title,
    },
  ];
}

function ClassView({
  course,
  one,
  classes,
  onPick,
  onAct,
}: Readonly<{
  course: Course;
  one: CourseClass;
  classes: readonly CourseClass[];
  onPick: (id: string) => void;
  onAct?: Act | undefined;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const zone = useDisplayTimeZone();
  const [today] = useState(() => wallClock(new Date(), zone).date);
  const future = one.startsOn > today;
  const progress = useQuery({
    ...courseProgressQuery(course.id, one.class.id),
    enabled: !future && !one.archived,
  });
  const lessons = publishPlan(course).published;
  const summary = (figures: readonly SummaryFigure[]): ReactNode => (
    <ClassSummary
      figures={figures}
      settings={paceLine(one, t)}
      action={
        onAct === undefined ? undefined : (
          <ClassActs
            archived={one.archived}
            only={classes.length === 1}
            onAct={(next, opener) => onAct(next, one, opener)}
          />
        )
      }
    />
  );
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ClassBar one={one} classes={classes} onPick={onPick} />
      {future ? (
        <>
          <Callout>
            {t("courses.classTab.future", { date: shortDay(one.startsOn) })}
          </Callout>
          {summary([
            { label: t("courses.classTab.students"), value: String(one.students ?? 0) },
            { label: t("courses.classTab.doneAverage"), value: "—" },
          ])}
        </>
      ) : (
        <>
          {summary(figuresOf(one, progress.data, lessons, t, locale))}
          <Students course={course} one={one} />
        </>
      )}
    </div>
  );
}

function nobodyKey(q: string, narrowed: boolean): string {
  if (q !== "") return "learning.students.noMatch";
  return narrowed ? "courses.classTab.allFine" : "learning.students.empty";
}

function Students({ course, one }: Readonly<{ course: Course; one: CourseClass }>) {
  const { t } = useTranslation();
  const messages = useOpensMessages();
  const { params, setFilter } = useListFilters();
  const attention = params.get("show") === ATTENTION;
  const query = params.get("q") ?? "";
  const [typed, setTyped] = useDebouncedInput(
    query,
    (value) => setFilter("q", value),
    trimmed,
  );
  const q = query.trim();
  const [limit] = usePageSize();
  const [page] = usePage(JSON.stringify({ q, attention, limit }));
  const students = useQuery({
    ...courseStudentsQuery(course.id, one.class.id, { q, attention, page, limit }),
    placeholderData: keepPreviousData,
  });
  const headers = useMemo(
    () => ({
      done: t("courses.classTab.done"),
      detail: t("courses.classTab.now"),
      status: t("courses.classTab.status"),
    }),
    [t],
  );
  const total = one.students ?? 0;
  const data = students.data;

  const table = () => {
    if (data !== undefined)
      return (
        <ClassStudents
          label={one.class.name}
          headers={headers}
          rows={data.items.map((row) => studentOf(row, t))}
          messages={messages}
          empty={t(nobodyKey(q, attention && total > 0))}
          footer={
            <Pager
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              noun={(count) => t("learning.students.noun", { count })}
            />
          }
        />
      );
    return students.isError ? (
      <ClassesFailed onRetry={() => void students.refetch()} />
    ) : (
      <ClassesSkeleton />
    );
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <Segmented
          label={t("learning.students.which")}
          value={attention ? ATTENTION : "all"}
          options={[
            { value: "all", label: t("learning.students.all"), count: total },
            {
              value: ATTENTION,
              label: t("courses.classTab.attention"),
              count: one.needAttention ?? 0,
            },
          ]}
          onChange={(next) => setFilter("show", next === ATTENTION ? next : "")}
        />
        <SearchInput
          className={TOOLBAR_SEARCH}
          placeholder={t("learning.students.search")}
          value={typed}
          onChange={setTyped}
        />
      </div>
      {table()}
    </>
  );
}
