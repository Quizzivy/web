import { useMemo, useRef, useState, type RefObject } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { ArrowLeft, CloudOff, RotateCw, UserMinus, Users } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/ListState";
import { Pager } from "@/components/shared/data/Pager";
import { SearchInput, TOOLBAR_SEARCH } from "@/components/shared/SearchInput";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { useCan } from "@/features/auth/permissions";
import { ClassSwitcher } from "@/features/classes/components/ClassSwitcher";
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
import { ClassSummary } from "@/features/learning/components/ClassSummary";
import { useOpensMessages } from "@/features/messages/entry";
import { trimmed, useDebouncedInput } from "@/hooks/useDebouncedInput";
import { useListFilters } from "@/hooks/useListFilters";
import { usePage, usePageSize } from "@/hooks/usePage";
import { ApiError } from "@/lib/api/errors";
import { useLocale } from "@/lib/i18n/useLocale";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { wallClock } from "@/lib/i18n/schedule";
import { notify } from "@/lib/toast";
import {
  classStudentsQuery,
  refreshWordList,
  removeWordListClass,
  updateWordListClass,
  wordListStatsQuery,
  type WordList,
  type WordListClass,
  type WordListStudent,
} from "../api";
import { formatPercent } from "@/features/learning/figures";
import { daysSilent, silence } from "../words";
import { PracticeFields } from "./PracticeFields";
import { ClassesSkeleton } from "./Skeletons";

const PANEL_BUTTON = "shadow-card h-9 max-[767px]:h-10";

const SILENT_FROM = 4;

function settingsLine(one: WordListClass, t: TFunction): string {
  return t(
    one.dailyReminder ? "vocabulary.classTab.remind" : "vocabulary.classTab.noRemind",
    { count: one.newWordsPerDay },
  );
}

function notPractised(one: WordListClass): number {
  return Math.max(0, (one.students ?? 0) - (one.practisedThisWeek ?? 0));
}

function rowOf(one: WordListClass, t: TFunction): AssignedClass {
  const idle = notPractised(one);
  return {
    id: one.class.id,
    name: one.class.name,
    archived: one.archived,
    settings: settingsLine(one, t),
    figures:
      one.students === null
        ? null
        : {
            students: one.students,
            percent: one.knownPercent,
            attention:
              idle === 0
                ? null
                : t("vocabulary.classTab.notPractised", { count: idle }),
          },
  };
}

function Failed({ onRetry }: Readonly<{ onRetry: () => void }>) {
  const { t } = useTranslation();
  return (
    <div role="alert">
      <EmptyState
        icon={CloudOff}
        hint={t("learning.classes.failedHint")}
        action={
          <Button variant="outline" className={PANEL_BUTTON} onClick={onRetry}>
            <RotateCw aria-hidden="true" />
            {t("common.retry")}
          </Button>
        }
      >
        {t("learning.classes.failed")}
      </EmptyState>
    </div>
  );
}

/**
 * ClassesPanel is the tab "Classes and progress" of a word list: the reader's
 * classes that have it, then the students of the one pressed, which the
 * address names (`?class=`). With one class the tab opens on its students,
 * and "Take away" stands beside "Edit" since there is no row to hold it.
 * Without `people.students.read` it stays at the classes and their settings,
 * and without `teaching.assignments.write` nothing here changes a class.
 */
export function ClassesPanel({
  list,
  classes,
  onAssign,
}: Readonly<{
  list: WordList;
  classes: UseQueryResult<{ items: WordListClass[] }>;
  onAssign: () => void;
}>) {
  const { t } = useTranslation();
  const assigns = useCan("teaching.assignments.write");
  const items = classes.data?.items;
  if (items === undefined)
    return classes.isError ? (
      <Failed onRetry={() => void classes.refetch()} />
    ) : (
      <ClassesSkeleton />
    );
  if (items.length > 0) return <Classes list={list} items={items} assigns={assigns} />;
  return (
    <EmptyState
      icon={Users}
      hint={t("vocabulary.classTab.none")}
      action={
        assigns ? (
          <Button variant="outline" className={PANEL_BUTTON} onClick={onAssign}>
            <Users aria-hidden="true" />
            {t("learning.assign.open")}
          </Button>
        ) : undefined
      }
    >
      {t("learning.classes.none")}
    </EmptyState>
  );
}

type Act = (
  act: ClassAct,
  one: WordListClass,
  trigger: RefObject<HTMLElement | null>,
) => void;

