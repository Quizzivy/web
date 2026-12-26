import { expect, test, type Page } from "@playwright/test";
import { adminUser, ownedByAdmin, sessionAs, stubApi } from "./support/api";
import { student } from "./support/student";
import { dashboard23Summary } from "../support/dashboard23";

/** The page's own code, as the build names it; its preload and its import both ask for it. */
const GRADES_CODE = "**/assets/GradesPage-*.js";
const UPDATED = "Quizzivy vừa được cập nhật";

const grades = (page: Page) =>
  page.getByRole("navigation").getByRole("link", { name: "Điểm số" });
const gradesPage = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Điểm số" });

async function home(page: Page) {
  await student(page);
  await page.goto("/");
  await expect(page.getByText("Bài luyện tập 1")).toBeVisible();
}

test.describe("a page whose code does not arrive", () => {
  test("offline it says so inside the app, and opens by itself once back online", async ({
    page,
    context,
  }) => {
    await home(page);
    await context.setOffline(true);
    await grades(page).click();

    const card = page.getByRole("alert").filter({ hasText: "Mất kết nối" });
    await expect(card).toBeVisible();
    await expect(page).toHaveURL("/grades");
    await expect(grades(page)).toHaveAttribute("aria-current", "page");
    await expect(page.getByText(UPDATED)).toHaveCount(0);

    // The page moved on: no update is offered at the next navigation either.
    await page.getByRole("navigation").getByRole("link", { name: "Trang chủ" }).click();
    await expect(page.getByText("Bài luyện tập 1")).toBeVisible();
    await expect(page.getByText(UPDATED)).toHaveCount(0);
    await grades(page).click();
    await expect(card).toBeVisible();

    await context.setOffline(false);
    await expect(gradesPage(page)).toBeVisible();
    await expect(card).toHaveCount(0);
  });

  test("Try again opens it when only its code was lost", async ({ page }) => {
    await home(page);
    await page.route(GRADES_CODE, (route) => route.abort());
    await grades(page).click();
    await expect(page.getByText("Chưa mở được trang này")).toBeVisible();

    await page.unroute(GRADES_CODE);
    await page.getByRole("button", { name: "Thử lại" }).click();
    await expect(gradesPage(page)).toBeVisible();
    await expect(page.getByText(UPDATED)).toHaveCount(0);
  });

  test("a newer build is offered when that is the reason", async ({ page }) => {
    await home(page);
    await page.route(GRADES_CODE, (route) => route.fulfill({ status: 404 }));
    await page.route("**/version.json", (route) =>
      route.fulfill({ json: { build: "a-newer-build", version: "9.9.9" } }),
    );
    await grades(page).click();
    await expect(page.getByText(UPDATED)).toBeVisible();
  });
});

test("the destination is lit and the line runs while the page's code is on its way", async ({
  page,
}) => {
  await home(page);
  let arrive = () => {};
  const held = new Promise<void>((resolve) => {
    arrive = resolve;
  });
  await page.route(GRADES_CODE, async (route) => {
    await held;
    await route.continue();
  });
  await grades(page).click();

  await expect(grades(page)).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("progressbar", { name: "Đang mở Điểm số" }),
  ).toBeVisible();
  await expect(page.getByText("Bài luyện tập 1")).toBeVisible();
  arrive();
  await expect(gradesPage(page)).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Đang mở Điểm số" })).toHaveCount(
    0,
  );
});

test("pointing at a destination fetches its code ahead", async ({ page }) => {
  await home(page);
  const code = page.waitForRequest(GRADES_CODE);
  await grades(page).hover();
  await code;
  await expect(page).toHaveURL("/");
});

test("Back returns to the place in a long list, and a page opens at its top", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  const id = (n: number) => `018f0000-0000-7000-8000-0000000000${10 + n}`;
  const row = (n: number) => ({
    id: id(n),
    title: `Đề số ${n}`,
    description: null,
    status: "published",
    currentVersion: 1,
    nextVersion: 2,
    totalPoints: 30,
    questionCount: 24,
    audioCount: 0,
    skills: [],
    assignments: { live: 0, scheduled: 0, closed: 0 },
    unpublishedChanges: null,
    ...ownedByAdmin,
    sections: [],
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  });
  await stubApi(page, {
    ...sessionAs(adminUser),
    "GET /teacher/summary": { body: dashboard23Summary() },
    "GET /teacher/tests": {
      body: {
        items: Array.from({ length: 25 }, (_, index) => row(index + 1)),
        page: 1,
        pageSize: 25,
        total: 25,
      },
    },
  });
  await page.goto("/teacher/tests");
  const link = page.getByRole("link", { name: "Đề số 22", exact: true });
  await link.scrollIntoViewIfNeeded();
  const main = page.getByRole("main");
  const top = () => main.evaluate((node) => Math.round(node.scrollTop));
  // The place is read as the click lands: while anything covers the link for a
  // moment, Playwright scrolls the list some more before it clicks.
  await main.evaluate((node) =>
    node.addEventListener(
      "click",
      () => (node.dataset["left"] = String(Math.round(node.scrollTop))),
      { capture: true, once: true },
    ),
  );

  // A test that is not there: the card stands in the console, with one way back.
  await link.click();
  await expect(
    page.getByRole("heading", { name: "Không tìm thấy đề thi này" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Thử lại" })).toHaveCount(0);
  await expect(
    page.getByRole("navigation", { name: "Đường dẫn" }).getByRole("link"),
  ).toBeVisible();
  expect(await top()).toBe(0);
  const left = Number(await main.getAttribute("data-left"));
  expect(left).toBeGreaterThan(200);

  await page.goBack();
  await expect(link).toBeInViewport();
  expect(await top()).toBe(left);
});

test("a course that is not there says so with the student's tabs in place", async ({
  page,
}) => {
  await student(page);
  await page.goto("/learn/courses/018f0000-0000-7000-8000-0000000000ff");
  await expect(
    page.getByRole("heading", { name: "Không tìm thấy khoá học này" }),
  ).toBeVisible();
  await expect(grades(page)).toBeVisible();
  await page.getByRole("link", { name: "Về Học tập" }).click();
  await expect(page).toHaveURL("/learn");
});
