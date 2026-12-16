import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type StudentGrades = components["schemas"]["StudentGrades"];
export type StudentGradeItem = components["schemas"]["StudentGradeItem"];
export type QuestionSkill = components["schemas"]["QuestionSkill"];

/** How many results a page of Grades holds, and "Xem thêm" adds. */
const PAGE = 20;

/** The order the skill tiles follow, after the average (DG-97). */
export const SKILL_ORDER: readonly QuestionSkill[] = [
  "grammar",
  "vocabulary",
  "reading",
  "listening",
  "writing",
  "speaking",
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * classParam reads the address's `?class=`. A value that is not an id is
 * ignored, so the page shows every class rather than the server's 400.
 */
export function classParam(value: string | null): string | null {
  return value !== null && UUID.test(value) ? value : null;
}

/** getStudentGrades reads one page of the caller's own results, newest first. */
export function getStudentGrades(
  classId: string | null,
  before: string | undefined,
  signal?: AbortSignal,
) {
  const query: { classId?: string; before?: string; limit: number } = { limit: PAGE };
  if (classId !== null) query.classId = classId;
  if (before !== undefined) query.before = before;
  return api("get", "/app/grades", signal ? { query, signal } : { query });
}

/**
 * useStudentGrades is Grades' read for one class, or all of them: the first
 * page carries the classes, the average and the skills, and each later page
 * only more results, asked for with the last page's `nextBefore` and never a
 * cursor already loaded. Nothing polls it; it is read again when the window
 * regains focus. While another class is on its way the last one stays on
 * show, so the tabs do not blink.
 */
export function useStudentGrades(classId: string | null) {
  const query = useInfiniteQuery({
    queryKey: ["student-grades", classId ?? "all"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => getStudentGrades(classId, pageParam, signal),
    getNextPageParam: (last, _pages, _lastParam, pageParams) =>
      last.nextBefore === null || pageParams.includes(last.nextBefore)
        ? undefined
        : last.nextBefore,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
  });
  const first = query.data?.pages[0];
  return {
    summary: first,
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    hasMore: query.hasNextPage,
    loadMore: () => {
      if (query.hasNextPage) void query.fetchNextPage({ cancelRefetch: false });
    },
    loadingMore: query.isFetchingNextPage,
    switching: query.isPlaceholderData,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
