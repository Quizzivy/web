import { expect, test, type Page } from "@playwright/test";
import { sessionAs, studentUser, stubApi } from "./support/api";
import { paper, type Session } from "./support/engine";
import type { components } from "../../src/lib/api/schema";

const KEY = "quizzivy.answer-draft.paper";
const PICKED = { q1: { type: "choice", optionIds: ["a"] } };

const ELSEWHERE = {
  status: 409,
  json: {
    error: {
      code: "SESSION_SUPERSEDED",
      message: "Bài làm này đã được mở ở nơi khác.",
      requestId: "req-1",
    },
  },
};

interface Backend {
  data: Session;
  offline: boolean;
  sessionId: string;
  answers: Session["answers"];
  calls: { call: "save" | "late" | "resume"; body: unknown }[];
}

function backend(): Backend {
  return {
    data: paper(),
    offline: false,
    sessionId: "session-1",
    answers: {},
    calls: [],
  };
}

function card(data: Session): components["schemas"]["StudentAssignmentCard"] {
  return {
    mode: "strict",
    id: data.attempt.assignmentId,
    testTitle: data.testTitle,
    status: "open",
    opensAt: data.attempt.startedAt,
    closesAt: data.attempt.deadlineAt,
    durationMinutes: 60,
    questionCount: data.questions.length,
    totalPoints: 3,
    attemptsUsed: 1,
    maxAttempts: 2,
    hasLiveAttempt: true,
    lastAttemptId: data.attempt.id,
    liveDeadlineAt: data.attempt.deadlineAt,
  };
}

function serve(page: Page, server: Backend) {
  const { data } = server;
  const session = (): Session => ({
    ...data,
    sessionId: server.sessionId,
    answers: server.answers,
  });
  return stubApi(page, {
    ...sessionAs(studentUser),
    "GET /app/classes": { body: { items: [] } },
    "GET /app/assignments": {
      body: { dueNow: [card(data)], upcoming: [], completed: [] },
    },
    "GET /app/attempts/paper": (route) => route.fulfill({ json: session() }),
    "PATCH /app/attempts/paper/answers": async (route) => {
      if (server.offline) {
        await route.abort("failed");
        return;
      }
      const body = route.request().postDataJSON() as {
        sessionId: string;
        answers?: Session["answers"];
      };
      server.calls.push({ call: "save", body });
      if (body.sessionId !== server.sessionId) {
        await route.fulfill(ELSEWHERE);
        return;
      }
      server.answers = { ...server.answers, ...body.answers };
      await route.fulfill({
        json: {
          serverTime: data.serverTime,
          savedAt: data.serverTime,
          deadlineAt: data.attempt.deadlineAt,
        },
      });
    },
    "POST /app/attempts/paper/late-answers": async (route) => {
      const body = route.request().postDataJSON() as { sessionId: string };
      server.calls.push({ call: "late", body });
      if (body.sessionId !== server.sessionId) {
        await route.fulfill(ELSEWHERE);
        return;
      }
      await route.fulfill({
        json: { receivedAt: data.attempt.deadlineAt, late: ["q1"], notKept: [] },
      });
    },
    "POST /app/assignments/assignment/attempts": async (route) => {
      server.calls.push({ call: "resume", body: route.request().postDataJSON() });
      server.sessionId = "session-2";
      await route.fulfill({ json: session() });
    },
    "POST /app/attempts/paper/events": { body: {} },
  });
}

function draftAnswers(page: Page) {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw === null ? null : (JSON.parse(raw) as { answers: unknown }).answers;
  }, KEY);
}

async function strand(page: Page, server: Backend) {
  await serve(page, server);
  await page.goto("/attempts/paper");
  await expect(page.getByRole("radio", { name: "Đáp án A" })).toBeVisible();
  server.offline = true;
  await page.locator("label").filter({ hasText: "Đáp án A" }).click();
  await expect.poll(() => draftAnswers(page)).toEqual(PICKED);
  await page.close();
  server.offline = false;
  server.calls = [];
}

async function continueFromHome(page: Page, server: Backend) {
  await serve(page, server);
  await page.goto("/");
  await page.getByRole("button", { name: "Tiếp tục làm bài" }).click();
  await expect(page).toHaveURL(/\/attempts\/paper$/);
  await expect(page.getByRole("radio", { name: "Đáp án A" })).toBeVisible();
}

