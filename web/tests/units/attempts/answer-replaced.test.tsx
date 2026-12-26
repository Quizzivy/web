import type { ReactElement } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { http } from "msw";
import AttemptReviewPage from "@/features/attempts/pages/teacher/AttemptReviewPage";
import GradingPage from "@/features/attempts/pages/teacher/GradingPage";
import type { AttemptReview } from "@/features/attempts/api";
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

const SHORT = "Tôi dậy";
const LATE = "Tôi dậy lúc 6 giờ, rồi chạy bộ.";
const REFUSAL =
  "Câu trả lời này vừa được thay bằng câu trả lời đến muộn, nên điểm chưa được lưu. Hãy đọc lại rồi chấm.";

interface Mark {
  questionId: string;
  answerVersion?: number;
  points: number;
  comment: string | null;
}

/** The version of the answer that counts: 2 once another teacher accepts the late one. */
let version: number;
let writes: Mark[];
let saved: Mark | null;
/** Whether the paper closed with nothing written for the question. */
let blank: boolean;

const text = () => (version === 1 ? SHORT : LATE);
const accept = () => {
  version = 2;
  saved = null;
};

function paper(): AttemptReview {
  const base = review();
  const others = Object.fromEntries(
    Object.entries(base.answers).filter(([id]) => id !== ESSAY_ID),
  );
  return {
    ...base,
    questions: base.questions.map((question) =>
      question.id === ESSAY_ID ? { ...question, type: "short_answer" } : question,
    ),
    answers:
      blank && version === 1
        ? others
        : {
            ...others,
            [ESSAY_ID]: {
              answerVersion: version,
              answer: { type: "text", value: text() },
              requiresManual: true,
              manualScore: saved?.points ?? null,
              graderComment: saved?.comment ?? null,
            },
          },
  };
}

beforeEach(async () => {
  await act(async () => setLocale("vi"));
  useAuthStore.getState().setSession("token", teacherUser);
  version = 1;
  writes = [];
  saved = null;
  blank = false;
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
        items: saved
          ? []
          : [
              {
                attemptId: ATTEMPT_ID,
                questionId: ESSAY_ID,
                assignmentId: ASSIGNMENT_ID,
                assignmentTitle: "Unit 5",
                studentId: STUDENT_ID,
                studentName: "Nguyễn Đức Minh",
                questionNumber: 2,
                type: "short_answer",
                prompt: "Viết 2–3 câu tả thói quen buổi sáng.",
                answerVersion: version,
                answer: { type: "text", value: text() },
                points: 5,
                score: null,
                comment: null,
              },
            ],
        groups: [],
        answersRemaining: saved ? 0 : 1,
        studentsWaiting: saved ? 0 : 1,
      }),
    ),
    http.get(`${BASE}/teacher/assignments/${ASSIGNMENT_ID}/answers`, () =>
      contractJson("/teacher/assignments/{id}/answers", "get", 200, {
        question: paper().questions[1],
        questionNumber: 2,
        questionCount: 2,
        manualQuestionIds: [ESSAY_ID],
        items: [
          {
            attemptId: ATTEMPT_ID,
            studentId: STUDENT_ID,
            studentName: "Nguyễn Đức Minh",
            attemptNo: 1,
            answerVersion: version,
            answer: { type: "text", value: text() },
            manualScore: saved?.points ?? null,
            graderComment: saved?.comment ?? null,
          },
        ],
      }),
    ),
    http.post(`${BASE}/teacher/attempts/${ATTEMPT_ID}/grade`, async ({ request }) => {
      const mark = ((await request.json()) as { items: Mark[] }).items[0]!;
      writes.push(mark);
      if (mark.answerVersion !== version)
        return contractJson("/teacher/attempts/{id}/grade", "post", 409, {
          error: {
            code: "STALE_WRITE",
            message: REFUSAL,
            requestId: "018f0000-0000-7000-8000-00000000dd01",
            details: { questionIds: [ESSAY_ID] },
          },
        });
      saved = mark;
      return contractJson("/teacher/attempts/{id}/grade", "post", 200, {
        earned: 5 + mark.points,
        total: 10,
        pendingManual: 0,
      });
    }),
  );
});

async function open(path: string, element: ReactElement, address: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path, element }], { initialEntries: [address] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  const user = userEvent.setup({ delay: null });
  if (saved || blank)
    await user.click(await screen.findByRole("button", { name: /^Câu 2,/ }));
  if (!blank) await screen.findByText(SHORT);
  return { user, client };
}

const openQueue = () => open("/teacher/grading", <GradingPage />, "/teacher/grading");
const openPaper = () =>
  open(
    "/teacher/attempts/:id",
    <AttemptReviewPage />,
    `/teacher/attempts/${ATTEMPT_ID}`,
  );

