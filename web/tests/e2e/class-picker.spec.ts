import { expect, test, type Page, type Route } from "@playwright/test";
import type { components } from "@/lib/api/schema";
import { adminUser, sessionAs, stubApi } from "./support/api";
import { dashboard23Summary } from "../support/dashboard23";
import { contractJson } from "../support/contractResponse";

/**
 * The class picker the Gradebook and Reports share (R9 One Class Picker,
 * Quizzivy/web#208) in the built app, against stubs checked against the
 * contract: one class is its name with nothing to press; two or more are
 * one button with the whole name; from eight the list searches, accents and
 * case aside; and an archived class opened by its address is named and
 * listed last. The centre's names are long, so the page must still fit a
 * phone.
 */

type Gradebook = components["schemas"]["Gradebook"];
type Klass = { id: string; name: string };

const NOW = new Date("2026-09-24T13:15:00Z");
const id = (tail: string) => `018f0000-0000-7000-8000-${tail.padStart(12, "0")}`;
const NAMES = [
  "Ngoc Anh - Tối thứ 2 + tối thứ 3 (19h30 - 20h15)",
  "Ngoc Anh - Tối thứ 2 + tối thứ 4 (18h00 - 19h30)",
  "Ngoc Anh - Tối thứ 3 + tối thứ 5 (19h30 - 21h00)",
  "Ngoc Anh - Tối thứ 4 + tối thứ 6 (19h30 - 20h15)",
  "Ngoc Anh - Tối thứ 5 + tối thứ 6 (18h00 - 19h30)",
  "Ngoc Anh - Sáng thứ 7 (8h00 - 9h30)",
  "Ngoc Anh - Sáng thứ 7 (9h45 - 11h15)",
  "Ngoc Anh - Chiều thứ 7 (14h00 - 15h30)",
  "Ngoc Anh - Chiều thứ 7 (15h45 - 17h15)",
  "Ngoc Anh - Tối thứ 7 (18h00 - 19h30)",
  "Ngoc Anh - Sáng CN (8h00 - 9h30)",
  "Ngoc Anh - Sáng CN (9h45 - 11h15)",
  "Ngoc Anh - Chiều CN (14h00 - 15h30)",
  "Ngoc Anh - Chiều CN (15h45 - 17h15)",
  "Ngoc Anh - IELTS 6.5 tối thứ 2, 4, 6 (20h30 - 21h45)",
  "Ngoc Anh - IELTS Foundation tối thứ 3 + tối thứ 5 (17h45 - 19h15)",
  "Ngoc Anh - TOEIC 600 trưa thứ 2 + trưa thứ 4 (11h30 - 12h45)",
  "Ngoc Anh - Giao tiếp người đi làm tối thứ 6 (20h00 - 21h30)",
  "Ngoc Anh - Kids Starters chiều thứ 4 + chiều thứ 6 (16h30 - 17h45)",
  "Ngoc Anh - Kids Movers chiều thứ 3 + chiều thứ 5 (16h30 - 17h45)",
];
const CLASSES: Klass[] = NAMES.map((name, index) => ({
  id: id(`c${index + 10}`),
  name,
}));
const ARCHIVED: Klass = {
  id: id("ca"),
  name: "Ngoc Anh - Hè 2026 tối thứ 2 + tối thứ 4 (19h30 - 21h00)",
};
const TERM = {
  id: id("e2"),
  name: "Thu 2026",
  startsOn: "2026-09-01",
  endsOn: "2026-12-31",
};

