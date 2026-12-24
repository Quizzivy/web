import { expect, test, type Page } from "@playwright/test";
import { anonymous, sessionAs, stubApi, studentUser } from "./support/api";
import { start } from "./support/engine";
import { assignment, classes } from "./support/student";

const listing = {
  "GET /app/classes": { body: { items: classes } },
  "GET /app/assignments": {
    body: { dueNow: [assignment(1, true)], upcoming: [], completed: [] },
  },
};

function addresses(page: Page) {
  const seen: string[] = [];
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) seen.push(frame.url());
  });
  return seen;
}

async function signOutFromClasses(page: Page) {
  await stubApi(page, {
    ...sessionAs(studentUser),
    ...listing,
    "POST /auth/logout": (route) => route.fulfill({ status: 204 }),
  });
  await page.goto("/");
  await page.getByRole("link", { name: "Lớp", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/classes");
  const seen = addresses(page);
  await page.getByRole("button", { name: /^Tài khoản của/ }).click();
  await page.getByRole("menuitem", { name: "Đăng xuất" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
  return seen;
}

test("signing out leaves no next on the sign-in address", async ({ page }) => {
  const seen = await signOutFromClasses(page);
  expect(seen.filter((url) => url.includes("next="))).toEqual([]);
  expect(new URL(page.url()).pathname).toBe("/login");
  expect(new URL(page.url()).search).toBe("");
});

test("Back after a sign-out leaves no next either", async ({ page }) => {
  const seen = await signOutFromClasses(page);
  const before = seen.length;
  await page.goBack();
  await expect
    .poll(() => seen.slice(before).some((url) => new URL(url).pathname === "/login"))
    .toBe(true);
  await expect(page.getByLabel("Email")).toBeVisible();
  expect(seen.filter((url) => url.includes("next="))).toEqual([]);
  expect(new URL(page.url()).search).toBe("");
});

test("a session that expired still returns the user to their page", async ({
  page,
}) => {
  await stubApi(page, {
    ...sessionAs(studentUser),
    ...listing,
    "GET /app/classes": {
      status: 401,
      body: {
        error: {
          code: "UNAUTHORIZED",
          message: "Phiên đăng nhập không hợp lệ.",
          requestId: "e2e",
        },
      },
    },
    "POST /auth/refresh": anonymous["POST /auth/refresh"]!,
  });
  await page.goto("/classes");
  await expect(page.getByText("Vui lòng đăng nhập lại")).toBeVisible();
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL("/login?next=%2Fclasses");
});

/** The other tab is on `path` with the student signed in; its addresses are collected from then on. */
async function otherTab(page: Page, path: string) {
  const other = await page.context().newPage();
  await stubApi(other, { ...sessionAs(studentUser), ...listing });
  await other.goto(path);
  await expect(other.getByRole("heading", { level: 1 })).toBeVisible();
  return { other, seen: addresses(other) };
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: /^Tài khoản của/ }).click();
  await page.getByRole("menuitem", { name: "Đăng xuất" }).click();
  await expect(page.getByLabel("Email")).toBeVisible();
}

// Quizzivy/web#4: on a shared computer the next student signed in on the tab
// left open, and landed on the first one's page. Only two real tabs of one
// browser show that the word crosses.
test("a sign-out signs out the browser's other tab, which offers no next", async ({
  page,
}) => {
  await stubApi(page, {
    ...sessionAs(studentUser),
    ...listing,
    "POST /auth/logout": (route) => route.fulfill({ status: 204 }),
  });
  await page.goto("/");
  const { other, seen } = await otherTab(page, "/classes");

  await signOut(page);

  await expect(other.getByLabel("Email")).toBeVisible();
  await expect(
    other.getByText("Bạn đã đăng xuất ở một tab khác của trình duyệt này."),
  ).toBeVisible();
  expect(seen.filter((url) => url.includes("next="))).toEqual([]);
  expect(new URL(other.url()).pathname + new URL(other.url()).search).toBe("/login");
});

test("a sign-out the server never answered leaves the other tab signed in", async ({
  page,
}) => {
  await stubApi(page, {
    ...sessionAs(studentUser),
    ...listing,
    "POST /auth/logout": (route) => route.abort("internetdisconnected"),
  });
  await page.goto("/");
  const { other } = await otherTab(page, "/classes");
  const heard = await other.evaluateHandle(() => {
    const users: string[] = [];
    new BroadcastChannel("quizzivy.signed-out").addEventListener(
      "message",
      (event: MessageEvent<{ userId: string }>) => users.push(event.data.userId),
    );
    return users;
  });
  const unanswered = page.waitForEvent("requestfailed", (request) =>
    request.url().endsWith("/auth/logout"),
  );
  await signOut(page);
  await unanswered;
  // A word about somebody else, sent after it, arrives: one about this user
  // would have come first.
  await page.evaluate(() =>
    new BroadcastChannel("quizzivy.signed-out").postMessage({ userId: "nobody" }),
  );
  await expect.poll(() => heard.jsonValue()).toEqual(["nobody"]);
  await expect(other.getByRole("heading", { level: 1 })).toBeVisible();
  expect(new URL(other.url()).pathname).toBe("/classes");
});

test("a test open in the other tab closes and leaves none of its answers behind", async ({
  page,
}) => {
  await stubApi(page, {
    ...sessionAs(studentUser),
    ...listing,
    "POST /auth/logout": (route) => route.fulfill({ status: 204 }),
  });
  await page.goto("/");
  const other = await page.context().newPage();
  await other.clock.install();
  await start(other);
  // The save never comes back, so the answer stays in the browser alone.
  await other.route("**/app/attempts/paper/answers", () => new Promise(() => {}));
  await other.locator("label").filter({ hasText: "Đáp án A" }).click();
  const drafts = () =>
    page.evaluate(() =>
      Object.keys(localStorage).filter((key) => key.includes("answer-draft")),
    );
  await expect.poll(drafts).toHaveLength(1);

  await signOut(page);

  await expect(other.getByLabel("Email")).toBeVisible();
  expect(new URL(other.url()).search).toBe("");
  // Far longer than the engine waits before it saves (FLUSH_DEBOUNCE_MS).
  await other.clock.fastForward("01:00");
  expect(await drafts()).toEqual([]);
});
