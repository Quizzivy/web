import { expect, test } from "@playwright/test";
import { anonymous, sessionAs, stubApi, studentUser } from "./support/api";
import { expectAccessible } from "./support/axe";
import { start, startGroupPaper } from "./support/engine";
import { LANDING_HOST } from "./support/hosts";
import { gradedResult } from "./support/student";

/**
 * T-R11.11: axe over the pages a stranger opens, the test engine and the
 * system pages, in both themes. The consoles' pages are in a11y.live.spec.ts,
 * over a seeded database.
 */

for (const [width, height] of [
  [360, 740],
  [1280, 900],
] as const) {
  test(`the landing site at ${width}px, in both languages`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route("http://localhost:8080/public/status", (route) =>
      route.fulfill({ json: { maintenance: null, ai: false } }),
    );
    for (const path of ["/", "/privacy", "/status"]) {
      await page.goto(`${LANDING_HOST}${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectAccessible(page, `${path} vi`);
    }
    await page.addInitScript(() => localStorage.setItem("quizzivy.locale", "en"));
    for (const path of ["/", "/privacy", "/status"]) {
      await page.goto(`${LANDING_HOST}${path}`);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expectAccessible(page, `${path} en`);
    }
  });
}

for (const [width, height] of [
  [390, 800],
  [1280, 900],
] as const) {
  test(`the front door, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await stubApi(page, {
      ...anonymous,
      "GET /public/organization": { body: {} },
      "POST /join/preview": {
        body: {
          classId: "019535d9-3df7-79fb-b466-fa907fa17f9e",
          className: "Tiếng Anh giao tiếp — Lớp A",
          teacherName: "Hoàng Thương",
          schedule: null,
          room: null,
        },
      },
    });
    for (const path of ["/login", "/forgot-password", "/join", "/join/K7M3P9QR"]) {
      await page.goto(path);
      await expect(page.getByRole("heading").first()).toBeVisible();
      await expectAccessible(page, path);
    }
  });

  test(`the test engine, a question on its own, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page);
    await expectAccessible(page, "the engine");
  });

  test(`the test engine, a passage with a recording, at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await startGroupPaper(page);
    await expectAccessible(page, "the engine with a passage");
  });

  test(`a result, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await stubApi(page, {
      ...sessionAs(studentUser),
      "GET /app/attempts/result/result": { body: gradedResult },
    });
    await page.goto("/attempts/result/result");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page, "a result");
  });
}

test("the system pages: not found, no access, a change of password, an update", async ({
  page,
}) => {
  await stubApi(page, sessionAs({ ...studentUser, mustChangePassword: false }));
  for (const path of ["/no-such-page", "/teacher/tests"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectAccessible(page, path);
  }

  await stubApi(page, sessionAs({ ...studentUser, mustChangePassword: true }));
  await page.goto("/change-password");
  await expect(page.locator('input[type="password"]').first()).toBeVisible();
  await expectAccessible(page, "/change-password");

  const now = Date.now();
  await stubApi(page, {
    ...anonymous,
    "GET /public/status": {
      body: {
        ai: false,
        maintenance: {
          active: true,
          startsAt: new Date(now - 60_000).toISOString(),
          endsAt: new Date(now + 600_000).toISOString(),
        },
      },
    },
  });
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectAccessible(page, "maintenance");
});

test("what a student sees when a page fails, and when the app itself does", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await stubApi(page, {
    ...sessionAs(studentUser),
    "GET /app/classes": { body: { items: [] } },
    "GET /app/assignments": {
      status: 500,
      body: {
        error: {
          code: "INTERNAL",
          message: "boom",
          requestId: "019535d9-3df7-79fb-b466-fa907fa17f9e",
        },
      },
    },
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toBeVisible({ timeout: 15_000 });
  await expectAccessible(page, "a page that failed to load");

  // An answer of another shape breaks the render, which the crash page catches.
  await stubApi(page, {
    ...sessionAs(studentUser),
    "GET /app/classes": { body: { items: [] } },
    "GET /app/assignments": { body: { dueNow: [null], upcoming: [], completed: [] } },
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Đã xảy ra lỗi" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tải lại trang" })).toBeVisible();
  await expectAccessible(page, "the crash page");
});
