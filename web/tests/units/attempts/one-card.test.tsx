import type { ReactElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { http } from "msw";
import AttemptReviewPage from "@/features/attempts/pages/teacher/AttemptReviewPage";
import GradingPage from "@/features/attempts/pages/teacher/GradingPage";
import type { AttemptReview, GradingQueueItem } from "@/features/attempts/api";
import { setLocale } from "@/lib/i18n";
import { useAuthStore } from "@/stores/auth";
import { contractJson } from "@tests/support/contractResponse";
import { teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import {
  ASSIGNMENT_ID,
  ATTEMPT_ID,
  BASE,
  ESSAY_ID,
  STUDENT_ID,
  review,
} from "./fixtures";

const SECOND = "018f0000-0000-7000-8000-00000000aa03";
const NEXT = "Lưu & câu tiếp theo";

interface Mark {
  questionId: string;
  points: number;
  comment: string | null;
}

let marks: Map<string, Mark>;
let writes: Mark[];
let max: number;

const NAMES = { [ESSAY_ID]: "Tả buổi sáng.", [SECOND]: "Tả căn phòng." };
const OPEN = [ESSAY_ID, SECOND] as const;

function paper(): AttemptReview {
  const base = review();
  const written = base.questions.find((question) => question.id === ESSAY_ID)!;
  return {
    ...base,
    attempt: {
      ...base.attempt,
      score: { earned: 0, total: max * 2, pendingManual: 2 - marks.size },
    },
    questions: [
      base.questions[0]!,
      ...OPEN.map((id) => ({
        ...written,
        id,
        prompt: NAMES[id],
        points: max,
        sampleAnswer: "Đáp án mẫu ở đây.",
      })),
    ],
    answers: {
      ...base.answers,
      ...Object.fromEntries(
        OPEN.map((id) => [
          id,
          {
            answerVersion: 1,
            answer: { type: "text" as const, value: `Bài viết ${NAMES[id]}` },
            requiresManual: true,
            manualScore: marks.get(id)?.points ?? null,
            graderComment: marks.get(id)?.comment ?? null,
          },
        ]),
      ),
    },
  };
}

function queue(): GradingQueueItem[] {
  return OPEN.filter((id) => !marks.has(id)).map((id) => ({
    attemptId: ATTEMPT_ID,
    questionId: id,
    assignmentId: ASSIGNMENT_ID,
    assignmentTitle: "Unit 5",
    studentId: STUDENT_ID,
    studentName: "Nguyễn Đức Minh",
    questionNumber: id === ESSAY_ID ? 2 : 3,
    type: "short_answer",
    prompt: NAMES[id],
    answerVersion: 1,
    answer: { type: "text", value: `Bài viết ${NAMES[id]}` },
    points: max,
    score: null,
    comment: null,
    sampleAnswer: "Đáp án mẫu ở đây.",
  }));
}

beforeEach(async () => {
  await act(async () => setLocale("vi"));
  useAuthStore.getState().setSession("token", teacherUser);
  marks = new Map();
  writes = [];
  max = 1;
  server.use(
    http.get(`${BASE}/teacher/attempts/${ATTEMPT_ID}`, () =>
      contractJson("/teacher/attempts/{id}", "get", 200, paper()),
    ),
    http.get(`${BASE}/teacher/attempts`, () =>
      contractJson("/teacher/attempts", "get", 200, {
        items: [],
        total: 0,
        page: 1,
        pageSize: 100,
      }),
    ),
    http.get(`${BASE}/teacher/grading/queue`, () =>
      contractJson("/teacher/grading/queue", "get", 200, {
        items: queue(),
        groups: [
          {
            key: STUDENT_ID,
            kind: "student",
            label: "Nguyễn Đức Minh",
            sub: "Unit 5",
            remaining: queue().length,
          },
        ],
        answersRemaining: queue().length,
        studentsWaiting: 1,
      }),
    ),
    http.post(`${BASE}/teacher/attempts/${ATTEMPT_ID}/grade`, async ({ request }) => {
      const body = (await request.json()) as { items: Mark[] };
      for (const mark of body.items) {
        marks.set(mark.questionId, mark);
        writes.push(mark);
      }
      return contractJson("/teacher/attempts/{id}/grade", "post", 200, {
        earned: 1,
        total: max * 2,
        pendingManual: 2 - marks.size,
      });
    }),
  );
});

async function open(path: string, element: ReactElement, address: string) {
  const router = createMemoryRouter([{ path, element }], { initialEntries: [address] });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByText(NAMES[ESSAY_ID]!);
  return userEvent.setup({ delay: null });
}

const card = () => screen.getByRole("region", { name: "Câu trả lời đang chấm" });
const score = (value: string) =>
  within(card()).getByRole("button", { name: `Chấm ${value} điểm` });
const chosen = () =>
  within(card())
    .queryAllByRole("button", { name: /^Chấm [\d,]+ điểm$/ })
    .filter((button) => button.getAttribute("aria-pressed") === "true")
    .map((button) => button.getAttribute("data-score"));
const box = () => within(card()).getByRole("textbox", { name: /^Điểm \(0–/ });

describe.each([
  ["the queue", () => open("/teacher/grading", <GradingPage />, "/teacher/grading")],
  [
    "the paper's page",
    () =>
      open(
        "/teacher/attempts/:id",
        <AttemptReviewPage />,
        `/teacher/attempts/${ATTEMPT_ID}`,
      ),
  ],
])("the one grading card on %s (T-R11.20)", (_, mount) => {
  it("reads the key 1 as 1 point, and Enter saves it and opens the next answer without a click", async () => {
    const user = await mount();
    await user.keyboard("1");
    await waitFor(() => expect(chosen()).toEqual(["1"]));
    await user.keyboard("{Enter}");
    expect(await screen.findByText(NAMES[SECOND]!)).toBeVisible();
    expect(writes).toEqual([
      { questionId: ESSAY_ID, answerVersion: 1, points: 1, comment: null },
    ]);
    await waitFor(() => expect(score("0")).toBeEnabled());
    await user.keyboard("{Shift>}[Digit0]{/Shift}");
    await waitFor(() => expect(chosen()).toEqual(["0.5"]));
    await user.keyboard("{Enter}");
    await waitFor(() => expect(marks.get(SECOND)?.points).toBe(0.5));
  });

  it("does nothing for a key that is not a score of the question", async () => {
    const user = await mount();
    await user.keyboard("2");
    await user.keyboard("{Shift>}[Digit1]{/Shift}");
    expect(chosen()).toEqual([]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(writes).toEqual([]);
  });

  it("shows the same order, words, keys and ready-made comments", async () => {
    const user = await mount();
    const texts = [
      "Câu hỏi",
      "Câu trả lời của học viên",
      "Đáp án mẫu — chỉ bạn nhìn thấy",
      "Điểm",
      "Phím 0 hoặc 1 là điểm. Shift + 0 là 0,5.",
      "Nhận xét (không bắt buộc, học viên sẽ thấy)",
      "Kiểm tra chính tả",
      "Câu trả lời 1/2 của Minh",
    ].map((text) => within(card()).getByText(text));
    for (const [index, text] of texts.slice(1).entries())
      expect(
        texts[index]!.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Kiểm tra chính tả" }));
    expect(screen.getByLabelText(/^Nhận xét/)).toHaveValue("Kiểm tra chính tả.");
    expect(screen.queryByRole("button", { name: "Bỏ qua" })).toBeNull();
  });

  it("keeps digits and Enter as text in the comment, where Ctrl+Enter saves and goes on", async () => {
    const user = await mount();
    await user.keyboard("1");
    await waitFor(() => expect(chosen()).toEqual(["1"]));
    const comment = screen.getByLabelText(/^Nhận xét/);
    await waitFor(() => expect(comment).toBeEnabled());
    await user.click(comment);
    await user.keyboard("0 lỗi{Enter}J");
    expect(comment).toHaveValue("0 lỗi\nJ");
    expect(chosen()).toEqual(["1"]);
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(await screen.findByText(NAMES[SECOND]!)).toBeVisible();
    expect(marks.get(ESSAY_ID)).toEqual({
      questionId: ESSAY_ID,
      answerVersion: 1,
      points: 1,
      comment: "0 lỗi\nJ",
    });
  });

  it("says to pick a score when Enter finds none, however often it is pressed, and gives none", async () => {
    const user = await mount();
    await user.keyboard("{Enter}{Enter}{Enter}");
    expect(
      (await screen.findAllByText("Chọn điểm trước (phím 0–1).")).length,
    ).toBeGreaterThan(0);
    expect(chosen()).toEqual([]);
    expect(writes).toEqual([]);
  });

  it("moves with J, K and Previous without giving a score", async () => {
    const user = await mount();
    expect(screen.getByRole("button", { name: "Trước" })).toBeDisabled();
    await user.keyboard("j");
    expect(await screen.findByText(NAMES[SECOND]!)).toBeVisible();
    expect(screen.getByText("Câu trả lời 2/2 của Minh")).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Trước" })).toBeEnabled(),
    );
    await user.keyboard("k");
    expect(await screen.findByText(NAMES[ESSAY_ID]!)).toBeVisible();
    await user.keyboard("j");
    await user.click(await screen.findByRole("button", { name: "Trước" }));
    expect(await screen.findByText(NAMES[ESSAY_ID]!)).toBeVisible();
    expect(writes).toEqual([]);
  });

  it("has a button for each whole score up to 9 points, and the box holds the half point after Shift", async () => {
    max = 9;
    const user = await mount();
    expect(
      within(card()).getAllByRole("button", { name: /^Chấm \d điểm$/ }),
    ).toHaveLength(10);
    expect(box()).not.toHaveFocus();
    await user.keyboard("{Shift>}[Digit7]{/Shift}");
    await waitFor(() => expect(box()).toHaveValue("7,5"));
    expect(chosen()).toEqual([]);
    await waitFor(() => expect(box()).toBeEnabled());
    // The focus stays out of the box, so the next digit is a score again.
    await user.keyboard("8");
    await waitFor(() => expect(chosen()).toEqual(["8"]));
    expect(box()).toHaveValue("8");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(marks.get(ESSAY_ID)?.points).toBe(8));
    expect(await screen.findByText(NAMES[SECOND]!)).toBeVisible();
  });

  it("shows only the box above 9 points, focused when each answer opens, and Enter saves what it holds", async () => {
    max = 20;
    const user = await mount();
    expect(within(card()).queryByRole("button", { name: /^Chấm/ })).toBeNull();
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard("12,5{Enter}");
    expect(await screen.findByText(NAMES[SECOND]!)).toBeVisible();
    expect(writes).toEqual([
      { questionId: ESSAY_ID, answerVersion: 1, points: 12.5, comment: null },
    ]);
    await waitFor(() => expect(box()).toHaveFocus());
    expect(box()).toHaveValue("");
    await user.keyboard("21{Enter}");
    expect(await screen.findByText("Nhập điểm từ 0 đến 20.")).toBeVisible();
    expect(writes).toHaveLength(1);
  });

  it("gives the typed score with a click on Save & next, in one write", async () => {
    max = 20;
    const user = await mount();
    await user.type(box(), "7");
    await user.click(screen.getByRole("button", { name: NEXT }));
    expect(await screen.findByText(NAMES[SECOND]!)).toBeVisible();
    expect(writes).toEqual([
      { questionId: ESSAY_ID, answerVersion: 1, points: 7, comment: null },
    ]);
  });
});

it("goes on from an answer the paper already holds without writing it again", async () => {
  const user = await open(
    "/teacher/attempts/:id",
    <AttemptReviewPage />,
    `/teacher/attempts/${ATTEMPT_ID}`,
  );
  await user.keyboard("1{Enter}");
  expect(await screen.findByText(NAMES[SECOND]!)).toBeVisible();
  await user.keyboard("k");
  expect(await screen.findByText(NAMES[ESSAY_ID]!)).toBeVisible();
  await waitFor(() => expect(chosen()).toEqual(["1"]));
  await user.keyboard("{Enter}");
  expect(await screen.findByText(NAMES[SECOND]!)).toBeVisible();
  expect(writes).toHaveLength(1);
});

it("asks before J drops a score the paper has not saved", async () => {
  const user = await open(
    "/teacher/attempts/:id",
    <AttemptReviewPage />,
    `/teacher/attempts/${ATTEMPT_ID}`,
  );
  await user.keyboard("1j");
  const dialog = await screen.findByRole("dialog", {
    name: "Rời trang khi điểm chưa lưu?",
  });
  await user.click(within(dialog).getByRole("button", { name: "Ở lại" }));
  expect(chosen()).toEqual(["1"]);
  expect(writes).toEqual([]);
});
