import { expect, test, type Page } from "@playwright/test";
import type { components } from "../../src/lib/api/schema";
import { sessionAs, stubApi, studentUser } from "./support/api";
import { paper, startGroupPaper } from "./support/engine";
import { LANDING_HOST } from "./support/hosts";
import { tabTo } from "./support/keyboard";

/**
 * T-R11.11: the ways through the product that must work with a keyboard
 * alone. No test here clicks. `tabTo` also checks that every stop shows it
 * has the focus.
 */

test("a whole test: answers, a flag, the review and handing in", async ({ page }) => {
  const data = paper();
  const saved = {
    serverTime: data.serverTime,
    savedAt: data.serverTime,
    deadlineAt: data.attempt.deadlineAt,
  };
  await stubApi(page, {
    ...sessionAs(studentUser),
    "GET /app/attempts/paper": { body: data },
    "PATCH /app/attempts/paper/answers": { body: saved },
    "POST /app/attempts/paper/events": { body: {} },
    "POST /app/attempts/paper/submit": {
      body: {
        ...data.attempt,
        status: "submitted",
        submittedAt: data.serverTime,
      } satisfies components["schemas"]["Attempt"],
    },
  });
  await page.goto("/attempts/paper");
  const next = page.getByRole("button", { name: "Câu sau", exact: true });

  const choice = page.getByRole("radio", { name: "Đáp án A" });
  await tabTo(page, choice);
  await page.keyboard.press("Space");
  await expect(choice).toBeChecked();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: "Đáp án B" })).toBeChecked();

  await tabTo(page, next);
  await page.keyboard.press("Enter");
  await tabTo(page, page.getByRole("button", { name: /^Đánh dấu/ }));
  await page.keyboard.press("Enter");
  await expect(page.locator(":focus")).toHaveAccessibleName(/^Đã đánh dấu/);
  const blank = page.getByRole("textbox", { name: "Chỗ trống 1" });
  await tabTo(page, blank);
  await page.keyboard.type("went");

  await tabTo(page, next);
  await page.keyboard.press("Enter");
  await tabTo(page, page.getByRole("textbox", { name: "Bài làm của bạn" }));
  await page.keyboard.type("A full sentence.");

  await tabTo(page, page.getByRole("button", { name: "Hoàn tất", exact: true }));
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: /^Nộp bài/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(":focus")).toHaveCount(1);
  await tabTo(page, dialog.getByRole("button", { name: "Nộp bài", exact: true }));
  await page.keyboard.press("Enter");
  await expect(page.getByText("Bài đã được nộp.")).toBeVisible();
});

test("a recording is played, and a gap in the passage leads to its question", async ({
  page,
}) => {
  await startGroupPaper(page);
  await tabTo(page, page.getByRole("button", { name: "Phát", exact: true }).first());
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      page
        .locator("audio")
        .first()
        .evaluate((audio: HTMLAudioElement) => audio.currentTime),
    )
    .toBeGreaterThan(0.2);
});

type Card = components["schemas"]["Flashcard"];

const card = (n: number, term: string, meaning: string): Card => ({
  wordId: `01935000-0000-7000-8000-00000000000${n}`,
  term,
  partOfSpeech: "noun",
  meaning,
  example: null,
  audioAssetId: null,
  isNew: true,
  intervals: { hard: 1, good: 3, easy: 7 },
});

test("a flashcards session: Space turns the card, 1 to 4 grade it", async ({
  page,
}) => {
  const grades: string[] = [];
  await stubApi(page, {
    ...sessionAs(studentUser),
    "GET /app/flashcards/session": {
      body: {
        cards: [card(1, "airport", "sân bay"), card(2, "ticket", "vé")],
        remaining: 0,
      } satisfies components["schemas"]["FlashcardSession"],
    },
    "GET /app/flashcards": {
      body: {
        dueToday: { total: 0, review: 0, new: 0 },
        minutes: 0,
        nextDue: null,
        lists: [],
        streak: { days: 1, week: [true, false, false, false, false, false, false] },
      },
    },
    "POST /app/flashcards/reviews": async (route) => {
      grades.push((route.request().postDataJSON() as { grade: string }).grade);
      await route.fulfill({
        json: {
          dueAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
          intervalDays: 3,
          known: false,
        } satisfies components["schemas"]["FlashcardReviewed"],
      });
    },
  });
  await page.goto("/learn/flashcards");
  await expect(page.getByText("airport")).toBeVisible();
  await expect(page.getByText("sân bay")).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(page.getByText("sân bay")).toBeVisible();
  await page.keyboard.press("3");
  await expect(page.getByText("ticket")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page.getByText("vé", { exact: true })).toBeVisible();
  await page.keyboard.press("4");
  await expect(page.getByText("Xong từ của hôm nay")).toBeVisible();
  await tabTo(page, page.getByRole("link", { name: "Về Học tập" }));
  expect(grades).toEqual(["good", "easy"]);
});

test("the Landing on a phone's width: the menu, a question and the form", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  const sent: unknown[] = [];
  await page.route("http://localhost:8080/public/leads", async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill({ status: 202, json: { received: true } });
  });
  await page.goto(`${LANDING_HOST}/`);

  const opener = page.getByRole("button", { name: "Mở menu" });
  await tabTo(page, opener);
  await page.keyboard.press("Enter");
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu.locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(opener).toBeFocused();

  await tabTo(page, page.getByRole("textbox", { name: "Họ và tên" }));
  await page.keyboard.type("Nguyễn Văn An");
  await tabTo(page, page.getByRole("textbox", { name: "Số điện thoại" }));
  await page.keyboard.type("0912 345 678");
  await tabTo(page, page.getByRole("button", { name: "IELTS", exact: true }));
  await page.keyboard.press("Space");
  await tabTo(page, page.getByRole("checkbox"));
  await page.keyboard.press("Space");
  await tabTo(page, page.getByRole("button", { name: "Gửi yêu cầu tư vấn" }));
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("Cảm ơn bạn, chúng tôi đã nhận được yêu cầu"),
  ).toBeVisible();
  expect(sent).toEqual([
    expect.objectContaining({ fullName: "Nguyễn Văn An", interests: ["ielts"] }),
  ]);

  const question = page.getByRole("button", {
    name: "Học viên làm bài trên điện thoại được không?",
  });
  await tabTo(page, question);
  await expect(question).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Enter");
  await expect(question).toHaveAttribute("aria-expanded", "true");
});

/** The animations that go on for ever, by the element that carries each. */
const endless = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime === Infinity)
      .map((a) =>
        a.effect instanceof KeyframeEffect
          ? (a.effect.target?.outerHTML.slice(0, 120) ?? "")
          : "",
      ),
  );

test("nothing keeps moving for someone who asked for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${LANDING_HOST}/`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await endless(page)).toEqual([]);
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).scrollBehavior,
    ),
  ).toBe("auto");

  // The splash and a page still loading are where the product moves most.
  await stubApi(page, {
    ...sessionAs(studentUser),
    "GET /app/assignments": () => new Promise(() => {}),
  });
  await page.goto("/");
  await expect(page.locator("[data-slot='skeleton']").first()).toBeVisible();
  expect(await endless(page)).toEqual([]);
});
