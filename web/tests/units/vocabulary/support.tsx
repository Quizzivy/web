import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { http, HttpResponse } from "msw";
import { Toaster } from "@/components/ui/sonner";
import VocabularyPage from "@/features/vocabulary/pages/teacher/VocabularyPage";
import WordListPage from "@/features/vocabulary/pages/teacher/WordListPage";
import type { components } from "@/lib/api/schema";
import { useAuthStore } from "@/stores/auth";
import { contentWidth } from "@tests/support/contentWidth";
import { contractJson } from "@tests/support/contractResponse";
import { teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import "@/lib/i18n";

type Schemas = components["schemas"];
type WordList = Schemas["WordList"];
type WordListSummary = Schemas["WordListSummary"];
type WordRow = Schemas["WordRow"];
type WordListClass = Schemas["WordListClass"];
type WordListStudent = Schemas["WordListStudent"];
type ClassListItem = Schemas["ClassListItem"];
type ImportResult = Schemas["WordImportResult"];

export const BASE = "http://localhost:8080";
export const LIST_ID = "018f0000-0000-7000-8000-0000000007a1";
export const OTHER_LIST_ID = "018f0000-0000-7000-8000-0000000007a2";
export const ME = { id: teacherUser.id, name: teacherUser.fullName };
export const DUC = {
  id: "018f0000-0000-7000-8000-000000000101",
  name: "Phan Minh Đức",
};
const REQUEST_ID = "019535d9-3df7-79fb-b466-fa907fa17f9e";

/** listSummary is a card of `listWordLists`. */
export function listSummary(overrides: Partial<WordListSummary> = {}): WordListSummary {
  return {
    id: LIST_ID,
    name: "Travel · Unit 4",
    level: "a2",
    wordCount: 32,
    classes: [{ id: "018f0000-0000-7000-8000-0000000000c1", name: "TOEIC 600" }],
    masteredPercent: 58,
    access: "owner",
    owner: ME,
    sharedWith: 0,
    updatedAt: "2026-12-17T03:00:00Z",
    ...overrides,
  };
}

/** wordList is a `getWordList` answer: the signed-in teacher's own unless `overrides` say whose. */
export function wordList(overrides: Partial<WordList> = {}): WordList {
  return {
    id: LIST_ID,
    name: "Travel · Unit 4",
    level: "a2",
    description: null,
    wordCount: 3,
    access: "owner",
    owner: ME,
    sharedWith: 0,
    createdAt: "2026-12-01T03:00:00Z",
    updatedAt: "2026-12-17T03:00:00Z",
    ...overrides,
  };
}

/** wordRow is a row of `listWords`. */
export function wordRow(
  n: number,
  term: string,
  overrides: Partial<WordRow> = {},
): WordRow {
  return {
    id: `018f0000-0000-7000-8000-00000000080${n}`,
    term,
    partOfSpeech: "noun",
    meaning: `nghĩa ${n}`,
    example: `Example ${n}.`,
    audioAssetId: null,
    audio: null,
    knownPercent: 80,
    band: "mastered",
    ...overrides,
  };
}

/** listClass is a class of the caller's that has the list. */
export function listClass(
  n: number,
  name: string,
  overrides: Partial<WordListClass> = {},
): WordListClass {
  return {
    class: { id: `018f0000-0000-7000-8000-0000000000c${n}`, name },
    archived: false,
    newWordsPerDay: 10,
    dailyReminder: true,
    students: 18,
    practisedThisWeek: 14,
    knownPercent: 61,
    ...overrides,
  };
}

/** classItem is a class of the teacher's own, as the class picker reads it. */
export function classItem(n: number, name: string, studentCount = 18): ClassListItem {
  return {
    id: `018f0000-0000-7000-8000-0000000000c${n}`,
    name,
    schedule: { slots: [], label: null },
    studentCount,
    openAssignmentCount: 0,
    selfJoinEnabled: true,
    archivedAt: null,
    joinCode: null,
    averageScore: null,
    createdAt: "2026-12-01T03:00:00Z",
  };
}

/** listStudent is a student of a class that has the list, last heard from on `last`. */
export function listStudent(
  n: number,
  name: string,
  last: string | null,
  overrides: Partial<WordListStudent> = {},
): WordListStudent {
  return {
    student: { id: `018f0000-0000-7000-8000-0000000000d${n}`, name },
    wordsMet: last === null ? 0 : 12,
    wordsKnown: last === null ? 0 : 2,
    lastPractisedOn: last,
    practisedThisWeek: false,
    ...overrides,
  };
}

/** refused is the contract's error body for `code`. */
export function refused(code: string, details?: Record<string, unknown>) {
  return {
    error: {
      code,
      message: `The server says ${code}.`,
      requestId: REQUEST_ID,
      ...(details === undefined ? {} : { details }),
    },
  };
}

type Refusal = Readonly<{ status: number; body: ReturnType<typeof refused> }>;
type Sent = Readonly<{ path: string; fields: Record<string, string>; file: boolean }>;

/** What the server holds and what it was asked. */
export const vocab = {
  lists: [] as WordListSummary[],
  list: wordList(),
  words: [] as WordRow[],
  classes: [] as WordListClass[],
  stats: null as Schemas["WordListStats"] | null,
  importResult: null as ImportResult | null,
  importRefusal: null as Refusal | null,
  addRefusal: null as Refusal | null,
  deleteRefusal: null as Refusal | null,
  bulkFailed: [] as Schemas["WordBulkResult"]["failed"],
  mine: [] as ClassListItem[],
  students: [] as WordListStudent[],
  classesStatus: 200,
  assignRefusal: null as Refusal | null,
  assigned: [] as unknown[],
  settled: [] as unknown[],
  taken: [] as string[],
  studentsAsked: [] as string[],
  listStatus: 200,
  wordsStatus: 200,
  statsAsked: 0,
  asked: [] as string[],
  listsAsked: [] as string[],
  created: [] as unknown[],
  updated: [] as unknown[],
  added: [] as unknown[],
  changed: [] as unknown[],
  bulk: [] as unknown[],
  imports: [] as Sent[],
  deleted: 0,
  copied: 0,
};

const FRESH = { ...vocab };

function answer(path: string, method: string, refusal: Refusal) {
  return contractJson(
    path as "/teacher/word-lists",
    method as "get",
    refusal.status as 200,
    refusal.body as never,
  );
}

function wordOf(row: WordRow): Schemas["Word"] {
  return {
    id: row.id,
    term: row.term,
    partOfSpeech: row.partOfSpeech,
    meaning: row.meaning,
    example: row.example,
    audioAssetId: row.audioAssetId,
    audio: row.audio,
  };
}

function fields(request: Request): Promise<Sent> {
  const path = new URL(request.url).pathname;
  const boundary = request.headers.get("content-type")?.split("boundary=")[1] ?? "";
  return request.text().then((raw) => {
    const sent: Record<string, string> = {};
    let file = false;
    for (const part of raw.split(`--${boundary}`)) {
      const name = /name="([^"]+)"/.exec(part)?.[1];
      if (name === undefined) continue;
      if (part.includes('filename="')) file = true;
      else sent[name] = part.slice(part.indexOf("\r\n\r\n") + 4).split("\r\n")[0]!;
    }
    return { path, fields: sent, file };
  });
}