const card = () => screen.getByRole("region", { name: "Câu trả lời đang chấm" });
const comment = () =>
  card().querySelector<HTMLTextAreaElement>("textarea[data-grading-comment]")!;
const score = (points: number) =>
  within(card()).getByRole("button", { name: `Chấm ${points} điểm` });
const chosen = () =>
  within(card())
    .queryAllByRole("button", { name: /^Chấm [\d,]+ điểm$/, pressed: true })
    .map((button) => button.getAttribute("data-score"));

type User = Awaited<ReturnType<typeof open>>["user"];

/** The queue writes a chosen score at once; the paper's page when it goes on. */
const choose = (user: User, points: number) => user.click(score(points));
const chooseAndSave = async (user: User, points: number) => {
  await choose(user, points);
  await user.click(screen.getByRole("button", { name: "Lưu & câu tiếp theo" }));
};

describe.each([
  ["the queue", openQueue, choose],
  ["the paper's page", openPaper, chooseAndSave],
])(
  "an answer a late one replaced while it was being marked, in %s",
  (_, page, give) => {
    it("saves nothing, says why, and shows the new answer without the mark but with the comment", async () => {
      const { user } = await page();
      await user.type(comment(), "Viết dài hơn nhé");
      accept();
      await give(user, 3);

      expect(await screen.findByText(LATE)).toBeInTheDocument();
      expect(screen.getByRole("alert")).toHaveTextContent(REFUSAL);
      expect(screen.queryByText(SHORT)).toBeNull();
      expect(chosen()).toEqual([]);
      expect(comment()).toHaveValue("Viết dài hơn nhé");
      expect(saved).toBeNull();
      expect(writes.map((mark) => mark.answerVersion)).toEqual([1]);

      await give(user, 4);
      await waitFor(() =>
        expect(saved).toEqual({
          questionId: ESSAY_ID,
          answerVersion: 2,
          points: 4,
          comment: "Viết dài hơn nhé",
        }),
      );
    });

    it("drops the mark and keeps the comment too when it is read again before a save", async () => {
      const { user, client } = await page();
      await user.type(comment(), "Viết dài hơn nhé");
      accept();
      await act(async () => client.invalidateQueries());

      expect(await screen.findByText(LATE)).toBeInTheDocument();
      expect(comment()).toHaveValue("Viết dài hơn nhé");
      expect(chosen()).toEqual([]);
      expect(writes).toEqual([]);
    });
  },
);

it("in the queue, takes away the mark an answer had before a late one replaced it", async () => {
  const { user, client } = await openQueue();
  await user.click(score(3));
  await waitFor(() => expect(saved).toMatchObject({ points: 3, answerVersion: 1 }));
  expect(chosen()).toEqual(["3"]);
  accept();
  await act(async () => client.invalidateQueries());

  expect(await screen.findByText(LATE)).toBeInTheDocument();
  expect(chosen()).toEqual([]);
  expect(comment()).toHaveValue("");
});

it("on the paper's page, a saved comment goes with the answer it was written for", async () => {
  saved = { questionId: ESSAY_ID, points: 3, comment: "Ngắn quá" };
  const { client } = await openPaper();
  expect(comment()).toHaveValue("Ngắn quá");
  accept();
  await act(async () => client.invalidateQueries());

  expect(await screen.findByText(LATE)).toBeInTheDocument();
  expect(comment()).toHaveValue("");
  expect(chosen()).toEqual([]);
  expect(screen.queryByText(/chấm ở nơi khác/)).toBeNull();
});

it("on the paper's page, a mark for a question left blank does not go to the late answer accepted there", async () => {
  blank = true;
  const { user } = await openPaper();
  accept();
  await chooseAndSave(user, 0);

  expect(await screen.findByText(LATE)).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent(REFUSAL);
  expect(writes.map((mark) => mark.answerVersion)).toEqual([1]);
  expect(saved).toBeNull();
  expect(chosen()).toEqual([]);
});

it("by question, clears the row's points, keeps focus in its box and saves the next mark for the new answer", async () => {
  const { user } = await openPaper();
  await user.click(screen.getByRole("button", { name: "Chấm theo câu hỏi" }));
  const box = await screen.findByRole("spinbutton");
  accept();
  await user.type(box, "3{Enter}");

  expect(await screen.findByText(LATE)).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent(REFUSAL);
  expect(box).toBeInTheDocument();
  expect(box).toHaveValue(null);
  expect(box).toHaveFocus();
  expect(saved).toBeNull();

  await user.type(box, "4{Enter}");
  await waitFor(() => expect(saved).toMatchObject({ answerVersion: 2, points: 4 }));
});
