import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { api, uploadFile } from "@/lib/api/client";
import type { components, operations } from "@/lib/api/schema";

/** WordListSummary is a card on Vocabulary. */
export type WordListSummary = components["schemas"]["WordListSummary"];

/** WordList is a list as its own page reads it, without its words. */
export type WordList = components["schemas"]["WordList"];

/** WordRow is a word with how it is going with the caller's classes. */
export type WordRow = components["schemas"]["WordRow"];

/** WordBand is where a word stands with the students: not started, learning, hard or mastered. */
export type WordBand = components["schemas"]["WordBand"];

/** WordListStats is the progress card's figures. */
export type WordListStats = components["schemas"]["WordListStats"];

/** PartOfSpeech is one of the five parts a word may be. */
export type PartOfSpeech = components["schemas"]["PartOfSpeech"];

/** WordListLevel is a list's CEFR level. */
export type WordListLevel = components["schemas"]["QuestionLevel"];

/** WordImportResult is what an import did, or what its preview says it would do. */
export type WordImportResult = components["schemas"]["WordImportResult"];

/** WordImportRow is one row of an import and what became of it. */
export type WordImportRow = components["schemas"]["WordImportRow"];

/** WordBulkResult counts the words a bulk action reached and names the ones it did not. */
export type WordBulkResult = components["schemas"]["WordBulkResult"];

/** WordListClass is one of the caller's classes that has a list, with its own settings. */
export type WordListClass = components["schemas"]["WordListClass"];

/** WordListStudent is how one student of a class stands with a list. */
export type WordListStudent = components["schemas"]["WordListStudent"];

/** PracticeSettings is how a class practises a list: new words a day, and the reminder. */
export type PracticeSettings = Pick<WordListClass, "newWordsPerDay" | "dailyReminder">;

type JsonBody<O extends keyof operations> = operations[O] extends {
  requestBody: { content: { "application/json": infer B } };
}
  ? B
  : never;

/** WordListCreate is the body of createWordList. */
export type WordListCreate = JsonBody<"createWordList">;

/** WordListUpdate is the body of updateWordList. */
export type WordListUpdate = JsonBody<"updateWordList">;

/** WordCreate is the body of addWord. */
export type WordCreate = JsonBody<"addWord">;

/** WordUpdate is the body of updateWord. */
export type WordUpdate = JsonBody<"updateWord">;

/** WordBulkAction is the body of bulkWords. */
export type WordBulkAction = JsonBody<"bulkWords">;

/** LISTS_PAGE is how many cards Vocabulary shows on a page. */
export const LISTS_PAGE = 24;

/** WORD_LISTS_KEY heads the pages of the caller's own lists. */
export const WORD_LISTS_KEY = ["word-lists"] as const;

/** wordListKey heads everything read about one list. */
export function wordListKey(id: string) {
  return ["word-list", id] as const;
}

/** wordListDetailsKey is the list itself: its name, level, size and access. */
export function wordListDetailsKey(id: string) {
  return [...wordListKey(id), "details"] as const;
}

/** ListWordsParams narrows a list's words: a search, a band, a page. */
export type ListWordsParams = Readonly<{
  q: string;
  band: WordBand | null;
  page: number;
  limit: number;
}>;

/** wordListsQuery reads a page of the caller's own lists, by name search. */
export function wordListsQuery(params: Readonly<{ q: string; page: number }>) {
  return queryOptions({
    queryKey: [...WORD_LISTS_KEY, params],
    queryFn: ({ signal }) =>
      api("get", "/teacher/word-lists", {
        query: {
          ...(params.q === "" ? {} : { q: params.q }),
          page: params.page,
          limit: LISTS_PAGE,
        },
        signal,
      }),
  });
}

/** wordListQuery reads one list the caller owns or was given. */
export function wordListQuery(id: string) {
  return queryOptions({
    queryKey: wordListDetailsKey(id),
    queryFn: ({ signal }) =>
      api("get", "/teacher/word-lists/{id}", { path: { id }, signal }),
  });
}

/** wordsQuery reads a page of a list's words. */
export function wordsQuery(id: string, params: ListWordsParams) {
  return queryOptions({
    queryKey: [...wordListKey(id), "words", params],
    queryFn: ({ signal }) =>
      api("get", "/teacher/word-lists/{id}/words", {
        path: { id },
        query: {
          ...(params.q === "" ? {} : { q: params.q }),
          ...(params.band === null ? {} : { band: params.band }),
          page: params.page,
          limit: params.limit,
        },
        signal,
      }),
  });
}

/** wordListStatsQuery reads how a list is going with the caller's classes, or with one of them. */
export function wordListStatsQuery(id: string, classId?: string) {
  return queryOptions({
    queryKey: [...wordListKey(id), "stats", classId ?? null],
    queryFn: ({ signal }) =>
      api("get", "/teacher/word-lists/{id}/stats", {
        path: { id },
        query: classId === undefined ? {} : { classId },
        signal,
      }),
  });
}

/** wordListClassesQuery reads the caller's classes that have a list, by name, archived ones last. */
export function wordListClassesQuery(id: string) {
  return queryOptions({
    queryKey: [...wordListKey(id), "classes"],
    queryFn: ({ signal }) =>
      api("get", "/teacher/word-lists/{id}/classes", { path: { id }, signal }),
  });
}

/** ClassStudentsParams narrows a class's students by name or to the ones who have not practised this week, and names a page. */
export type ClassStudentsParams = Readonly<{
  q: string;
  idle: boolean;
  page: number;
  limit: number;
}>;

