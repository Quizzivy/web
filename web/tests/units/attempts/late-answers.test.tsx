import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { http } from "msw";
import { Toaster } from "@/components/ui/sonner";
import type { LateAnswer } from "@/features/attempts/api";
import { lateAnswersOf } from "@/features/attempts/lateAnswers";
import AttemptReviewPage from "@/features/attempts/pages/teacher/AttemptReviewPage";
import { useAuthStore } from "@/stores/auth";
import { confirmDialog } from "@tests/support/confirmDialog";
import { teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import { contractJson } from "@tests/support/contractResponse";
import i18n from "@/lib/i18n";
import {
  ATTEMPT_ID,
  BASE,
  CHOICE_ID,
  ESSAY_ID,
  OPTION_A,
  OPTION_B,
  review,
} from "./fixtures";

type Paper = ReturnType<typeof review> & { lateAnswers?: Record<string, LateAnswer> };

const TITLE = "2 câu trả lời đến sau khi hết giờ";
const ACCEPT = "Chấp nhận 2 câu";
const DEADLINE = "2026-09-04T02:55:00Z";

function late(
  answer: LateAnswer["answer"],
  over: Partial<LateAnswer> = {},
): LateAnswer {
  return {
    answer,
    typedAt: "2026-09-04T02:51:00Z",
    receivedAt: "2026-09-04T03:07:00Z",
    lastHeardAt: "2026-09-04T02:48:00Z",
    resultReleased: false,
    acceptedAt: null,
    ...over,
  };
}

const lateChoice = late({ type: "choice", optionIds: [OPTION_B] });
const lateEssay = late(
  { type: "text", value: "I wake up at six and go for a run." },
  { typedAt: "2026-09-04T02:54:00Z" },
);

function timedOut(over: Partial<Paper> = {}): Paper {
  const base = review({ essayScore: 3 });
  return {
    ...base,
    attempt: { ...base.attempt, status: "timed_out", submittedAt: DEADLINE },
    lateAnswers: { [CHOICE_ID]: lateChoice, [ESSAY_ID]: lateEssay },
    ...over,
  };
}

let current: Paper;
let refused: { status: 409; code: string; message: string } | null;
let asked: unknown[];

function serve() {
  server.use(
    http.get(`${BASE}/teacher/attempts/${ATTEMPT_ID}`, () =>
      contractJson("/teacher/attempts/{id}", "get", 200, current),
    ),
    http.post(
      `${BASE}/teacher/attempts/${ATTEMPT_ID}/accept-late-answers`,
      async ({ request }) => {
        asked.push(await request.json());
        const path = "/teacher/attempts/{id}/accept-late-answers";
        if (refused !== null)
          return contractJson(path, "post", refused.status, {
            error: {
              code: refused.code,
              message: refused.message,
              requestId: "018f0000-0000-7000-8000-00000000dd01",
            },
          });
        const by = { acceptedAt: "2026-09-04T04:00:00Z", acceptedBy: "Trần Thị Bình" };
        current = timedOut({
          lateAnswers: {
            [CHOICE_ID]: {
              ...lateChoice,
              ...by,
              replaced: { type: "choice", optionIds: [OPTION_A] },
            },
            [ESSAY_ID]: { ...lateEssay, ...by },
          },
        });
        current.answers[CHOICE_ID] = {
          answerVersion: 2,
          answer: lateChoice.answer,
          autoScore: 0,
          requiresManual: false,
        };
        current.answers[ESSAY_ID] = {
          answerVersion: 2,
          answer: lateEssay.answer,
          requiresManual: true,
          manualScore: null,
        };
        return contractJson(path, "post", 200, {
          earned: 0,
          total: 10,
          pendingManual: 1,
        });
      },
    ),
  );
}

beforeEach(() => {
  current = timedOut();
  refused = null;
  asked = [];
  useAuthStore.getState().setSession("token", teacherUser);
  serve();
});

afterEach(async () => {
  useAuthStore.getState().clearSession();
  await i18n.changeLanguage("vi");
});

async function open() {
  const router = createMemoryRouter(
    [{ path: "/teacher/attempts/:id", element: <AttemptReviewPage /> }],
    { initialEntries: [`/teacher/attempts/${ATTEMPT_ID}`] },
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Nguyễn Đức Minh" });
  return userEvent.setup();
}

const summary = () => document.querySelector<HTMLElement>('[data-slot="late-answers"]');
const besides = () => document.querySelector<HTMLElement>('[data-slot="late-answer"]')!;
const facts = () =>
  Object.fromEntries(
    within(summary()!)
      .getAllByRole("term")
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]),
  );

