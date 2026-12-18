import { queryOptions, skipToken } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { components, operations } from "@/lib/api/schema";

export type FlashcardsHome = components["schemas"]["FlashcardsHome"];
export type FlashcardList = components["schemas"]["FlashcardList"];
export type StudentCourseCard = components["schemas"]["StudentCourseCard"];
export type Flashcard = components["schemas"]["Flashcard"];
export type FlashcardGrade = components["schemas"]["FlashcardGrade"];
export type FlashcardSession = components["schemas"]["FlashcardSession"];
export type Review =
  operations["reviewFlashcard"]["requestBody"]["content"]["application/json"];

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

/**
 * flashcardSessionQuery is the words of one session. It is kept apart from
 * what Learn reads and never goes stale, so a graded word does not read it
 * again under the student; a session opened anew reads it afresh.
 */
export function flashcardSessionQuery({
  listId,
  lessonId,
}: Readonly<{ listId: string | undefined; lessonId: string | undefined }>) {
  let only: { listId?: string; lessonId?: string } = {};
  if (lessonId !== undefined) only = { lessonId };
  else if (listId !== undefined) only = { listId };
  return queryOptions({
    queryKey: ["flashcard-session", only] as const,
    queryFn: ({ signal }) =>
      api("get", "/app/flashcards/session", {
        query: only,
        signal,
      }),
    staleTime: Infinity,
    gcTime: 0,
  });
}

/**
 * sendReview posts one grade. The request outlives the page, since the last
 * one goes as the page is hidden or left, and may be sent again: its
 * `reviewId` makes the second one change nothing.
 */
export function sendReview(review: Review) {
  return api("post", "/app/flashcards/reviews", { body: review, keepalive: true });
}

const MEDIA_FRESH_MS = 9 * 60_000;

/** mediaUrlQuery is the signed address of a recording, read again before its ten minutes are up. */
export function mediaUrlQuery(assetId: string | null) {
  return queryOptions({
    queryKey: ["media-url", assetId] as const,
    queryFn:
      assetId === null
        ? skipToken
        : ({ signal }) =>
            api("get", "/app/media/{assetId}/url", { path: { assetId }, signal }),
    staleTime: MEDIA_FRESH_MS,
    gcTime: MEDIA_FRESH_MS,
  });
}