test("answers a closed tab left are saved when the student continues from Home", async ({
  page,
  context,
}) => {
  const server = backend();
  await strand(page, server);

  const reopened = await context.newPage();
  await continueFromHome(reopened, server);

  expect(server.calls.slice(0, 2)).toEqual([
    { call: "save", body: { sessionId: "session-1", answers: PICKED } },
    { call: "resume", body: { resume: "paper" } },
  ]);
  await expect(reopened.getByRole("radio", { name: "Đáp án A" })).toBeChecked();
  await expect.poll(() => draftAnswers(reopened)).toBeNull();
});

test("answers one student left are still there after another has signed out on the computer", async ({
  page,
  context,
}) => {
  const server = backend();
  await strand(page, server);

  const next = await context.newPage();
  await stubApi(next, {
    ...sessionAs({
      ...studentUser,
      id: "018f0000-0000-7000-8000-00000000b002",
      fullName: "Lê Thu Hà",
    }),
    "GET /app/classes": { body: { items: [] } },
    "GET /app/assignments": { body: { dueNow: [], upcoming: [], completed: [] } },
    "POST /auth/logout": (route) => route.fulfill({ status: 204 }),
  });
  await next.goto("/");
  await next.getByRole("button", { name: /^Tài khoản của/ }).click();
  await next.getByRole("menuitem", { name: "Đăng xuất" }).click();
  await expect(next.getByLabel("Email")).toBeVisible();
  expect(await draftAnswers(next)).toEqual(PICKED);
  await next.close();

  const back = await context.newPage();
  await continueFromHome(back, server);
  expect(server.calls[0]).toEqual({
    call: "save",
    body: { sessionId: "session-1", answers: PICKED },
  });
  await expect(back.getByRole("radio", { name: "Đáp án A" })).toBeChecked();
});

test("a draft another device's takeover left behind is dropped, and the student is told", async ({
  page,
  context,
}) => {
  const server = backend();
  await strand(page, server);
  server.sessionId = "session-elsewhere";

  const reopened = await context.newPage();
  await continueFromHome(reopened, server);

  expect(server.calls.slice(0, 2)).toEqual([
    { call: "save", body: { sessionId: "session-1", answers: PICKED } },
    { call: "resume", body: { resume: "paper" } },
  ]);
  await expect(
    reopened.getByText(
      "Câu trả lời mới nhất của bạn ở câu 1 trên thiết bị này có thể chưa được lưu, vì bài đã được làm tiếp ở nơi khác. Hãy kiểm tra lại.",
    ),
  ).toBeVisible();
  await expect(reopened.getByRole("radio", { name: "Đáp án A" })).not.toBeChecked();
  await expect.poll(() => draftAnswers(reopened)).toBeNull();
});

test("a paper opened again after a takeover names the answers that stayed behind", async ({
  page,
  context,
}) => {
  const server = backend();
  await strand(page, server);
  server.sessionId = "session-2";

  const reopened = await context.newPage();
  await serve(reopened, server);
  await reopened.goto("/attempts/paper");

  await expect(
    reopened.getByText(
      "Câu trả lời mới nhất của bạn ở câu 1 trên thiết bị này có thể chưa được lưu, vì bài đã được làm tiếp ở nơi khác. Hãy kiểm tra lại.",
    ),
  ).toBeVisible();
  await expect(reopened.getByRole("radio", { name: "Đáp án A" })).not.toBeChecked();
  await expect(reopened.getByRole("radio", { name: "Đáp án A" })).toBeEnabled();
  await expect.poll(() => draftAnswers(reopened)).toBeNull();
});

test("answers a closed tab left go to the teacher once the time has run out, and Home says so", async ({
  page,
  context,
}) => {
  const server = backend();
  await strand(page, server);

  const reopened = await context.newPage();
  await reopened.clock.install({ time: Date.now() + 2 * 60 * 60_000 });
  await serve(reopened, server);
  await reopened.goto("/");

  await expect(
    reopened.getByText(
      "1 câu trả lời vừa gửi được cho giáo viên nhưng đến sau khi hết giờ nên chưa được tính điểm.",
    ),
  ).toBeVisible();
  expect(server.calls).toEqual([
    {
      call: "late",
      body: {
        sessionId: "session-1",
        answers: { q1: { answer: PICKED.q1, typedAt: expect.any(String) } },
      },
    },
  ]);
  expect(await draftAnswers(reopened)).toBeNull();
  await reopened.getByRole("button", { name: "Xem bài" }).click();
  await expect(reopened).toHaveURL(/\/attempts\/paper\/result$/);
});
