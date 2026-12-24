import { expect, test, type Page, type Route } from "@playwright/test";
import type { components } from "@/lib/api/schema";
import { adminUser, stubApi } from "./support/api";
import { tabTo } from "./support/keyboard";
import { dashboard23Summary } from "../support/dashboard23";
import { contractJson } from "../support/contractResponse";

/**
 * The gradebook (T-R9.7) in the built app: from the sidebar's Insights group
 * to a class's grades, a cell opening its attempt, and the export, which
 * downloads with the bearer token in a header and never in the address. The
 * session starts as a returning one does: the first `/auth/me` is refused,
 * the refresh hands out the access token, and every later call carries it.
 * The stubs answer as the server would, each answer checked against the
 * contract.
 */

type Gradebook = components["schemas"]["Gradebook"];

const NOW = new Date("2026-09-24T13:15:00Z");
const id = (tail: string) => `018f0000-0000-7000-8000-${tail.padStart(12, "0")}`;
const CLASS_ID = id("c1");
const TERM = {
  id: id("e2"),
  name: "Thu 2026",
  startsOn: "2026-09-01",
  endsOn: "2026-12-31",
};
const QUIZ = id("a1");
const READING = id("a2");
const ATTEMPT = id("f1");

function gradebook(): Gradebook {
  const cell = (
    assignmentId: string,
    percent: number | null,
    attemptId: string | null,
  ): Gradebook["items"][number]["cells"][number] =>
    percent === null
      ? {
          assignmentId,
          state: "missing",
          percent: null,
          score: null,
          max: null,
          attemptId: null,
          submittedAt: null,
          awaitingGrading: false,
        }
      : {
          assignmentId,
          state: "graded",
          percent,
          score: (percent * 30) / 100,
          max: 30,
          attemptId,
          submittedAt: "2026-09-15T03:00:00Z",
          awaitingGrading: false,
        };
  return {
    classes: [
      { id: CLASS_ID, name: "IELTS 6.5 Evening" },
      { id: id("c2"), name: "IELTS Foundation A" },
    ],
    class: { id: CLASS_ID, name: "IELTS 6.5 Evening", archived: false },
    term: TERM,
    terms: [{ id: TERM.id, name: TERM.name }],
    categoryShares: { test: 100, homework: 0 },
    columns: [
      {
        assignmentId: QUIZ,
        title: "Unit 1 Quiz",
        category: "test",
        weight: 10,
        closesAt: "2026-09-10T10:00:00Z",
      },
      {
        assignmentId: READING,
        title: "Reading Mock",
        category: "test",
        weight: 25,
        closesAt: "2026-09-20T10:00:00Z",
      },
    ],
    items: [
      {
        student: { id: id("b1"), name: "Trần Minh Anh" },
        cells: [cell(QUIZ, 92, ATTEMPT), cell(READING, 58, id("f2"))],
        final: 67.7,
      },
      {
        student: { id: id("b2"), name: "Phạm Thu Hà" },
        cells: [cell(QUIZ, 81, id("f3")), cell(READING, null, null)],
        final: 81,
      },
    ],
    page: 1,
    pageSize: 25,
    total: 2,
  };
}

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
  const exports: { url: string; auth: string | null }[] = [];
  await stubApi(page, {
    "GET /auth/me": async (route) =>
      route.request().headers()["authorization"] === undefined
        ? route.fulfill({ status: 401, contentType: "application/json", body: "{}" })
        : route.fulfill({
            contentType: "application/json",
            body: JSON.stringify(adminUser),
          }),
    "POST /auth/refresh": {
      body: { accessToken: "e2e-token", expiresIn: 900, user: adminUser },
    },
    "GET /teacher/summary": { body: dashboard23Summary() },
    "GET /me/summary": { body: { unreadNotifications: 0, unreadMessages: 0 } },
    "GET /teacher/gradebook": (route) =>
      contract(route, "/teacher/gradebook", gradebook()),
    "GET /teacher/gradebook/export": async (route) => {
      exports.push({
        url: route.request().url(),
        auth: (await route.request().allHeaders())["authorization"] ?? null,
      });
      await route.fulfill({
        status: 200,
        contentType: "text/csv",
        headers: {
          "Content-Disposition": 'attachment; filename="gradebook-ielts-thu-2026.csv"',
          "Access-Control-Expose-Headers":
            "X-Request-Id, Retry-After, Content-Disposition",
        },
        body: "Student,Unit 1 Quiz\r\n",
      });
    },
  });
  return exports;
}

test("the gradebook: from the sidebar to a class's grades, an attempt, and the export", async ({
  page,
}) => {
  const exports = await prepare(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/teacher");

  await page.getByRole("navigation").getByRole("link", { name: "Sổ điểm" }).click();
  await expect(page).toHaveURL("/teacher/gradebook");
  await expect(page.getByRole("heading", { level: 1, name: "Sổ điểm" })).toBeVisible();
  await expect(
    page.getByText("Thu 2026 · điểm tổng kết gồm bài kiểm tra 100%, bài tập 0%."),
  ).toBeVisible();
  const table = page.getByRole("table", { name: "Điểm của lớp" });
  await expect(table.getByRole("row")).toHaveCount(3);
  await expect(table.getByRole("link", { name: /^58%/ })).toHaveClass(/bg-danger-soft/);
  // A grade's tooltip comes with the focus, not with the mouse alone (T-R11.11).
  await tabTo(page, table.getByRole("link", { name: /^58%/ }));
  await expect(page.getByRole("tooltip")).toBeVisible();

  await page.getByRole("button", { name: "Xuất" }).click();
  const dialog = page.getByRole("dialog", { name: "Xuất sổ điểm" });
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Xuất" }).click();
  expect((await download).suggestedFilename()).toBe("gradebook-ielts-thu-2026.csv");
  await expect(page.getByText("Đã xuất gradebook-ielts-thu-2026.csv")).toBeVisible();
  expect(exports).toHaveLength(1);
  expect(exports[0]!.auth).toBe("Bearer e2e-token");
  expect(exports[0]!.url).not.toMatch(/token/i);

  await table.getByRole("link", { name: /^92%/ }).click();
  await expect(page).toHaveURL(
    `/teacher/assignments/${QUIZ}?tab=students&attempt=${ATTEMPT}`,
  );
});
