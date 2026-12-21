import { queryOptions, skipToken } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { components, operations } from "@/lib/api/schema";

export type FlashcardsHome = components["schemas"]["FlashcardsHome"];
export type FlashcardList = components["schemas"]["FlashcardList"];
export type StudentCourseCard = components["schemas"]["StudentCourseCard"];
export type StudentCourse = components["schemas"]["StudentCourse"];
export type StudentCourseUnit = components["schemas"]["StudentCourseUnit"];
export type StudentCourseLesson = components["schemas"]["StudentCourseLesson"];
export type StudentLesson = components["schemas"]["StudentLesson"];
export type LessonKind = components["schemas"]["LessonKind"];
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
 * studentCourseQuery is one course with its units and lessons. A lesson may
 * have opened since, so the page reads it afresh each time it opens.
 */
export function studentCourseQuery(id: string) {
  return queryOptions({
    queryKey: [LEARN_QUERY_ROOT, "course", id] as const,
    queryFn: ({ signal }) => api("get", "/app/courses/{id}", { path: { id }, signal }),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

/**
 * studentLessonQuery is one open lesson, read as studentCourseQuery is: a test
 * handed in or words practised elsewhere finish it.
 */
export function studentLessonQuery(id: string) {
  return queryOptions({
    queryKey: [LEARN_QUERY_ROOT, "lesson", id] as const,
    queryFn: ({ signal }) => api("get", "/app/lessons/{id}", { path: { id }, signal }),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

/** completeLesson marks a reading, a video or a recording as done. */
export function completeLesson(id: string) {
  return api("post", "/app/lessons/{id}/complete", { path: { id } });
}

/** mediaLink mints the signed address of one of a lesson's files, good for ten minutes. */
export function mediaLink(assetId: string, signal?: AbortSignal) {
  return api("get", "/app/media/{assetId}/url", {
    path: { assetId },
    ...(signal === undefined ? {} : { signal }),
  });
}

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

/** MEDIA_FRESH_MS is how long a signed address is taken to work: nine of its ten minutes. */
export const MEDIA_FRESH_MS = 9 * 60_000;

/** FileLink mints the signed address of one of a lesson's files, good for ten minutes. */
export type FileLink = (
  assetId: string,
  signal?: AbortSignal,
) => Promise<Readonly<{ url: string; expiresAt: string }>>;

/**
 * mediaUrlQuery is the signed address of a recording or a video, read again
 * before its ten minutes are up. Coming back online does not read it again: a
 * new address would start what is playing from the beginning.
 */
export function mediaUrlQuery(assetId: string | null, link: FileLink = mediaLink) {
  return queryOptions({
    queryKey: ["media-url", assetId] as const,
    queryFn: assetId === null ? skipToken : ({ signal }) => link(assetId, signal),
    refetchOnReconnect: false,
    staleTime: MEDIA_FRESH_MS,
    gcTime: MEDIA_FRESH_MS,
  });
}
