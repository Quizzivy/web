import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import type { components } from "@/lib/api/schema";
import { adminUser, sessionAs, stubApi } from "./support/api";
import { contractJson } from "../support/contractResponse";

/**
 * An assignment's Settings tab in the built app ("Assignment Settings
 * Balance", web issue 220): from 48rem of the tab's width its six cards sit
 * in two columns by purpose that start and end on one line, every row's
 * label in one 9rem column; on a phone one column, each label over its
 * value. The assignment is the one in Thuong's screenshot of 2026-12-17:
 * closed early, so Window is locked and the rest can be edited.
 */

type Assignment = components["schemas"]["Assignment"];

const NOW = new Date("2026-10-20T03:00:00Z");
const id = (tail: string) => `018f0000-0000-7000-8000-${tail.padStart(12, "0")}`;
const ASSIGNMENT = id("d1");
const TEST = id("a1");
const VERSION = id("f1");
const STUDENT = id("e1");

const assignment: Assignment = {
  id: ASSIGNMENT,
  mode: "strict",
  gradebook: { category: "test", weight: 10 },
  testId: TEST,
  testVersionId: VERSION,
  testVersion: 2,
  testTitle: "Đề thi chưa đặt tên",
  targets: { classes: [], students: [{ id: STUDENT, name: "Lê Văn An" }] },
  publishedAt: "2026-10-18T14:00:00Z",
  updatedAt: "2026-10-19T12:28:00Z",
  window: {
    opensAt: "2026-10-18T15:00:00Z",
    closesAt: "2026-10-21T15:00:00Z",
    closedAt: "2026-10-19T12:28:00Z",
  },
  durationMinutes: 45,
  maxAttempts: 1,
  shuffleQuestions: false,
  shuffleOptions: false,
  review: {
    showScore: true,
    showCorrectAnswers: false,
    showExplanations: false,
    release: "on_submit",
    showClassAverage: false,
  },
  studentNote: null,
  integrity: {
    requireFullscreen: true,
    blockCopyPaste: true,
    maxFocusLoss: 1,
    onLimitExceeded: "auto_submit",
    minAwayMs: 1000,
  },
  status: "closed",
  submittedCount: 1,
  targetCount: 1,
  flaggedCount: 0,
  pendingGradingCount: 0,
};

async function contract(route: Route, path: string, body: unknown) {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(await contractJson(path, "get", 200, body).json()),
  });
}

async function prepare(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => localStorage.setItem("quizzivy.theme", "light"));
  await stubApi(page, {
    ...sessionAs(adminUser),
    "POST /auth/refresh": {
      body: { accessToken: "e2e-token", expiresIn: 900, user: adminUser },
    },
    "GET /me/summary": { body: { unreadNotifications: 0, unreadMessages: 0 } },
    [`GET /teacher/assignments/${ASSIGNMENT}`]: (route) =>
      contract(route, "/teacher/assignments/{id}", assignment),
    [`GET /teacher/tests/${TEST}/versions`]: (route) =>
      contract(route, "/teacher/tests/{id}/versions", {
        items: [
          {
            id: VERSION,
            version: 2,
            totalPoints: 8,
            questionCount: 8,
            audioCount: 0,
            manualCount: 1,
            skills: ["grammar"],
            assignmentCount: 1,
            changeNote: null,
            publishedAt: "2026-10-18T13:00:00Z",
            publishedBy: "Thuong",
          },
        ],
      }),
    [`GET /teacher/assignments/${ASSIGNMENT}/attempts`]: (route) =>
      contract(route, "/teacher/assignments/{id}/attempts", {
        serverTime: NOW.toISOString(),
        questionCount: 8,
        rows: [],
      }),
    [`GET /teacher/assignments/${ASSIGNMENT}/student-overrides`]: (route) =>
      contract(route, "/teacher/assignments/{id}/student-overrides", { items: [] }),
  });
}

const LEFT = ["Đề và thời gian", "Thời gian mở", "Lời nhắn cho học viên"];
const RIGHT = ["Tính toàn vẹn", "Kết quả", "Sổ điểm"];

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  expect(found).not.toBeNull();
  return found!;
}

async function open(page: Page, width: number) {
  await prepare(page);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/teacher/assignments/${ASSIGNMENT}?tab=settings`);
  const card = (name: string) => page.getByRole("region", { name, exact: true });
  await expect(card("Đề và thời gian")).toBeVisible();
  return card;
}

test("at 1280 the six cards stand in two columns that start and end together, values on one edge", async ({
  page,
}) => {
  const card = await open(page, 1280);
  const left = await Promise.all(LEFT.map((name) => box(card(name))));
  const right = await Promise.all(RIGHT.map((name) => box(card(name))));

  for (const column of [left, right])
    for (const b of column) expect(b.x).toBeCloseTo(column[0]!.x, 0);
  expect(right[0]!.x).toBeGreaterThan(left[0]!.x + left[0]!.width);
  expect(right[0]!.width).toBeCloseTo(left[0]!.width, 0);
  expect(right[0]!.y).toBeCloseTo(left[0]!.y, 0);
  const bottom = (b: { y: number; height: number }) => b.y + b.height;
  expect(Math.abs(bottom(left[2]!) - bottom(right[2]!))).toBeLessThanOrEqual(1);

  for (const name of [...LEFT, ...RIGHT]) {
    const rows = card(name).locator("dl > div");
    const count = await rows.count();
    expect(count).toBeGreaterThan(0);
    for (let index = 0; index < count; index++) {
      const label = await box(rows.nth(index).locator("dt"));
      const value = await box(rows.nth(index).locator("dd"));
      expect(value.x - label.x).toBeCloseTo(144 + 16, 0);
      expect(value.y).toBeCloseTo(label.y, -1);
    }
  }

  await expect(card("Thời gian mở").getByText("Đã khoá")).toBeVisible();
  await card("Lời nhắn cho học viên")
    .getByRole("button", { name: "Sửa Lời nhắn cho học viên" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Sửa Lời nhắn cho học viên" }),
  ).toBeVisible();
});

test("on a phone the cards are one column in the same order, each label over its value", async ({
  page,
}) => {
  const card = await open(page, 360);
  const boxes = await Promise.all([...LEFT, ...RIGHT].map((name) => box(card(name))));
  for (const [index, b] of boxes.entries()) {
    expect(b.x).toBeCloseTo(boxes[0]!.x, 0);
    if (index > 0) expect(b.y).toBeGreaterThan(boxes[index - 1]!.y);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

  const rows = card("Tính toàn vẹn").locator("dl > div");
  const count = await rows.count();
  expect(count).toBe(4);
  for (let index = 0; index < count; index++) {
    const label = await box(rows.nth(index).locator("dt"));
    const value = await box(rows.nth(index).locator("dd"));
    expect(value.y).toBeGreaterThanOrEqual(label.y + label.height - 1);
    expect(value.x).toBeCloseTo(label.x, 0);
  }
});