function gradebook(classes: Klass[], shown: Klass, archived: boolean): Gradebook {
  return {
    classes,
    class: { ...shown, archived },
    term: TERM,
    terms: [{ id: TERM.id, name: TERM.name }],
    categoryShares: { test: 100, homework: 0 },
    columns: [
      {
        assignmentId: id("a1"),
        title: "Unit 1 Quiz",
        category: "test",
        weight: 10,
        closesAt: "2026-09-10T10:00:00Z",
      },
    ],
    items: [
      {
        student: { id: id("b1"), name: "Trần Minh Anh" },
        cells: [
          {
            assignmentId: id("a1"),
            state: "graded",
            percent: 92,
            score: 27.6,
            max: 30,
            attemptId: id("f1"),
            submittedAt: "2026-09-15T03:00:00Z",
            awaitingGrading: false,
          },
        ],
        final: 92,
      },
    ],
    page: 1,
    pageSize: 25,
    total: 1,
  };
}

function listed(klass: Klass) {
  return {
    ...klass,
    description: null,
    scheduleLabel: null,
    room: null,
    ownRoom: null,
    schedule: { slots: [], label: null },
    studentCount: 18,
    openAssignmentCount: 1,
    selfJoinEnabled: true,
    archivedAt: null,
    joinCode: null,
    createdAt: "2026-08-03T03:00:00Z",
    averageScore: null,
  };
}

const REPORT = {
  range: { from: "2026-08-03", to: "2026-09-24" },
  previous: null,
  kpis: {
    averageScore: { value: 72.4, delta: null },
    completionRate: { value: 88, delta: null },
    activeStudents: { active: 79, total: 86, delta: null },
    attendance: null,
  },
  weekly: [],
  skills: [],
  watchList: [],
};

async function contract(route: Route, path: string, body: unknown) {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(await contractJson(path, "get", 200, body).json()),
  });
}

/**
 * prepare serves the shell, the gradebook over `classes` (the class the
 * address names, or the first; `ARCHIVED` as an archived class), and
 * Reports over the same classes, and records each gradebook read.
 */
async function prepare(page: Page, classes: Klass[]) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => localStorage.setItem("quizzivy.theme", "light"));
  const reads: URLSearchParams[] = [];
  await stubApi(page, {
    ...sessionAs(adminUser),
    "GET /teacher/summary": { body: dashboard23Summary() },
    "GET /me/summary": { body: { unreadNotifications: 0, unreadMessages: 0 } },
    "GET /teacher/gradebook": async (route) => {
      const query = new URL(route.request().url()).searchParams;
      reads.push(query);
      const wanted = query.get("classId");
      const archived = wanted === ARCHIVED.id;
      const shown = archived
        ? ARCHIVED
        : (classes.find((klass) => klass.id === wanted) ?? classes[0]!);
      await contract(route, "/teacher/gradebook", gradebook(classes, shown, archived));
    },
    "GET /teacher/reports": (route) => contract(route, "/teacher/reports", REPORT),
    "GET /teacher/classes": (route) =>
      contract(route, "/teacher/classes", {
        facets: { all: classes.length, joinable: 0, archived: 1, students: 36 },
        page: 1,
        pageSize: 100,
        total: classes.length,
        items: classes.map(listed),
      }),
    [`GET /teacher/classes/${ARCHIVED.id}`]: (route) =>
      contract(route, "/teacher/classes/{id}", {
        ...ARCHIVED,
        description: null,
        scheduleLabel: null,
        room: null,
        schedule: { slots: [], label: null },
        studentCount: 12,
        openAssignmentCount: 0,
        archivedAt: "2026-08-30T03:00:00Z",
        selfJoinEnabled: false,
        joinCode: null,
        createdAt: "2026-05-03T03:00:00Z",
      }),
    "GET /teacher/calendar": (route) =>
      contract(route, "/teacher/calendar", {
        sessions: [],
        assignmentEvents: [],
        terms: [],
      }),
  });
  return reads;
}

async function fits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

const options = (page: Page, label: string) =>
  page.getByRole("listbox", { name: label }).getByRole("option");

