import { expect, test, type Page } from "@playwright/test";
import { expectAccessible } from "./support/axe";
import { ADMIN, API, GIA_BAO, sharedApiAuth, signIn, TEACHER } from "./support/live";

/**
 * T-R11.11: every page of the three consoles, scanned with axe over the whole
 * development seed. It runs against the real API because the claim is about
 * pages with a centre's data in them: names, marks, charts, a week of sessions,
 * a course under way. A stub would hold what its author thought to put there.
 * The pages a stranger opens, the test engine and the system pages are in
 * a11y.spec.ts.
 */

type Item = { id: string };

/** read is the API's answer to `who`. */
async function read<T>(page: Page, who: typeof ADMIN, path: string): Promise<T> {
  const response = await page.request.get(`${API}${path}`, {
    headers: await sharedApiAuth(page.request, who),
  });
  expect(response.ok(), `GET ${path}`).toBe(true);
  return (await response.json()) as T;
}

/** firstOf reads a list as `who` and answers its first row's id. */
async function firstOf(page: Page, who: typeof ADMIN, path: string): Promise<string> {
  const { items } = await read<{ items: Item[] }>(page, who, path);
  expect(items.length, `GET ${path} is empty in the seed`).toBeGreaterThan(0);
  return items[0]!.id;
}

async function scan(page: Page, paths: readonly string[], widths = [1280]) {
  for (const path of paths) {
    for (const width of widths) {
      await test.step(`${path} at ${width}px`, async () => {
        await page.setViewportSize({ width, height: 850 });
        await page.goto(path);
        await expect(page).toHaveURL((url) => url.pathname === path);
        await expect(page.getByRole("main")).toBeVisible();
        await expectAccessible(page, `${path} at ${width}px`);
      });
    }
  }
}

/** Students are on their phones first, so their pages are scanned at both. */
const PHONE_AND_DESKTOP = [390, 1280];

test("a student's pages", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, GIA_BAO, /\/$/);
  const course = await firstOf(page, GIA_BAO, "/app/courses");
  const { units } = await read<{ units: { lessons: Item[] }[] }>(
    page,
    GIA_BAO,
    `/app/courses/${course}`,
  );
  const { dueNow } = await read<{ dueNow: Item[] }>(page, GIA_BAO, "/app/assignments");
  await scan(
    page,
    [
      "/",
      "/classes",
      "/week",
      "/grades",
      "/learn",
      `/learn/courses/${course}`,
      `/learn/lessons/${units[0]!.lessons[0]!.id}`,
      `/assignments/${dueNow[0]!.id}`,
      "/messages",
      "/settings",
    ],
    PHONE_AND_DESKTOP,
  );
  await page.goto("/learn/flashcards");
  await page.getByRole("button", { name: "Xem nghĩa" }).click();
  await expect(page.getByRole("button", { name: /^Nhớ/ })).toBeVisible();
  await expectAccessible(page, "a flashcard, turned");
});

test("a teacher's pages: teaching", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, TEACHER, /\/teacher$/);
  const assignment = await firstOf(page, TEACHER, "/teacher/assignments");
  const inClass = await firstOf(page, TEACHER, "/teacher/classes");
  const attempt = await firstOf(page, TEACHER, "/teacher/attempts");
  await scan(page, [
    "/teacher",
    "/teacher/calendar",
    "/teacher/messages",
    "/teacher/assignments",
    "/teacher/assignments/new",
    `/teacher/assignments/${assignment}`,
    `/teacher/attempts/${attempt}`,
    "/teacher/grading",
    "/teacher/classes",
    `/teacher/classes/${inClass}`,
    "/teacher/students",
    "/teacher/attendance",
    "/teacher/gradebook",
    "/teacher/reports",
  ]);
});

test("a teacher's pages: content", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, TEACHER, /\/teacher$/);
  const written = await firstOf(page, TEACHER, "/teacher/tests");
  const question = await firstOf(page, TEACHER, "/teacher/questions");
  const course = await firstOf(page, TEACHER, "/teacher/courses");
  const words = await firstOf(page, TEACHER, "/teacher/word-lists");
  await scan(page, [
    "/teacher/tests",
    `/teacher/tests/${written}`,
    `/teacher/tests/${written}/edit`,
    "/teacher/question-bank",
    `/teacher/question-bank/${question}`,
    "/teacher/media",
    "/teacher/courses",
    `/teacher/courses/${course}`,
    "/teacher/vocabulary",
    `/teacher/vocabulary/${words}`,
    "/teacher/shared-with-me",
    "/teacher/settings",
  ]);
});

test("the Admin console's pages", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, ADMIN, /\/(admin|teacher)$/);
  await scan(page, [
    "/admin",
    "/admin/users",
    "/admin/roles",
    "/admin/leads",
    "/admin/classes",
    "/admin/ai",
    "/admin/audit",
    "/admin/api",
    "/admin/settings/organization",
    "/admin/settings/terms",
    "/admin/settings/sign-in",
    "/admin/settings/data",
    "/admin/settings/plan",
  ]);
});
