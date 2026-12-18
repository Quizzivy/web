import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type FlashcardsHome = components["schemas"]["FlashcardsHome"];
export type FlashcardList = components["schemas"]["FlashcardList"];
export type StudentCourseCard = components["schemas"]["StudentCourseCard"];

/**
 * LEARN_QUERY_ROOT opens the key of every read of the student's learning, so a
 * graded word or a finished lesson marks all of them stale at once.
 */
export const LEARN_QUERY_ROOT = "learn";

/**
 * flashcardsQuery is what the student has to practise: today's words, the next
 * day with some, their lists and the week. It is read again when the window
 * regains focus, and never on a timer.
 */
export const flashcardsQuery = queryOptions({
  queryKey: [LEARN_QUERY_ROOT, "flashcards"] as const,
  queryFn: ({ signal }) => api("get", "/app/flashcards", { signal }),
  refetchOnWindowFocus: true,
});

/** studentCoursesQuery is the student's courses, read again as flashcardsQuery is. */
export const studentCoursesQuery = queryOptions({
  queryKey: [LEARN_QUERY_ROOT, "courses"] as const,
  queryFn: async ({ signal }) => (await api("get", "/app/courses", { signal })).items,
  refetchOnWindowFocus: true,
});
