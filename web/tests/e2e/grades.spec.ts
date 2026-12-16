import { expect, test, type Page } from "@playwright/test";
import { sessionAs, studentUser, stubApi } from "./support/api";
import { classes, fits, gradedResult } from "./support/student";
import type { components } from "../../src/lib/api/schema";

type Grades = components["schemas"]["StudentGrades"];
type Item = components["schemas"]["StudentGradeItem"];

const EVENING = {
  id: "018f0000-0000-7000-8000-0000000000c1",
  name: "IELTS 6.5 Evening",
};
const FOUNDATION = {
  id: "018f0000-0000-7000-8000-0000000000c2",
  name: "IELTS Foundation A",
};

function item(
  n: number,
  title: string,
  cls: typeof EVENING,
  submittedAt: string,
  shown?: Pick<Item, "score" | "max" | "percent" | "band">,
): Item {
  return {
    assignmentId: `018f0000-0000-7000-8000-0000000000${10 + n}`,
    attemptId: n === 1 ? gradedResult.attempt.id : `attempt-${n}`,
    title,
    class: cls,
    submittedAt,
    display: shown === undefined ? "submitted" : "score",
    ...shown,
  };
}

/** The deck's results, newest first, the second held back by its teacher. */
const FIRST: Item[] = [
  item(1, "Writing Task 1 Practice", EVENING, "2025-09-21T03:00:00Z", {
    score: 6,
    max: 9,
    percent: 67,
    band: 6,
  }),
  item(2, "Mock test 2 · Reading", EVENING, "2025-09-20T03:00:00Z"),
  item(3, "Unit 3 · Grammar check", FOUNDATION, "2025-09-19T03:00:00Z", {
    score: 8,
    max: 10,
    percent: 80,
  }),
  { ...item(4, "Reading · TFNG Practice A", EVENING, "2025-09-17T03:00:00Z") },
  item(5, "Unit 2 · Listening: Numbers", FOUNDATION, "2025-09-16T03:00:00Z", {
    score: 17,
    max: 20,
    percent: 85,
  }),
];
FIRST[3]!.display = "pending";
const MORE: Item[] = [
  item(6, "Vocabulary check · Unit 1", FOUNDATION, "2025-09-11T03:00:00Z", {
    score: 13,
    max: 15,
    percent: 87,
  }),
];

const GRADES: Grades = {
  classes: [EVENING, FOUNDATION],
  average: 78,
  skills: [
    { skill: "grammar", percent: 80 },
    { skill: "vocabulary", percent: 87 },
    { skill: "listening", percent: 85 },
    { skill: "writing", percent: 67 },
  ],
  items: FIRST,
  nextBefore: FIRST.at(-1)!.submittedAt,
};

/** open signs the student in and opens Grades, answering its read by cursor and class. */
async function open(page: Page, width: number) {
  const reads: string[] = [];
  await page.setViewportSize({ width, height: 900 });
  await stubApi(page, {
    ...sessionAs(studentUser),
    "GET /app/classes": { body: { items: classes } },
    "GET /app/assignments": { body: { dueNow: [], upcoming: [], completed: [] } },
    "GET /me/summary": { body: { unreadNotifications: 0, unreadMessages: 0 } },
    "GET /app/attempts/result/result": { body: gradedResult },
    "GET /app/grades": async (route) => {
      const url = new URL(route.request().url());
      reads.push(url.search);
      const body: Grades = url.searchParams.has("before")
        ? { ...GRADES, items: MORE, nextBefore: null }
        : GRADES;
      await route.fulfill({ json: body });
    },
  });
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Điều hướng chính" })
    .getByRole("link", { name: "Điểm số" })
    .click();
  await expect(page).toHaveURL(/\/grades$/);
  await expect(page.getByRole("heading", { level: 1, name: "Điểm số" })).toBeVisible();
  return reads;
}

/** columns counts the tiles in the first row of the figures. */
async function columns(page: Page) {
  const tops = await page
    .getByRole("progressbar")
    .evaluateAll((bars) =>
      bars
        .filter((bar) => bar.closest("li") === null)
        .map((bar) => Math.round(bar.parentElement!.getBoundingClientRect().top)),
    );
  return tops.filter((top) => top === tops[0]).length;
}

for (const width of [360, 1280]) {
  test(`Grades lists the results and their figures at ${width}px`, async ({ page }) => {
    const reads = await open(page, width);
    const rows = page.getByRole("main").getByRole("list").getByRole("link");
    await expect(rows).toHaveCount(5);
    expect(await columns(page)).toBe(width < 760 ? 2 : 4);
    await expect(
      page.getByRole("group", { name: "Lớp" }).getByRole("button"),
    ).toHaveText(["Tất cả lớp", "IELTS 6.5 Evening", "IELTS Foundation A"]);
    await expect(rows.nth(1)).toContainText("Đã nộp");
    await expect(rows.nth(1).getByRole("progressbar")).toHaveCount(0);
    await expect(rows.nth(3)).toContainText("Chờ chấm");
    const page960 = await page
      .getByRole("heading", { level: 1 })
      .evaluate((heading) => heading.parentElement!.parentElement!.clientWidth);
    expect(page960).toBeLessThanOrEqual(960);
    await fits(page);

    await page.getByRole("button", { name: "Xem thêm" }).click();
    await expect(rows).toHaveCount(6);
    await expect(page.getByRole("button", { name: "Xem thêm" })).toHaveCount(0);
    expect(reads.map((read) => new URLSearchParams(read).get("before"))).toEqual([
      null,
      FIRST.at(-1)!.submittedAt,
    ]);

    await rows.first().click();
    await expect(page).toHaveURL(/\/attempts\/result\/result$/);
  });
}

test("a class tab writes the address, and the address chooses the class", async ({
  page,
}) => {
  const reads = await open(page, 1280);
  await page
    .getByRole("group", { name: "Lớp" })
    .getByRole("button", { name: "IELTS Foundation A" })
    .click();
  await expect(page).toHaveURL(new RegExp(`/grades\\?class=${FOUNDATION.id}$`));
  await expect
    .poll(() => new URLSearchParams(reads.at(-1)).get("classId"))
    .toBe(FOUNDATION.id);

  await page.reload();
  await expect(
    page
      .getByRole("group", { name: "Lớp" })
      .getByRole("button", { name: "IELTS Foundation A" }),
  ).toHaveAttribute("aria-pressed", "true");
});