/** classStudentsQuery reads a page of how one class's students stand with a list, the longest silence first. */
export function classStudentsQuery(
  id: string,
  classId: string,
  params: ClassStudentsParams,
) {
  return queryOptions({
    queryKey: [...wordListKey(id), "students", classId, params],
    queryFn: ({ signal }) =>
      api("get", "/teacher/word-lists/{id}/classes/{classId}/students", {
        path: { id, classId },
        query: {
          ...(params.q === "" ? {} : { q: params.q }),
          ...(params.idle ? { practised: false } : {}),
          page: params.page,
          limit: params.limit,
        },
        signal,
      }),
  });
}

/** moveTargetsQuery reads the caller's lists a word may move to, the most recently changed hundred. */
export function moveTargetsQuery() {
  return queryOptions({
    queryKey: [...WORD_LISTS_KEY, "targets"],
    queryFn: ({ signal }) =>
      api("get", "/teacher/word-lists", { query: { page: 1, limit: 100 }, signal }),
  });
}

/** createWordList makes an empty list. */
export function createWordList(body: WordListCreate) {
  return api("post", "/teacher/word-lists", { body });
}

/** updateWordList renames a list or sets its level. */
export function updateWordList(id: string, body: WordListUpdate) {
  return api("patch", "/teacher/word-lists/{id}", { path: { id }, body });
}

/** deleteWordList deletes a list no class and no lesson has; otherwise it answers 409. */
export function deleteWordList(id: string) {
  return api("delete", "/teacher/word-lists/{id}", { path: { id } });
}

/** copyWordList makes the caller's own copy of a list they may open. */
export function copyWordList(id: string) {
  return api("post", "/teacher/word-lists/{id}/copy", { path: { id } });
}

/** ASSIGN_MAX is how many classes one assignment call takes. */
export const ASSIGN_MAX = 50;

/**
 * addWordListClasses gives a list to more classes, which start with
 * `settings`. A class that has the list keeps its own and no other class
 * changes, so a long choice goes in calls of at most ASSIGN_MAX.
 */
export async function addWordListClasses(
  id: string,
  classIds: readonly string[],
  settings: PracticeSettings,
): Promise<void> {
  for (let from = 0; from < classIds.length; from += ASSIGN_MAX)
    await api("post", "/teacher/word-lists/{id}/classes", {
      path: { id },
      body: { ...settings, classIds: classIds.slice(from, from + ASSIGN_MAX) },
    });
}

/** updateWordListClass changes how one class practises a list. */
export function updateWordListClass(
  id: string,
  classId: string,
  settings: PracticeSettings,
) {
  return api("patch", "/teacher/word-lists/{id}/classes/{classId}", {
    path: { id, classId },
    body: settings,
  });
}

/** removeWordListClass takes a list away from one class; its students keep what they know of the words. */
export function removeWordListClass(id: string, classId: string) {
  return api("delete", "/teacher/word-lists/{id}/classes/{classId}", {
    path: { id, classId },
  });
}

/** addWord adds one word to the end of a list; a word it has already answers 409. */
export function addWord(listId: string, body: WordCreate) {
  return api("post", "/teacher/word-lists/{id}/words", { path: { id: listId }, body });
}

/** updateWord changes a word of a list the caller may edit. */
export function updateWord(id: string, body: WordUpdate) {
  return api("patch", "/teacher/words/{id}", { path: { id }, body });
}

/** BULK_MAX is how many words one bulk call takes. */
export const BULK_MAX = 200;

/** bulkWords moves, resets or deletes words of one list, in calls of at most BULK_MAX, and answers them as one. */
export async function bulkWords(
  listId: string,
  { wordIds, ...action }: WordBulkAction,
): Promise<WordBulkResult> {
  const result: WordBulkResult = { done: 0, failed: [] };
  for (let from = 0; from < wordIds.length; from += BULK_MAX) {
    const part = await api("post", "/teacher/word-lists/{id}/words/bulk", {
      path: { id: listId },
      body: { ...action, wordIds: wordIds.slice(from, from + BULK_MAX) },
    });
    result.done += part.done;
    result.failed.push(...part.failed);
  }
  return result;
}

/** WordSource is where imported words come from: pasted lines, or a file that may open with a header. */
export type WordSource =
  | Readonly<{ kind: "text"; text: string }>
  | Readonly<{ kind: "file"; file: File; firstRowIsHeader: boolean }>;

/** ImportTarget is the list an import adds to, or the new one it makes. */
export type ImportTarget =
  | Readonly<{ listId: string }>
  | Readonly<{ name: string; level: WordListLevel | null }>;

/**
 * importWords sends words to a list, or makes one of them. With `preview` the
 * server answers what it would do and writes nothing.
 */
export function importWords(
  target: ImportTarget,
  source: WordSource,
  preview: boolean,
): Promise<WordImportResult> {
  const fields: Record<string, string> = {
    preview: String(preview),
    firstRowIsHeader: String(source.kind === "file" && source.firstRowIsHeader),
  };
  let path = "/teacher/word-lists/import";
  if ("listId" in target)
    path = `/teacher/word-lists/${encodeURIComponent(target.listId)}/import`;
  else {
    fields["name"] = target.name;
    if (target.level !== null) fields["level"] = target.level;
  }
  if (source.kind === "text") fields["text"] = source.text;
  return uploadFile<WordImportResult>(
    path,
    source.kind === "file" ? source.file : null,
    { fields },
  );
}

/** refreshWordList reads again everything shown about one list, and the cards that count its words. */
export async function refreshWordList(client: QueryClient, id: string) {
  await Promise.all([
    client.invalidateQueries({ queryKey: wordListKey(id) }),
    client.invalidateQueries({ queryKey: WORD_LISTS_KEY }),
  ]);
}