function Classes({
  list,
  items,
  assigns,
}: Readonly<{
  list: WordList;
  items: readonly WordListClass[];
  assigns: boolean;
}>) {
  const { t } = useTranslation();
  const readsStudents = useCan("people.students.read");
  const [params, setParams] = useSearchParams();
  const [asking, setAsking] = useState<ClassAct | null>(null);
  const [acted, setActed] = useState<WordListClass | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const act: Act = (next, one, trigger) => {
    opener.current = trigger.current;
    setActed(one);
    setAsking(next);
  };
  const asked = items.find((one) => one.class.id === params.get("class"));
  const only = items.length === 1 ? items[0] : undefined;
  const shown = readsStudents ? (asked ?? only) : undefined;

  return (
    <>
      {shown === undefined ? (
        <ClassesTable
          label={t("learning.classes.tab")}
          percentHeader={t("vocabulary.classTab.known")}
          rows={items.map((one) => rowOf(one, t))}
          rowHref={
            readsStudents
              ? (row) => `?tab=classes&class=${encodeURIComponent(row.id)}`
              : undefined
          }
          onAct={
            assigns
              ? (next, row, trigger) => {
                  const one = items.find((item) => item.class.id === row.id);
                  if (one !== undefined) act(next, one, trigger);
                }
              : undefined
          }
        />
      ) : (
        <ClassView
          key={shown.class.id}
          list={list}
          one={shown}
          classes={items}
          onPick={(id) => setParams({ tab: "classes", class: id })}
          onAct={assigns ? act : undefined}
        />
      )}
      {acted === null ? null : (
        <ClassDialogs
          key={acted.class.id}
          list={list}
          one={acted}
          asking={asking}
          returnFocus={opener}
          onClose={() => setAsking(null)}
          onRemoved={() => setParams({ tab: "classes" }, { replace: true })}
        />
      )}
    </>
  );
}

function ClassDialogs({
  list,
  one,
  asking,
  returnFocus,
  onClose,
  onRemoved,
}: Readonly<{
  list: WordList;
  one: WordListClass;
  asking: ClassAct | null;
  returnFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
  onRemoved: () => void;
}>) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const { id, name } = one.class;
  const remove = useMutation({
    mutationFn: () => removeWordListClass(list.id, id),
    onSuccess: () => {
      onClose();
      notify.success(t("learning.classes.removed", { name }));
      onRemoved();
      void refreshWordList(client, list.id);
    },
  });
  const refusal =
    remove.error instanceof ApiError ? remove.error.message : t("common.actionFailed");
  return (
    <>
      <ClassSettingsDialog
        open={asking === "edit"}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
        className={name}
        returnFocus={returnFocus}
        initial={{
          newWordsPerDay: one.newWordsPerDay,
          dailyReminder: one.dailyReminder,
        }}
        fields={(value, change) => (
          <PracticeFields value={value} words={list.wordCount} onChange={change} />
        )}
        onSave={(value) => updateWordListClass(list.id, id, value)}
        onSaved={() => {
          onClose();
          notify.success(t("learning.settings.saved", { name }));
          void refreshWordList(client, list.id);
        }}
      />
      <ConfirmDialog
        open={asking === "remove"}
        onOpenChange={(next) => {
          if (next || remove.isPending) return;
          remove.reset();
          onClose();
        }}
        icon={UserMinus}
        title={t("learning.classes.removeTitle", { name })}
        description={
          one.students === null
            ? t("vocabulary.assign.removePlain")
            : t("vocabulary.assign.remove", { count: one.students })
        }
        confirmLabel={t("learning.classes.remove")}
        destructive
        pending={remove.isPending}
        error={remove.isError ? refusal : null}
        returnFocus={returnFocus}
        onConfirm={() => remove.mutate()}
      />
    </>
  );
}

function studentOf(
  row: WordListStudent,
  total: number,
  today: string,
  t: TFunction,
): ClassStudent {
  const days = daysSilent(row.lastPractisedOn, today);
  const last = silence(days, t);
  return {
    id: row.student.id,
    name: row.student.name,
    done: row.wordsKnown,
    total,
    detail: t("vocabulary.classTab.metWords", { count: row.wordsMet }),
    status: last,
    warn: days === null || days >= SILENT_FROM,
    brief:
      days === null
        ? null
        : t("vocabulary.classTab.brief", { count: row.wordsMet, day: last }),
  };
}

function nobodyKey(q: string, idle: boolean): string {
  if (q !== "") return "learning.students.noMatch";
  return idle ? "vocabulary.classTab.allPractised" : "learning.students.empty";
}

