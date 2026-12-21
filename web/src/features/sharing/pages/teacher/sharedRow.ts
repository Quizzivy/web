import type { SharedWithMeItem } from "../../api";

/** SharedRow is one grant of Shared with me, keyed by its share for the table. */
export type SharedRow = SharedWithMeItem & { readonly id: string };

/** RowAct is what a row's buttons ask the page to confirm. */
export type RowAct = "copy" | "remove";

const PAGE: Record<SharedWithMeItem["kind"], (id: string) => string> = {
  test: (id) => `/teacher/tests/${id}/edit`,
  question_set: (id) => `/teacher/question-bank/sets/${id}`,
  word_list: (id) => `/teacher/vocabulary/${id}`,
  course: (id) => `/teacher/courses/${id}`,
};

/**
 * openHref is where Open, and the row's name, lead: a test's builder (read-only
 * for Can use, T-R7.18), or the page of a question set (T-R7.19), a word list
 * or a course (R10).
 */
export function openHref(item: Pick<SharedWithMeItem, "kind" | "resourceId">): string {
  return PAGE[item.kind](item.resourceId);
}
