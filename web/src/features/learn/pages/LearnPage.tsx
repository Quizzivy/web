import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import { EmptyState } from "@/components/shared/ListState";
import { HOME_LIST } from "@/features/assignments/components/homeStyles";
import { flashcardsQuery, studentCoursesQuery } from "../api";
import { CourseCard } from "../components/CourseCard";
import { FinishedCourses } from "../components/FinishedCourses";
import { LearnSkeleton } from "../components/LearnSkeleton";
import { LoadFailed } from "../components/LoadFailed";
import { TodayCard } from "../components/TodayCard";
import { WordListRow } from "../components/WordListRow";
import { hasWords } from "../practice";

function Section({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-2.5">
      <h2 id={heading} className="text-md font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * LearnPage is the student's Learn (T-R10.15, the approved R10 page): a root
 * destination at most 960px wide, on one page with no tab. Today's words come
 * first, then the courses, with the finished ones folded into one row, then
 * the word lists. A part the student has nothing in is not there, and with
 * neither a course nor a list one sentence says who adds them.
 *
 * The heading is there at once; the two reads show together, and one that
 * fails before the page has anything leaves one sentence and "Thử lại".
 * Nothing polls: both are read again when the window regains focus.
 */
export default function LearnPage() {
  const { t } = useTranslation();
  const flashcards = useQuery(flashcardsQuery);
  const courses = useQuery(studentCoursesQuery);

  let body: ReactNode;
  if (flashcards.data !== undefined && courses.data !== undefined) {
    const { lists } = flashcards.data;
    const finished = courses.data.filter(
      (course) => course.total > 0 && course.done === course.total,
    );
    const going = courses.data.filter((course) => !finished.includes(course));
    body =
      lists.length === 0 && courses.data.length === 0 ? (
        <EmptyState icon={BookOpen} hint={t("student.learn.emptyHint")}>
          {t("student.learn.empty")}
        </EmptyState>
      ) : (
        <>
          {hasWords(flashcards.data) && <TodayCard home={flashcards.data} />}
          {courses.data.length > 0 && (
            <Section title={t("student.learn.courses")}>
              <ul className="flex flex-col gap-2.5">
                {going.map((course) => (
                  <CourseCard key={course.id} course={course} />
                ))}
                {finished.length > 0 && <FinishedCourses courses={finished} />}
              </ul>
            </Section>
          )}
          {lists.length > 0 && (
            <Section title={t("student.learn.lists")}>
              <ul className={HOME_LIST}>
                {lists.map((list) => (
                  <WordListRow key={`${list.class.id}.${list.id}`} list={list} />
                ))}
              </ul>
            </Section>
          )}
        </>
      );
  } else if (flashcards.isError || courses.isError) {
    const retry = () => {
      for (const read of [flashcards, courses]) if (read.isError) void read.refetch();
    };
    body = <LoadFailed onRetry={retry}>{t("student.learn.failed")}</LoadFailed>;
  } else body = <LearnSkeleton />;

  return (
    <div className="mx-auto flex w-full max-w-240 flex-col gap-5.5">
      <div>
        <h1 className="text-stat min-[768px]:text-h1-student font-semibold tracking-[-0.02em]">
          {t("student.shell.learn")}
        </h1>
        <p className="text-muted-fg mt-0.75 text-base text-pretty">
          {t("student.learn.lead")}
        </p>
      </div>
      {body}
    </div>
  );
}
