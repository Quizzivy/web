import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { http } from "msw";
import type { AttemptResult, ResultQuestion } from "@/features/results/api";
import ResultPage from "@/features/results/pages/ResultPage";
import { server } from "@tests/support/server";
import { contractJson } from "@tests/support/contractResponse";
import "@/lib/i18n";
import {
  ATTEMPT_ID,
  BASE,
  assignmentCard,
  choice,
  essay,
  matching,
  scored,
} from "./fixtures";

const RECEIVED = "2026-08-26T13:31:00Z";
const COLOURS = ["đỏ", "xanh", "vàng"];
let current: AttemptResult;

function late(
  question: ResultQuestion,
  answer: ResultQuestion["answer"],
  over: Partial<NonNullable<ResultQuestion["lateAnswer"]>> = {},
): ResultQuestion {
  return {
    ...question,
    lateAnswer: {
      answer: answer ?? null,
      receivedAt: RECEIVED,
      accepted: false,
      ...over,
    },
  };
}

function picked(question: ResultQuestion, index: number): ResultQuestion["answer"] {
  return { type: "choice", optionIds: [question.options![index]!.id] };
}

beforeEach(() => {
  server.use(
    http.get(`${BASE}/app/attempts/${ATTEMPT_ID}/result`, () =>
      contractJson("/app/attempts/{id}/result", "get", 200, current),
    ),
    http.get(`${BASE}/app/assignments`, () =>
      contractJson("/app/assignments", "get", 200, {
        dueNow: [],
        upcoming: [],
        completed: [assignmentCard()],
      }),
    ),
  );
});

async function open(questions: ResultQuestion[]) {
  current = scored(questions);
  const router = createMemoryRouter(
    [{ path: "/attempts/:attemptId/result", element: <ResultPage /> }],
    { initialEntries: [`/attempts/${ATTEMPT_ID}/result`] },
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { level: 1 });
}

const item = (question: ResultQuestion) =>
  within(document.getElementById(`result-question-${question.id}`)!);

describe("answers that arrived after the time ran out, on the student's result", () => {
  it("names the questions, and shows the late answer under the one that counts", async () => {
    const first = choice(1, COLOURS, [0], { earned: 0 });
    const third = choice(3, COLOURS, null, { earned: 0 });
    await open([
      late(first, picked(first, 1)),
      choice(2, COLOURS, [2], { earned: 1 }),
      late(third, picked(third, 2)),
    ]);

    expect(
      screen.getByText(
        "Câu trả lời mới nhất của bạn ở câu 1, 3 đến sau khi hết giờ nên chưa được tính điểm. Giáo viên vẫn đọc được và có thể tính điểm cho bạn.",
      ),
    ).toBeInTheDocument();
    const answers = document.querySelectorAll('[data-slot="late-given"]');
    expect([...answers].map((node) => node.textContent)).toEqual([
      "Đến sau khi hết giờ, chưa tính điểm: xanh",
      "Đến sau khi hết giờ, chưa tính điểm: vàng",
    ]);
    expect(item(first).getByText("đỏ")).toBeInTheDocument();
  });

  it("says that an accepted one counts, and warns of nothing", async () => {
    const question = choice(1, COLOURS, [1], { earned: 1 });
    await open([late(question, question.answer, { accepted: true })]);

    expect(
      screen.getByText(
        "Câu trả lời này đến sau khi hết giờ và đã được giáo viên chấp nhận.",
      ),
    ).toBeInTheDocument();
    expect(document.querySelector('[data-slot="late-given"]')).toBeNull();
    expect(screen.queryByText(/nên chưa được tính điểm/)).toBeNull();
  });

  it("names one the retention policy removed, and no longer says a teacher may count it", async () => {
    const question = essay(1, "Tả buổi sáng.", null);
    await open([late(question, null, { answerRemoved: true })]);
    expect(document.querySelector('[data-slot="late-given"]')).toHaveTextContent(
      /^Đến sau khi hết giờ, không tính điểm: .*đã được xoá/,
    );
    expect(screen.queryByText(/Giáo viên vẫn đọc được/)).toBeNull();
  });

  it("lists the pairs of a late matching", async () => {
    const question = matching(1);
    const [item1] = question.matchItems!;
    const [option1] = question.options!;
    await open([
      late(question, { type: "matching", pairs: { [item1!.id]: option1!.id } }),
    ]);
    const given = document.querySelector<HTMLElement>('[data-slot="late-given"]')!;
    expect(within(given).getAllByRole("listitem")).toHaveLength(
      question.matchItems!.length,
    );
  });
});
