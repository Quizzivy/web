import { http } from "msw";
import type { components } from "@/lib/api/schema";
import { contractJson } from "@tests/support/contractResponse";
import { server } from "@tests/support/server";

type Schemas = components["schemas"];
export type Gradebook = Schemas["Gradebook"];
export type GradebookCell = Schemas["GradebookCell"];

export const BASE = "http://localhost:8080";

const id = (tail: string) => `018f0000-0000-7000-8000-${tail.padStart(12, "0")}`;

export const CLASSES = [
  { id: id("c1"), name: "IELTS 6.5 Evening" },
  { id: id("c2"), name: "IELTS Foundation A" },
  { id: id("c3"), name: "TOEIC 600 Weekend" },
  { id: id("c4"), name: "Kids Starters B" },
];

export const TERMS = [
  { id: id("e1"), name: "Xuân 2027" },
  { id: id("e2"), name: "Thu 2026" },
  { id: id("e3"), name: "Hè 2026" },
];

export const AUTUMN = {
  id: id("e2"),
  name: "Thu 2026",
  startsOn: "2026-09-01",
  endsOn: "2026-12-31",
};

const COLS: [string, "test" | "homework", number][] = [
  ["Unit 1 Quiz", "test", 10],
  ["Unit 2 Listening", "test", 10],
  ["Vocab: Travel", "homework", 20],
  ["Reading Mock", "test", 25],
  ["Writing T1", "test", 15],
  ["Grammar: PP", "homework", 20],
];

export const COLUMNS = COLS.map(([title, category, weight], index) => ({
  assignmentId: id(`a${index + 1}`),
  title,
  category,
  weight,
  closesAt: `2026-09-${String(10 + index).padStart(2, "0")}T10:00:00Z`,
}));

type Value = number | "P" | null;

const ROWS: [string, Value[]][] = [
  ["Trần Minh Anh", [92, 85, 90, 90, "P", 88]],
  ["Lê Hoàng Nam", [78, 64, 70, "P", 60, 72]],
  ["Phạm Thu Hà", [81, 77, null, null, 68, 80]],
  ["Nguyễn Gia Bảo", [66, 58, 61, "P", 55, 70]],
];

/** studentId is the id of the fixture's `index`th student. */
export const studentId = (index: number) => id(`b${index + 1}`);

/** attemptId is the id of the attempt behind a fixture cell. */
export const attemptId = (row: number, column: number) => id(`f${row}${column}`);

function cell(value: Value, row: number, column: number): GradebookCell {
  const assignmentId = COLUMNS[column]?.assignmentId ?? "";
  if (value === null)
    return {
      assignmentId,
      state: "missing",
      percent: null,
      score: null,
      max: null,
      attemptId: null,
      submittedAt: null,
      awaitingGrading: false,
    };
  if (value === "P")
    return {
      assignmentId,
      state: "pending",
      percent: null,
      score: null,
      max: null,
      attemptId: attemptId(row, column),
      submittedAt: "2026-09-15T03:00:00Z",
      awaitingGrading: true,
    };
  return {
    assignmentId,
    state: "graded",
    percent: value,
    score: (value * 30) / 100,
    max: 30,
    attemptId: attemptId(row, column),
    submittedAt: "2026-09-15T03:00:00Z",
    awaitingGrading: false,
  };
}

/** gradebook is the deck's IELTS 6.5 Evening gradebook for Autumn 2026, changed by `over`. */
export function gradebook(over: Partial<Gradebook> = {}): Gradebook {
  return {
    classes: CLASSES,
    class: { ...CLASSES[0]!, archived: false },
    term: AUTUMN,
    terms: TERMS,
    categoryShares: { test: 60, homework: 40 },
    columns: COLUMNS,
    items: ROWS.map(([name, values], row) => ({
      student: { id: studentId(row), name },
      cells: values.map((value, column) => cell(value, row, column)),
      final: row === 2 ? 77.5 : 80 - row * 7,
    })),
    page: 1,
    pageSize: 25,
    total: 4,
    ...over,
  };
}

/** serveGradebook answers getGradebook with `answer` and records each request's query. */
export function serveGradebook(
  answer: (query: URLSearchParams) => Gradebook = () => gradebook(),
) {
  const queries: URLSearchParams[] = [];
  server.use(
    http.get(`${BASE}/teacher/gradebook`, ({ request }) => {
      const query = new URL(request.url).searchParams;
      queries.push(query);
      return contractJson("/teacher/gradebook", "get", 200, answer(query));
    }),
  );
  return queries;
}
