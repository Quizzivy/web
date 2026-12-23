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

/** firstOf reads a list as `who` and answers its first row's id. */
async function firstOf(page: Page, who: typeof ADMIN, path: string): Promise<string> {
  const response = await page.request.get(`${API}${path}`, {
    headers: await sharedApiAuth(page.request, who),
  });
  expect(response.ok(), `GET ${path}`).toBe(true);
  const body = (await response.json()) as { items: Item[] };
  expect(body.items.length, `GET ${path} is empty in the seed`).toBeGreaterThan(0);
  return body.items[0]!.id;
}

async function scan(page: Page, paths: readonly string[]) {
  for (const path of paths) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page).toHaveURL((url) => url.pathname === path);
      await expect(page.getByRole("main")).toBeVisible();
      await expectAccessible(page, path);
    });
  }
}

test("a student's pages", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page, GIA_BAO, /\/$/);
  const course = await firstOf(page, GIA_BAO, "/app/courses");
  await scan(page, [
    "/",
    "/classes",
    "/week",
    "/grades",
    "/learn",
    `/learn/courses/${course}`,
    "/messages",
    "/settings",
  ]);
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
  await scan(page, [
    "/teacher",
    "/teacher/calendar",
    "/teacher/messages",
    "/teacher/assignments",
    "/teacher/assignments/new",
    `/teacher/assignments/${assignment}`,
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