/** serveVocabulary answers the word-list operations from `vocab`, reset to one list of three words that no class has, with the assistant off. */
export function serveVocabulary() {
  Object.assign(vocab, FRESH, {
    lists: [listSummary()],
    list: wordList(),
    words: [wordRow(1, "departure"), wordRow(2, "fare"), wordRow(3, "get on")],
    classes: [],
    mine: [],
    students: [],
    assigned: [],
    settled: [],
    taken: [],
    studentsAsked: [],
    bulkFailed: [],
    asked: [],
    listsAsked: [],
    created: [],
    updated: [],
    added: [],
    changed: [],
    bulk: [],
    imports: [],
  });
  const readImport = async (
    request: Request,
    path: "/teacher/word-lists/import" | "/teacher/word-lists/{id}/import",
  ) => {
    vocab.imports.push(await fields(request));
    if (vocab.importRefusal !== null) return answer(path, "post", vocab.importRefusal);
    return contractJson(path, "post", 200, vocab.importResult!);
  };
  server.use(
    http.get(`${BASE}/public/status`, () =>
      contractJson("/public/status", "get", 200, { maintenance: null, ai: false }),
    ),
    http.get(`${BASE}/teacher/word-lists`, ({ request }) => {
      const url = new URL(request.url);
      vocab.listsAsked.push(url.search);
      if (vocab.listStatus !== 200) return new HttpResponse(null, { status: 500 });
      const q = url.searchParams.get("q") ?? "";
      const items = vocab.lists.filter((list) => list.name.includes(q));
      return contractJson("/teacher/word-lists", "get", 200, {
        items,
        page: 1,
        pageSize: Number(url.searchParams.get("limit") ?? 24),
        total: items.length,
      });
    }),
    http.post(`${BASE}/teacher/word-lists`, async ({ request }) => {
      const body = (await request.json()) as { name: string; level: "b1" | null };
      vocab.created.push(body);
      vocab.list = wordList({ ...body, wordCount: 0 });
      return contractJson("/teacher/word-lists", "post", 201, vocab.list);
    }),
    http.post(`${BASE}/teacher/word-lists/import`, ({ request }) =>
      readImport(request, "/teacher/word-lists/import"),
    ),
    http.get(`${BASE}/teacher/word-lists/:id`, () => {
      if (vocab.listStatus === 404)
        return answer("/teacher/word-lists/{id}", "get", {
          status: 404,
          body: refused("NOT_FOUND"),
        });
      if (vocab.listStatus !== 200) return new HttpResponse(null, { status: 500 });
      return contractJson("/teacher/word-lists/{id}", "get", 200, vocab.list);
    }),
    http.patch(`${BASE}/teacher/word-lists/:id`, async ({ request }) => {
      const body = (await request.json()) as Partial<WordList>;
      vocab.updated.push(body);
      vocab.list = { ...vocab.list, ...body };
      return contractJson("/teacher/word-lists/{id}", "patch", 200, vocab.list);
    }),
    http.delete(`${BASE}/teacher/word-lists/:id`, () => {
      if (vocab.deleteRefusal !== null)
        return answer("/teacher/word-lists/{id}", "delete", vocab.deleteRefusal);
      vocab.deleted += 1;
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${BASE}/teacher/word-lists/:id/copy`, () => {
      vocab.copied += 1;
      return contractJson(
        "/teacher/word-lists/{id}/copy",
        "post",
        201,
        wordList({ id: OTHER_LIST_ID }),
      );
    }),
    http.post(`${BASE}/teacher/word-lists/:id/import`, ({ request }) =>
      readImport(request, "/teacher/word-lists/{id}/import"),
    ),
    http.get(`${BASE}/teacher/classes`, () =>
      contractJson("/teacher/classes", "get", 200, {
        items: vocab.mine,
        page: 1,
        pageSize: 100,
        total: vocab.mine.length,
        facets: { all: vocab.mine.length, joinable: 0, archived: 0, students: 0 },
      }),
    ),
    http.get(`${BASE}/teacher/word-lists/:id/classes`, () =>
      vocab.classesStatus === 200
        ? contractJson("/teacher/word-lists/{id}/classes", "get", 200, {
            items: vocab.classes,
          })
        : new HttpResponse(null, { status: 500 }),
    ),
    http.post(`${BASE}/teacher/word-lists/:id/classes`, async ({ request }) => {
      const body = (await request.json()) as {
        classIds: string[];
        newWordsPerDay: 5 | 10 | 15 | 20;
        dailyReminder: boolean;
      };
      vocab.assigned.push(body);
      if (vocab.assignRefusal !== null)
        return answer("/teacher/word-lists/{id}/classes", "post", vocab.assignRefusal);
      const { classIds, ...settings } = body;
      const added = vocab.mine
        .filter((one) => classIds.includes(one.id))
        .map((one) => ({
          ...listClass(1, one.name, settings),
          class: { id: one.id, name: one.name },
        }));
      vocab.classes = [...vocab.classes, ...added];
      return contractJson("/teacher/word-lists/{id}/classes", "post", 200, {
        items: added,
      });
    }),
    http.patch(
      `${BASE}/teacher/word-lists/:id/classes/:classId`,
      async ({ params, request }) => {
        const body = (await request.json()) as Partial<WordListClass>;
        vocab.settled.push({ classId: params["classId"], body });
        vocab.classes = vocab.classes.map((one) =>
          one.class.id === params["classId"] ? { ...one, ...body } : one,
        );
        const changed = vocab.classes.find((one) => one.class.id === params["classId"]);
        return contractJson(
          "/teacher/word-lists/{id}/classes/{classId}",
          "patch",
          200,
          changed!,
        );
      },
    ),
    http.delete(`${BASE}/teacher/word-lists/:id/classes/:classId`, ({ params }) => {
      vocab.taken.push(String(params["classId"]));
      vocab.classes = vocab.classes.filter((one) => one.class.id !== params["classId"]);
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(
      `${BASE}/teacher/word-lists/:id/classes/:classId/students`,
      ({ request }) => {
        const url = new URL(request.url);
        vocab.studentsAsked.push(url.search);
        const q = url.searchParams.get("q") ?? "";
        const items = vocab.students.filter(
          (one) =>
            one.student.name.includes(q) &&
            (url.searchParams.get("practised") !== "false" || !one.practisedThisWeek),
        );
        return contractJson(
          "/teacher/word-lists/{id}/classes/{classId}/students",
          "get",
          200,
          {
            items,
            page: 1,
            pageSize: Number(url.searchParams.get("limit") ?? 20),
            total: items.length,
          },
        );
      },
    ),
    http.get(`${BASE}/teacher/word-lists/:id/stats`, () => {
      vocab.statsAsked += 1;
      return contractJson(
        "/teacher/word-lists/{id}/stats",
        "get",
        200,
        vocab.stats ?? {
          studentsAssigned: 34,
          studentsPractising: 19,
          masteredPercent: 58,
          wordCount: 32,
          bands: { mastered: 16, learning: 10, hard: 2, notStarted: 4 },
          hardestWord: null,
        },
      );
    }),
    http.get(`${BASE}/teacher/word-lists/:id/words`, ({ request }) => {
      const url = new URL(request.url);
      vocab.asked.push(url.search);
      if (vocab.wordsStatus !== 200) return new HttpResponse(null, { status: 500 });
      const q = url.searchParams.get("q") ?? "";
      const band = url.searchParams.get("band");
      const items = vocab.words.filter(
        (word) => word.term.includes(q) && (band === null || word.band === band),
      );
      return contractJson("/teacher/word-lists/{id}/words", "get", 200, {
        items,
        page: Number(url.searchParams.get("page") ?? 1),
        pageSize: Number(url.searchParams.get("limit") ?? 10),
        total: items.length,
      });
    }),
    http.post(`${BASE}/teacher/word-lists/:id/words`, async ({ request }) => {
      const body = (await request.json()) as Partial<WordRow>;
      vocab.added.push(body);
      if (vocab.addRefusal !== null)
        return answer("/teacher/word-lists/{id}/words", "post", vocab.addRefusal);
      const word = wordOf(wordRow(9, body.term ?? "", body));
      return contractJson("/teacher/word-lists/{id}/words", "post", 201, word);
    }),
    http.post(`${BASE}/teacher/word-lists/:id/words/bulk`, async ({ request }) => {
      const body = (await request.json()) as { wordIds: string[] };
      vocab.bulk.push(body);
      return contractJson("/teacher/word-lists/{id}/words/bulk", "post", 200, {
        done: body.wordIds.length - vocab.bulkFailed.length,
        failed: vocab.bulkFailed,
      });
    }),
    http.patch(`${BASE}/teacher/words/:id`, async ({ params, request }) => {
      const body = (await request.json()) as Partial<WordRow>;
      vocab.changed.push({ id: params["id"], body });
      const word = wordOf(wordRow(1, body.term ?? "", body));
      return contractJson("/teacher/words/{id}", "patch", 200, {
        ...word,
        id: String(params["id"]),
      });
    }),
  );
}

/** signIn signs the fixture teacher in, with `extra` permissions and without `less`. */
export function signIn({
  extra = [] as readonly string[],
  less = [] as readonly string[],
} = {}) {
  const permissions = [...teacherUser.permissions, ...extra].filter(
    (name) => !less.includes(name),
  ) as typeof teacherUser.permissions;
  useAuthStore.setState({
    user: { ...teacherUser, permissions },
    accessToken: "token",
  });
}

/** openVocabulary renders the vocabulary routes at `path`, in a content area `width` wide. */
export function openVocabulary(path: string, width = 976) {
  contentWidth(width);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/teacher/vocabulary", element: <VocabularyPage /> },
      { path: "/teacher/vocabulary/:id", element: <WordListPage /> },
    ],
    { initialEntries: [path] },
  );
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return { router, client, user: userEvent.setup() };
}

/** imported is an import's answer, every figure none unless `overrides` say. */
export function imported(overrides: Partial<ImportResult> = {}): ImportResult {
  return {
    listId: LIST_ID,
    added: 0,
    skipped: 0,
    rejected: 0,
    rows: [],
    rowsTruncated: false,
    ...overrides,
  };
}

/** importRow is one row of an import's answer. */
export function importRow(
  row: number,
  term: string,
  overrides: Partial<ImportResult["rows"][number]> = {},
): ImportResult["rows"][number] {
  return {
    row,
    term,
    partOfSpeech: "noun",
    meaning: null,
    outcome: "added",
    reason: null,
    ...overrides,
  };
}

/** LIST_PATH is the fixture list's own page. */
export const LIST_PATH = `/teacher/vocabulary/${LIST_ID}`;
