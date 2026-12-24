import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { EmptyState, LoadError } from "@/components/shared/ListState";
import { Button } from "@/components/ui/button";
import { itemsOn, studentWeekQuery } from "@/features/calendar/studentWeek";
import { myClassesQuery } from "@/features/classes/api";
import { JoinDialog } from "@/features/join/components/JoinDialog";
import { flashcardsQuery } from "@/features/learn/api";
import { PracticeCard } from "@/features/learn/components/PracticeCard";
import { hasWords } from "@/features/learn/practice";
import type { Locale } from "@/lib/i18n";
import {
  appDaysUntil,
  clockTime,
  dayMonth,
  formatTime,
  weekdayName,
  useDisplayTimeZone,
} from "@/lib/i18n/datetime";
import { modules } from "@/app/modules";
import { useMinute } from "@/hooks/useTick";
import { wallClock } from "@/lib/i18n/schedule";
import { useAuthStore } from "@/stores/auth";
import { listMyAssignments } from "../api";
import { ComingUp } from "../components/ComingUp";
import { HomeSkeleton } from "../components/HomeSkeleton";
import { RecentResults } from "../components/RecentResults";
import { ResumeCard } from "../components/ResumeCard";
import { TodaySection } from "../components/TodaySection";
import { greetingPeriod, homeView, RECENT_RESULTS, type HomeSub } from "../studentHome";
import { givenName } from "../studentTime";

function subLine(sub: HomeSub, now: Date, locale: Locale, t: TFunction): string | null {
  switch (sub.kind) {
    case "live":
      return t("student.home.subLive", { time: clockTime(sub.closes, now, locale) });
    case "classes": {
      const classes = t("student.home.classesToday", { count: sub.classes });
      if (sub.tests === 0) return t("student.home.subClasses", { classes });
      return t("student.home.subClassesDue", {
        classes,
        tests: t("student.home.testsToday", { count: sub.tests }),
      });
    }
    case "dueToday":
      return t("student.dueToday", { count: sub.count });
    case "next": {
      const days = appDaysUntil(sub.moment, now);
      if (days <= 0)
        return t("student.home.subNextToday", {
          title: sub.title,
          time: formatTime(sub.moment),
        });
      return t("student.home.subNext", {
        title: sub.title,
        when: days < 7 ? weekdayName(sub.moment, locale) : dayMonth(sub.moment, locale),
      });
    }
    case "nothing":
      return t("student.home.subNothing");
    case "none":
      return null;
  }
}

/**
 * StudentHomePage is the student's Home, as the design deck draws it: a
 * greeting for the time of day, one sentence about what is next, the attempt
 * in progress, today's classes and closing papers, the papers still to do,
 * today's words and the latest results. The papers are derived from the
 * assignment lists the shell's badge also reads, and from the clock: the page
 * repaints each minute, so a tab left open does not keep yesterday's greeting
 * and pills. A list that has loaded stays on screen
 * when a later refetch fails. Until Grades ships, every result is listed, not
 * the deck's three: Home is then the only screen that links to one. A student
 * in no class is offered the Join dialog.
 *
 * Today comes from the student's week (T-R11.21). The page waits for its first
 * answer, so the section does not push the others down; a week that cannot be
 * read leaves the section out, and Home says nothing about it.
 *
 * The practice card is there for a student with words to learn, once the
 * lists have answered; Learn is the page that says when the words did not
 * load. It stands above the results, or beside them where there is room.
 */
export default function StudentHomePage() {
  const zone = useDisplayTimeZone();
  const { t, i18n } = useTranslation();
  const locale = i18n.language as Locale;
  const user = useAuthStore((s) => s.user);
  const assignments = useQuery({
    queryKey: ["my-assignments"],
    queryFn: ({ signal }) => listMyAssignments(signal),
  });
  const classes = useQuery(myClassesQuery);
  const flashcards = useQuery({ ...flashcardsQuery, enabled: modules.learn });
  const week = useQuery({ ...studentWeekQuery(null), enabled: modules.schedule });
  const [joining, setJoining] = useState(false);
  useMinute(true);
  const now = new Date();
  const today =
    week.data === undefined ? [] : itemsOn(week.data, wallClock(now, zone).date);
  const waiting = assignments.isPending || (week.isLoading && week.failureCount === 0);
  const view =
    waiting || assignments.data === undefined
      ? null
      : homeView(assignments.data, now, today);
  const line = view === null ? null : subLine(view.sub, now, locale, t);
  const nothing = view?.sub.kind === "none";
  const results =
    view?.results.slice(0, modules.grades ? RECENT_RESULTS : undefined) ?? [];
  const words =
    !waiting && flashcards.data !== undefined && hasWords(flashcards.data)
      ? flashcards.data
      : null;

  return (
    <div className="mx-auto flex w-full max-w-240 flex-col gap-6">
      <div>
        <h1 className="text-stat min-[768px]:text-h1-student font-semibold tracking-[-0.02em]">
          {t(`student.home.greeting.${greetingPeriod(now)}`, {
            name: givenName(user?.displayName ?? user?.fullName ?? ""),
          })}
        </h1>
        {line !== null && (
          <p className="text-muted-fg text-body mt-1 leading-normal">{line}</p>
        )}
      </div>
      {waiting && <HomeSkeleton />}
      {view === null && !waiting && (
        <LoadError error={assignments.error} onRetry={() => void assignments.refetch()}>
          {t("student.loadFailed")}
        </LoadError>
      )}
      {nothing && classes.isPending && <HomeSkeleton />}
      {nothing && classes.data?.items.length === 0 && (
        <EmptyState
          action={
            <Button onClick={() => setJoining(true)}>{t("student.joinClass")}</Button>
          }
        >
          {t("student.noClasses")}
        </EmptyState>
      )}
      {nothing && !classes.isPending && classes.data?.items.length !== 0 && (
        <EmptyState hint={t("student.noAssignmentsHint")}>
          {t("student.noAssignments")}
        </EmptyState>
      )}
      {view !== null && view.resume !== null && (
        <ResumeCard key={view.resume.id} card={view.resume} />
      )}
      {view !== null && view.today.length > 0 && <TodaySection items={view.today} />}
      {view !== null && view.rows.length > 0 && <ComingUp rows={view.rows} now={now} />}
      {words !== null && results.length > 0 && (
        <div className="grid items-start gap-5.5 @min-[820px]/student:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="min-w-0 @min-[820px]/student:order-last">
            <PracticeCard home={words} />
          </div>
          <RecentResults results={results} />
        </div>
      )}
      {words !== null && results.length === 0 && (
        <div className="min-[768px]:max-w-100">
          <PracticeCard home={words} />
        </div>
      )}
      {words === null && results.length > 0 && <RecentResults results={results} />}
      <JoinDialog open={joining} onOpenChange={setJoining} />
    </div>
  );
}
