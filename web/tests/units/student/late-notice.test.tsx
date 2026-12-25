import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/ui/sonner";
import StudentLayout from "@/layouts/StudentLayout";
import { useAuthStore } from "@/stores/auth";
import { server } from "@tests/support/server";
import { contractJson } from "@tests/support/contractResponse";
import { ATTEMPT, BASE, STUDENT, renderAt } from "./support";
import "@/lib/i18n";

const flags = vi.hoisted(() => ({
  notifications: false,
  messages: false,
  schedule: false,
  grades: false,
  learn: false,
}));
vi.mock("@/app/modules", () => ({ modules: flags }));

const KEY = `quizzivy.answer-draft.${ATTEMPT}`;
const FIRST = "018f0000-0000-7000-8000-00000000b001";
const SECOND = "018f0000-0000-7000-8000-00000000b002";
const SENT =
  "1 câu trả lời vừa gửi được cho giáo viên nhưng đến sau khi hết giờ nên chưa được tính điểm.";
const UNSAVED =
  "1 câu trả lời không kịp lưu trước khi bài kết thúc nên không được tính điểm.";

const LEFT_BEHIND =
  "2 câu trả lời trên thiết bị này có thể chưa được lưu, vì bài đã được làm tiếp ở nơi khác. Hãy kiểm tra lại.";

let reply: { late: string[]; notKept: string[] } | null;
let sent: unknown[];

function keepDraft(deadlineAt = Date.now() - 60_000) {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      studentId: STUDENT.id,
      sessionId: "018f0000-0000-7000-8000-0000000000c9",
      deadlineAt,
      answers: {
        [FIRST]: { type: "text", value: "typed offline" },
        [SECOND]: { type: "text", value: "typed offline too" },
      },
      typedAt: { [FIRST]: deadlineAt - 60_000, [SECOND]: deadlineAt + 1 },
      offsetMs: 0,
    }),
  );
}

beforeEach(() => {
  localStorage.clear();
  sent = [];
  reply = { late: [FIRST], notKept: [] };
  server.use(
    http.post(`${BASE}/app/attempts/${ATTEMPT}/late-answers`, async ({ request }) => {
      sent.push(await request.json());
      return reply === null
        ? Response.error()
        : contractJson("/app/attempts/{id}/late-answers", "post", 200, {
            receivedAt: new Date().toISOString(),
            ...reply,
          });
    }),
  );
});

afterEach(() => {
  act(() => {
    toast.dismiss();
  });
  useAuthStore.getState().clearSession();
  localStorage.clear();
});

const open = () =>
  renderAt("/", [
    {
      element: (
        <>
          <StudentLayout />
          <Toaster />
        </>
      ),
      children: [{ path: "/", element: <p>home</p> }],
    },
    { path: "/attempts/:id/result", element: <p>result page</p> },
  ]);

describe("answers left on the device of a paper whose time is up", () => {
  it("go to the teacher when the app opens, and the student is told, with a way to the paper", async () => {
    keepDraft();
    open();
    expect(await screen.findByText(SENT)).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(localStorage.getItem(KEY)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Xem bài" }));
    expect(await screen.findByText("result page")).toBeInTheDocument();
  });

  it("says apart which were not kept at all", async () => {
    reply = { late: [FIRST], notKept: [SECOND] };
    keepDraft();
    open();
    expect(await screen.findByText(`${SENT} ${UNSAVED}`)).toBeInTheDocument();
  });

  it("says which may not have been saved when the paper went on somewhere else, with no result to open", async () => {
    server.use(
      http.post(`${BASE}/app/attempts/${ATTEMPT}/late-answers`, () =>
        contractJson("/app/attempts/{id}/late-answers", "post", 409, {
          error: { code: "SESSION_SUPERSEDED", message: "x", requestId: FIRST },
        }),
      ),
    );
    keepDraft();
    open();
    expect(await screen.findByText(LEFT_BEHIND)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xem bài" })).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("wait for the network, and go when the device is back online", async () => {
    reply = null;
    keepDraft();
    open();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(localStorage.getItem(KEY)).not.toBeNull();

    reply = { late: [], notKept: [SECOND] };
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(await screen.findByText(UNSAVED)).toBeInTheDocument();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("go once the server answers again, though the device was never offline", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      reply = null;
      keepDraft();
      open();
      await waitFor(() => expect(sent).toHaveLength(1));
      await act(() => vi.advanceTimersByTimeAsync(5_000));
      await waitFor(() => expect(sent).toHaveLength(2));

      reply = { late: [FIRST], notKept: [] };
      await act(() => vi.advanceTimersByTimeAsync(10_000));
      expect(await screen.findByText(SENT)).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(300_000));
      expect(sent).toHaveLength(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("go when the paper's time runs out while the app is open", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      keepDraft(Date.now() + 3 * 60_000);
      open();
      expect(await screen.findByText("home")).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(2 * 60_000));
      expect(sent).toEqual([]);

      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expect(await screen.findByText(SENT)).toBeInTheDocument();
      expect(sent).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stay where they are while the paper still has time, and nothing is said when they lost nothing", async () => {
    keepDraft(Date.now() + 60_000);
    open();
    expect(await screen.findByText("home")).toBeInTheDocument();
    expect(sent).toEqual([]);

    reply = { late: [], notKept: [] };
    keepDraft();
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull());
    expect(document.querySelector("[data-sonner-toast]")).toBeNull();
  });
});