function ClassView({
  list,
  one,
  classes,
  onPick,
  onAct,
}: Readonly<{
  list: WordList;
  one: WordListClass;
  classes: readonly WordListClass[];
  onPick: (id: string) => void;
  onAct?: Act | undefined;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const zone = useDisplayTimeZone();
  const messages = useOpensMessages();
  const { params, setFilter } = useListFilters();
  const edit = useRef<HTMLButtonElement>(null);
  const take = useRef<HTMLButtonElement>(null);
  const [today] = useState(() => wallClock(new Date(), zone).date);
  const idle = params.get("show") === "idle";
  const query = params.get("q") ?? "";
  const [typed, setTyped] = useDebouncedInput(
    query,
    (value) => setFilter("q", value),
    trimmed,
  );
  const q = query.trim();
  const [limit] = usePageSize();
  const [page] = usePage(JSON.stringify({ q, idle, limit }));
  const students = useQuery({
    ...classStudentsQuery(list.id, one.class.id, { q, idle, page, limit }),
    placeholderData: keepPreviousData,
  });
  const stats = useQuery(wordListStatsQuery(list.id, one.class.id));
  const headers = useMemo(
    () => ({
      done: t("vocabulary.classTab.known"),
      detail: t("vocabulary.classTab.met"),
      status: t("vocabulary.classTab.last"),
    }),
    [t],
  );

  const total = one.students ?? 0;
  const silent = notPractised(one);
  const known = one.knownPercent;
  const live = classes.filter((other) => !other.archived).map((other) => other.class);
  const data = students.data;
  const hardest = stats.data?.hardestWord ?? null;
  const nobody = nobodyKey(q, idle && total > 0);

  const table = () => {
    if (data !== undefined)
      return (
        <ClassStudents
          label={one.class.name}
          headers={headers}
          rows={data.items.map((row) => studentOf(row, list.wordCount, today, t))}
          messages={messages}
          empty={t(nobody)}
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
      <Failed onRetry={() => void students.refetch()} />
    ) : (
      <ClassesSkeleton />
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        {classes.length > 1 ? (
          <Link
            to="?tab=classes"
            className="text-muted-fg hover:text-fg text-ui inline-flex h-9 items-center gap-1.5 max-[767px]:h-10"
          >
            <ArrowLeft aria-hidden="true" className="size-3.75 flex-none" />
            {t("learning.classes.all")}
          </Link>
        ) : null}
        <ClassSwitcher
          label={t("learning.classes.pick")}
          classes={live}
          shown={{ ...one.class, archived: one.archived }}
          onChange={(id) => {
            if (id !== null) onPick(id);
          }}
        />
      </div>
      <ClassSummary
        figures={[
          {
            label: t("vocabulary.classTab.practised"),
            value: t("vocabulary.classTab.of", {
              part: one.practisedThisWeek ?? 0,
              whole: total,
            }),
            note:
              silent === 0
                ? undefined
                : t("vocabulary.classTab.haveNot", { count: silent }),
            warn: silent > 0,
          },
          {
            label: t("vocabulary.classTab.knownAverage"),
            value:
              known === null
                ? "—"
                : t("vocabulary.classTab.of", {
                    part: Math.round((known * list.wordCount) / 100),
                    whole: list.wordCount,
                  }),
            note: known === null ? undefined : formatPercent(known, locale),
          },
          {
            label: t("vocabulary.classTab.hardest"),
            value: hardest?.term ?? "—",
            note:
              hardest === null
                ? undefined
                : t("vocabulary.classTab.forgottenBy", { count: hardest.forgottenBy }),
          },
        ]}
        settings={settingsLine(one, t)}
        action={
          onAct === undefined ? undefined : (
            <span className="flex gap-2">
              {one.archived ? null : (
                <Button
                  ref={edit}
                  variant="outline"
                  className="shadow-card h-8.5 px-3"
                  onClick={() => onAct("edit", one, edit)}
                >
                  {t("learning.settings.edit")}
                </Button>
              )}
              {classes.length > 1 ? null : (
                <Button
                  ref={take}
                  variant="outline"
                  className="shadow-card h-8.5 px-3"
                  onClick={() => onAct("remove", one, take)}
                >
                  {t("learning.classes.remove")}
                </Button>
              )}
            </span>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-2.5">
        <Segmented
          label={t("learning.students.which")}
          value={idle ? "idle" : "all"}
          options={[
            { value: "all", label: t("learning.students.all"), count: total },
            { value: "idle", label: t("vocabulary.classTab.idle"), count: silent },
          ]}
          onChange={(next) => setFilter("show", next === "idle" ? next : "")}
        />
        <SearchInput
          className={TOOLBAR_SEARCH}
          placeholder={t("learning.students.search")}
          value={typed}
          onChange={setTyped}
        />
      </div>
      {table()}
    </div>
  );
}
