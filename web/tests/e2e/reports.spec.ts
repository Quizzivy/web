import { expect, test, type Page, type Route } from "@playwright/test";
import { adminUser, sessionAs, stubApi } from "./support/api";
import { dashboard23Summary } from "../support/dashboard23";
import { contractJson } from "../support/contractResponse";

/**
 * Reports (T-R9.8) in the built app, against stubs that answer as the
 * server would, every answer checked against the contract before it is
 * sent: the deck's report, the two menus writing the address, and the page
 * fitting a phone and a desktop. The clock is the deck's: Wednesday 24
 * September 2025, 20:15 in Ho Chi Minh City, with no term running.
 */

const NOW = new Date("2025-09-24T13:15:00Z");
const EVENING = {
  id: "018f0000-0000-7000-8000-0000000000c1",
  name: "IELTS 6.5 Evening",
};
const KIDS = { id: "018f0000-0000-7000-8000-0000000000c4", name: "Kids Starters B" };
const MONDAYS = [
  "2025-08-04",
  "2025-08-11",
  "2025-08-18",
  "2025-08-25",
  "2025-09-01",
  "2025-09-08",
  "2025-09-15",
  "2025-09-22",
];
const TREND = [64, 66, 65, 69, 68, 71, 70, 74];
const person = (n: number, name: string) => ({
  id: `019535d9-3df7-79fb-b466-fa907fa17${n}`,
  name,
});

const REPORT = {
  range: { from: "2025-08-04", to: "2025-09-24" },
  previous: { from: "2025-06-09", to: "2025-08-03" },
  kpis: {
    averageScore: { value: 72.4, delta: 4.2 },
    completionRate: { value: 88, delta: 2 },
    activeStudents: { active: 79, total: 86, delta: -3 },
    attendance: { rate: 91, sessions: 42, delta: 1 },
  },
  weekly: MONDAYS.map((from, index) => ({
    isoWeek: `2025-W${32 + index}`,
    from,
    average: TREND[index] ?? null,
  })),
  skills: [
    { skill: "grammar", percent: 81, answers: 120 },
    { skill: "vocabulary", percent: 77, answers: 96 },
    { skill: "reading", percent: 74, answers: 88 },
    { skill: "listening", percent: 68, answers: 64 },
    { skill: "writing", percent: 62, answers: 40 },
  ],
  watchList: [
    {
      student: person(101, "Đặng Quốc Huy"),
      class: EVENING,
      reason: "average_dropped",
      value: 12,
    },
    {
      student: person(102, "Lê Hoàng Nam"),
      class: EVENING,
      reason: "flagged_attempts",
      value: 3,
    },
    {
      student: person(103, "Ngô Thanh Tùng"),
      class: EVENING,
      reason: "missed_assignments",
      value: 2,
    },
    {
      student: person(104, "Hoàng Đức Minh"),
      class: KIDS,
      reason: "never_signed_in",
      value: 0,
    },
  ],
};

function listed(klass: { id: string; name: string }) {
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
    createdAt: "2025-08-03T03:00:00Z",
    averageScore: null,
  };
}

async function contract(route: Route, path: string, body: unknown) {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(await contractJson(path, "get", 200, body).json()),
  });
}

/** prepare serves the report, the classes and today's calendar, and records each read. */
async function prepare(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => localStorage.setItem("quizzivy.theme", "light"));
  const reads: URLSearchParams[] = [];
  await stubApi(page, {
    ...sessionAs(adminUser),
    "GET /teacher/summary": { body: dashboard23Summary() },
    "GET /me/summary": { body: { unreadNotifications: 0, unreadMessages: 0 } },
    "GET /teacher/reports": async (route) => {
      reads.push(new URL(route.request().url()).searchParams);
      await contract(route, "/teacher/reports", REPORT);
    },
    "GET /teacher/classes": (route) =>
      contract(route, "/teacher/classes", {
        facets: { all: 2, joinable: 0, archived: 0, students: 36 },
        page: 1,
        pageSize: 100,
        total: 2,
        items: [listed(EVENING), listed(KIDS)],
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

/** fits asserts the page scrolls on no axis but down. */
async function fits(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const width of [360, 1280]) {
  test(`the deck's report at ${width}: four figures, the weeks, the skills and the students, fitting`, async ({
    page,
  }) => {
    await prepare(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/teacher/reports");

    await expect(
      page.getByRole("heading", { level: 1, name: "Báo cáo" }),
    ).toBeVisible();
    await expect(page.getByText("Tất cả lớp · 8 tuần qua")).toBeVisible();
    await expect(page.getByText("+4 điểm")).toBeVisible();
    await expect(page.getByText("79 / 86")).toBeVisible();
    const chart = page.getByRole("region", { name: "Điểm trung bình theo tuần" });
    await expect(chart.getByText("22/9", { exact: true }).first()).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Theo kỹ năng" }).getByRole("progressbar"),
    ).toHaveCount(5);
    const watch = page.getByRole("region", { name: "Học viên cần quan tâm" });
    await expect(watch.getByRole("listitem")).toHaveCount(4);
    await expect(
      watch.getByRole("link", { name: "Nhắn tin cho Đặng Quốc Huy" }),
    ).toHaveAttribute(
      "href",
      "/teacher/messages/student/019535d9-3df7-79fb-b466-fa907fa17101",
    );
    await fits(page);
  });
}

test("the menus write the address, the address drives the read, and This term waits for a term", async ({
  page,
}) => {
  const reads = await prepare(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/teacher/reports");
  await expect(page.getByText("+4 điểm")).toBeVisible();

  await page.getByRole("button", { name: /^Lớp của báo cáo/ }).click();
  await page.getByRole("menuitemradio", { name: "Kids Starters B" }).click();
  await expect(page.getByText("Kids Starters B · 8 tuần qua")).toBeVisible();

  await page.getByRole("button", { name: /^Khoảng thời gian của báo cáo/ }).click();
  const term = page.getByRole("menuitemradio", { name: /Học kỳ này/ });
  await expect(term).toHaveAttribute("aria-disabled", "true");
  await expect(term).toContainText("Chưa có học kỳ nào đang diễn ra.");
  await page.getByRole("menuitemradio", { name: "4 tuần" }).click();
  await expect(page.getByText("Kids Starters B · 4 tuần qua")).toBeVisible();

  const address = new URL(page.url()).searchParams;
  expect(address.get("class")).toBe(KIDS.id);
  expect(address.get("range")).toBe("4w");
  const last = reads.at(-1)!;
  expect(last.get("classId")).toBe(KIDS.id);
  expect(last.get("range")).toBe("4w");

  await page.reload();
  await expect(page.getByText("Kids Starters B · 4 tuần qua")).toBeVisible();
});
