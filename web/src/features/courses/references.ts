import { listTests } from "@/features/tests/api";
import { WORD_LISTS_KEY } from "@/features/vocabulary/api";
import type { PagedResult } from "@/hooks/useLazyList";
import { api } from "@/lib/api/client";

const PAGE = 20;

/** LISTS_KEY and TESTS_KEY head the pages read here, under the keys a change to a list or a test refreshes. */
export const LISTS_KEY = [...WORD_LISTS_KEY, "lesson"] as const;
export const TESTS_KEY = ["teacher-tests", "lesson"] as const;

/** Reference is a word list or a test a lesson may point at, and how many words or questions it holds. */
export type Reference = Readonly<{ id: string; name: string; count: number }>;

/** readLists reads a page of the caller's own word lists as a lesson may point at them, the last changed first. */
export async function readLists(
  q: string,
  page: number,
  signal: AbortSignal,
): Promise<PagedResult<Reference>> {
  const lists = await api("get", "/teacher/word-lists", {
    query: { ...(q === "" ? {} : { q }), page, limit: PAGE },
    signal,
  });
  return {
    ...lists,
    items: lists.items.map(({ id, name, wordCount }) => ({
      id,
      name,
      count: wordCount,
    })),
  };
}

/** readTests reads a page of the caller's own published tests as a lesson may point at them. */
export async function readTests(
  q: string,
  page: number,
  signal: AbortSignal,
): Promise<PagedResult<Reference>> {
  const tests = await listTests({ q, page, limit: PAGE, status: "published" }, signal);
  return {
    ...tests,
    items: tests.items.map(({ id, title, questionCount }) => ({
      id,
      name: title,
      count: questionCount,
    })),
  };
}