for (const width of [1280, 360]) {
  test(`one class at ${width} is its name, with nothing to press, on both screens`, async ({
    page,
  }) => {
    await prepare(page, CLASSES.slice(0, 1));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/teacher/gradebook");
    await expect(page.getByRole("table", { name: "Điểm của lớp" })).toBeVisible();
    await expect(page.getByText(NAMES[0]!, { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Lớp: / })).toHaveCount(0);
    await expect(page.getByRole("tab")).toHaveCount(0);
    await fits(page);

    await page.goto("/teacher/reports");
    await expect(page.getByText(`${NAMES[0]} · 8 tuần qua`)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Lớp của báo cáo/ })).toHaveCount(0);
    await fits(page);
  });

  test(`three long names at ${width}: one button with the whole name, and the list picks`, async ({
    page,
  }) => {
    const three = [CLASSES[0]!, CLASSES[14]!, CLASSES[18]!];
    const reads = await prepare(page, three);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/teacher/gradebook");
    const picker = page.getByRole("button", { name: `Lớp: ${NAMES[0]}` });
    await expect(picker).toContainText(NAMES[0]!);
    await fits(page);
    await picker.click();
    await expect(page.getByPlaceholder("Tìm lớp")).toHaveCount(0);
    await expect(options(page, "Lớp")).toHaveText(three.map((klass) => klass.name));
    await page.getByRole("option", { name: NAMES[18]! }).click();
    // The gradebook reads the new class in its skeleton, so the button comes back with it.
    await expect(page.getByRole("button", { name: `Lớp: ${NAMES[18]}` })).toBeVisible();
    expect(new URL(page.url()).searchParams.get("class")).toBe(CLASSES[18]!.id);
    expect(reads.at(-1)?.get("classId")).toBe(CLASSES[18]!.id);
    await fits(page);
  });
}

test("twenty classes: the list opens with a search that ignores accents and case", async ({
  page,
}) => {
  await prepare(page, CLASSES);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/teacher/gradebook");
  await page.getByRole("button", { name: `Lớp: ${NAMES[0]}` }).click();
  const search = page.getByPlaceholder("Tìm lớp");
  await expect(search).toBeFocused();
  await expect(options(page, "Lớp")).toHaveCount(20);
  await page.keyboard.type("THU 7");
  await expect(options(page, "Lớp")).toHaveText(NAMES.slice(5, 10));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: `Lớp: ${NAMES[5]}` })).toBeVisible();
  expect(new URL(page.url()).searchParams.get("class")).toBe(CLASSES[5]!.id);

  await page.getByRole("button", { name: `Lớp: ${NAMES[5]}` }).click();
  await page.keyboard.type("pre ielts");
  await expect(
    page.getByRole("status").filter({ hasText: "Không có lớp nào khớp" }),
  ).toHaveText("Không có lớp nào khớp “pre ielts”.");
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox", { name: "Lớp" })).toHaveCount(0);
});

test("an archived class opened by its address is named, marked and listed last, on both screens", async ({
  page,
}) => {
  const three = [CLASSES[0]!, CLASSES[14]!, CLASSES[18]!];
  await prepare(page, three);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/teacher/gradebook?class=${ARCHIVED.id}`);
  const picker = page.getByRole("button", {
    name: `Lớp: ${ARCHIVED.name}, Đã lưu trữ`,
  });
  await expect(picker).toContainText("Đã lưu trữ");
  await picker.click();
  await expect(options(page, "Lớp")).toHaveText([
    ...three.map((k) => k.name),
    ARCHIVED.name,
  ]);
  await expect(options(page, "Lớp").last()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");

  await page.goto(`/teacher/reports?class=${ARCHIVED.id}`);
  await expect(page.getByText(`${ARCHIVED.name} · 8 tuần qua`)).toBeVisible();
  await page
    .getByRole("button", { name: `Lớp của báo cáo: ${ARCHIVED.name}, Đã lưu trữ` })
    .click();
  await expect(options(page, "Lớp của báo cáo")).toHaveText([
    "Tất cả lớp",
    ...three.map((k) => k.name),
    ARCHIVED.name,
  ]);
});