describe("answers that arrived after the time ran out, in the teacher's review", () => {
  it("sets what the system recorded apart from what the student's device says", async () => {
    await open();
    expect(within(summary()!).getByRole("heading", { name: TITLE })).toBeVisible();
    expect(facts()).toEqual({
      "Tín hiệu cuối": "09:48, 04/09 · trước 7 phút",
      "Hết giờ": "09:55, 04/09",
      "Nhận được": "10:07, 04/09 · muộn 12 phút",
      "Gõ lần cuối": "09:51, 04/09 – 09:54, 04/09",
    });
    expect(
      within(summary()!).getByText("Máy của học viên báo, không kiểm chứng được"),
    ).toBeInTheDocument();
    expect(within(summary()!).queryByText(/học viên đã có thể xem/)).toBeNull();
  });

  it("shows the open question's late answer under the one that counts, and walks to the others", async () => {
    const user = await open();
    expect(within(besides()).getByText("Chưa tính điểm")).toBeInTheDocument();
    expect(within(besides()).getByText("Huế").nextSibling ?? besides()).toBeTruthy();
    expect(within(besides()).queryByText("Thủ đô của Việt Nam?")).toBeNull();
    expect(
      within(besides()).getByText(
        "Nhận lúc 10:07, 04/09. Máy của học viên báo gõ lúc 09:51, 04/09, không kiểm chứng được.",
      ),
    ).toBeInTheDocument();

    await user.click(within(summary()!).getByRole("button", { name: "Câu 2" }));
    expect(
      within(besides()).getByText("I wake up at six and go for a run."),
    ).toBeInTheDocument();
    expect(screen.getByText("I usually wake up at six o'clock.")).toBeInTheDocument();
  });

  it("warns when the student could already read something of the result", async () => {
    current = timedOut({
      lateAnswers: {
        [CHOICE_ID]: { ...lateChoice, resultReleased: true, typedAt: null },
        [ESSAY_ID]: { ...lateEssay, typedAt: null },
      },
    });
    await open();
    expect(
      within(summary()!).getByText(
        "Khi câu trả lời cho câu 1 đến, học viên đã có thể xem điểm từng câu, đáp án, lời giải hoặc lời thoại của bài.",
      ),
    ).toBeInTheDocument();
    expect(facts()["Gõ lần cuối"]).toBe("Không báo giờ gõ");
    expect(
      within(besides()).getByText(
        "Nhận lúc 10:07, 04/09. Máy của học viên không báo giờ gõ.",
      ),
    ).toBeInTheDocument();
  });

  it("asks before it accepts them all, then says who did and what they replaced", async () => {
    const user = await open();
    await user.click(within(summary()!).getByRole("button", { name: ACCEPT }));
    const dialog = await confirmDialog();
    expect(dialog).toHaveAccessibleName("Chấp nhận 2 câu trả lời đến muộn?");
    expect(dialog).toHaveTextContent("ở câu 1, 2 và điểm được tính lại");
    expect(dialog).toHaveTextContent("Câu tự luận trong số này sẽ chờ bạn chấm.");
    expect(dialog).toHaveTextContent("Việc này được ghi vào nhật ký hoạt động.");
    expect(asked).toEqual([]);

    await user.click(within(dialog).getByRole("button", { name: ACCEPT }));
    expect(
      await screen.findByText("Đã chấp nhận 2 câu trả lời. Điểm đã được tính lại."),
    ).toBeInTheDocument();
    expect(asked).toEqual([{ questionIds: [CHOICE_ID, ESSAY_ID] }]);

    expect(
      await screen.findByText(
        "Câu 1, 2 đến sau khi hết giờ và đã được Trần Thị Bình chấp nhận lúc 11:00, 04/09.",
      ),
    ).toBeInTheDocument();
    expect(summary()).toBeNull();
    await user.click(screen.getByRole("button", { name: /^Câu 1,/ }));
    const card = within(besides());
    expect(
      card.getByRole("heading", { name: "Câu trả lời ở trên đến sau khi hết giờ" })
        .nextSibling,
    ).toHaveTextContent("Đã chấp nhận");
    const replaced = "Câu trả lời đúng giờ trước đó, không còn tính";
    expect(
      card.getByRole("heading", { name: replaced }).parentElement,
    ).toHaveTextContent("Hà Nội");

    await user.click(screen.getByRole("button", { name: /^Câu 2,/ }));
    expect(
      within(besides()).getByText("Trước đó học viên bỏ trống câu này."),
    ).toBeInTheDocument();
    expect(within(besides()).queryByText(replaced)).toBeNull();
  });

  it("accepts nothing when the teacher goes back", async () => {
    const user = await open();
    await user.click(within(summary()!).getByRole("button", { name: ACCEPT }));
    await user.click(
      within(await confirmDialog()).getByRole("button", {
        name: "Huỷ",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(asked).toEqual([]);
    expect(summary()).not.toBeNull();
  });

  it("keeps the dialog open and says why when the server refuses", async () => {
    refused = {
      status: 409,
      code: "ANSWER_REMOVED",
      message: "Câu trả lời này đã được xoá nên không thể chấp nhận.",
    };
    const user = await open();
    await user.click(within(summary()!).getByRole("button", { name: ACCEPT }));
    const dialog = await confirmDialog();
    await user.click(within(dialog).getByRole("button", { name: ACCEPT }));
    expect(await within(dialog).findByText(refused.message)).toBeInTheDocument();
  });

  it("shows the answers to a teacher who may not grade, and no way to accept", async () => {
    useAuthStore.getState().setSession("token", {
      ...teacherUser,
      permissions: teacherUser.permissions.filter((key) => key !== "teaching.grading"),
    });
    await open();
    expect(within(summary()!).getByRole("heading", { name: TITLE })).toBeVisible();
    expect(screen.queryByRole("button", { name: ACCEPT })).toBeNull();
    expect(summary()).toHaveTextContent(
      "Chưa tính điểm. Câu trả lời đang tính ở các câu này vẫn giữ nguyên.",
    );
  });

  it("offers nothing on a voided attempt, and still shows what arrived", async () => {
    const base = timedOut();
    current = { ...base, attempt: { ...base.attempt, status: "voided" } };
    await open();
    expect(summary()).toBeNull();
    expect(within(besides()).getByText("Chưa tính điểm")).toBeInTheDocument();
  });

  it("draws nothing on a paper without any", async () => {
    current = review();
    await open();
    expect(summary()).toBeNull();
    expect(besides()).toBeNull();
  });
});

describe("reading a paper's late answers", () => {
  it("does not wait for one the retention policy removed, and groups those accepted together", () => {
    const first = { acceptedAt: "2026-09-04T04:00:00Z", acceptedBy: "Trần Thị Bình" };
    const base = review();
    expect(
      lateAnswersOf({
        questions: base.questions,
        lateAnswers: { [CHOICE_ID]: late(null, { answerRemoved: true }) },
      }),
    ).toEqual({ waiting: [], accepted: [] });
    const { accepted } = lateAnswersOf({
      questions: base.questions,
      lateAnswers: {
        [CHOICE_ID]: { ...lateChoice, ...first },
        [ESSAY_ID]: { ...lateEssay, acceptedAt: "2026-09-04T03:30:00Z" },
      },
    });
    expect(
      accepted.map(({ by, entries }) => [by, entries.map(({ number }) => number)]),
    ).toEqual([
      [null, [2]],
      ["Trần Thị Bình", [1]],
    ]);
  });
});
