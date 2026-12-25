import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";
import type { ReactNode } from "react";
import { RequireSession } from "@/app/guards/RequireSession";
import { Toaster } from "@/components/ui/sonner";
import { useLogout, useSignOutElsewhere } from "@/features/auth/useSession";
import { heldSession, holdSession } from "@/features/take-test/heldSession";
import { writeDraft } from "@/features/take-test/draft";
import { persistGroupPlay } from "@/features/take-test/groupPlaybackDraft";
import { useAppState } from "@/stores/appState";
import { useAuthStore } from "@/stores/auth";
import { server } from "@tests/support/server";
import { studentUser } from "@tests/support/fixtures";

/**
 * Quizzivy/web#4: a sign-out reaches the browser's other tabs. `other` stands
 * for another tab: a channel of its own under the same name.
 */
vi.mock("@/lib/drafts/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/drafts/store")>()),
  clearAuthoringDrafts: async () => undefined,
}));

const LOGOUT = "http://localhost:8080/auth/logout";
const NEXT_STUDENT = "018f0000-0000-7000-8000-00000000b002";

let other: BroadcastChannel;
let heard: unknown[];

beforeEach(() => {
  heard = [];
  other = new BroadcastChannel("quizzivy.signed-out");
  other.addEventListener("message", (event: MessageEvent<unknown>) =>
    heard.push(event.data),
  );
  useAuthStore.getState().setSession("t", studentUser);
});

afterEach(() => {
  other.close();
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  useAppState.getState().closeOverlay();
});

/** pause is long enough for a message to have crossed. */
const pause = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

describe("the tab the user signs out in", () => {
  const signOut = async () => {
    const { result } = renderHook(() => useLogout(), {
      wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter>{children}</MemoryRouter>
        </QueryClientProvider>
      ),
    });
    await act(() => result.current());
    await pause();
  };

  it("tells the others who left, once the server has answered", async () => {
    let atTheServer: unknown[] | null = null;
    server.use(
      http.post(LOGOUT, () => {
        atTheServer = [...heard];
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await signOut();
    expect(atTheServer).toEqual([]);
    expect(heard).toEqual([{ userId: studentUser.id }]);
  });

  it("tells them after a refusal too: the browser's session is over either way", async () => {
    server.use(
      http.post(LOGOUT, () =>
        HttpResponse.json(
          { error: { code: "UNAUTHORIZED", message: "x", requestId: "r" } },
          { status: 401 },
        ),
      ),
    );
    await signOut();
    expect(heard).toEqual([{ userId: studentUser.id }]);
  });

  it("tells nobody without an answer: the session is still alive", async () => {
    server.use(http.post(LOGOUT, () => HttpResponse.error()));
    await signOut();
    expect(useAuthStore.getState().user).toBeNull();
    expect(heard).toEqual([]);
  });
});

describe("another tab", () => {
  function open(client = new QueryClient()) {
    function Tab() {
      useSignOutElsewhere(client);
      return null;
    }
    const router = createMemoryRouter(
      [
        {
          element: <RequireSession />,
          children: [{ path: "/classes", element: <p>classes</p> }],
        },
        { path: "/login", element: <p>login page</p> },
      ],
      { initialEntries: ["/classes?tab=2"] },
    );
    render(
      <QueryClientProvider client={client}>
        <Tab />
        <RouterProvider router={router} />
        <Toaster />
      </QueryClientProvider>,
    );
    return router;
  }

  it("goes to the sign-in page with no next, and says why", async () => {
    const client = new QueryClient();
    client.setQueryData(["classes"], ["6A"]);
    const router = open(client);
    // It had already been refused, and showed the card.
    act(() => {
      useAuthStore.getState().expireSession();
      useAppState.getState().showOverlay({ kind: "expired" });
    });
    holdSession("att-1", "018f0000-0000-7000-8000-00000000a001");

    other.postMessage({ userId: studentUser.id });

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(router.state.location.pathname + router.state.location.search).toBe(
      "/login",
    );
    expect(useAppState.getState().overlay.kind).toBe("none");
    expect(client.getQueryData(["classes"])).toBeUndefined();
    expect(heldSession("att-1")).toBeNull();
    expect(
      await screen.findByText("Bạn đã đăng xuất ở một tab khác của trình duyệt này."),
    ).toBeInTheDocument();
    await pause();
    expect(heard).toEqual([]);
  });

  it("removes what it wrote for that student, and nobody else's drafts", async () => {
    open();
    const answers = { q1: { type: "text", value: "went" } } as const;
    const later = Date.now() + 60_000;
    const draft = { deadlineAt: later, answers, typedAt: {}, offsetMs: 0 };
    writeDraft("theirs", { ...draft, studentId: studentUser.id, sessionId: "s1" });
    writeDraft("the-next-students", {
      ...draft,
      studentId: NEXT_STUDENT,
      sessionId: "s2",
    });
    const play = {
      attemptId: "a",
      deadlineAt: later,
      recordingId: "018f0000-0000-7000-8000-00000000c001",
      minimumPlays: 1,
    };
    const theirs = "018f0000-4000-4000-8000-00000000d001";
    const nexts = "018f0000-4000-4000-8000-00000000d002";
    persistGroupPlay({ ...play, studentId: studentUser.id, playId: theirs });
    persistGroupPlay({ ...play, studentId: NEXT_STUDENT, playId: nexts });

    other.postMessage({ userId: studentUser.id });

    await waitFor(() => expect(useAuthStore.getState().user).toBeNull());
    expect(Object.keys(localStorage).filter((key) => /draft|play/.test(key))).toEqual([
      "quizzivy.answer-draft.the-next-students",
      `quizzivy.group-play.${nexts}`,
    ]);
  });

  it.each([
    ["somebody else", { userId: NEXT_STUDENT }],
    ["nobody it can read", "signed out"],
    ["nothing", null],
  ])("stays as it is when the word is about %s", async (_name, message) => {
    open();
    other.postMessage(message);
    await pause();
    expect(useAuthStore.getState().user?.id).toBe(studentUser.id);
    expect(screen.getByText("classes")).toBeInTheDocument();
  });
});
