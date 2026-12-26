import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router";
import type { ReactNode } from "react";
import { useLogout } from "@/features/auth/useSession";
import { readDraft, writeDraft } from "@/features/take-test/draft";
import {
  persistGroupPlay,
  readGroupPlays,
} from "@/features/take-test/groupPlaybackDraft";
import { sendOverdueDrafts } from "@/features/take-test/strandedDraft";
import { useAuthStore } from "@/stores/auth";
import { server } from "@tests/support/server";
import { studentUser } from "@tests/support/fixtures";

/** Quizzivy/web#313: two students, one after the other, in one browser. */
vi.mock("@/lib/drafts/store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/drafts/store")>()),
  clearAuthoringDrafts: async () => undefined,
}));

const DAY = 24 * 60 * 60 * 1000;
const FIRST = { ...studentUser, id: "018f0000-0000-7000-8000-00000000b001" };
const SECOND = { ...studentUser, id: "018f0000-0000-7000-8000-00000000b002" };
const SESSION = "018f0000-0000-7000-8000-00000000a001";
const PLAYS = {
  first: "018f0000-4000-4000-8000-00000000d001",
  second: "018f0000-4000-4000-8000-00000000d002",
};

/** leave writes what the student has not sent yet for a paper with an hour left, last typed at `typedAt`. */
function leave(attemptId: string, studentId: string, playId: string, typedAt: number) {
  const deadlineAt = typedAt + 60 * 60 * 1000;
  writeDraft(attemptId, {
    studentId,
    sessionId: SESSION,
    deadlineAt,
    answers: { q1: { type: "text", value: "went" } },
    typedAt: { q1: typedAt },
    offsetMs: 0,
  });
  persistGroupPlay({
    studentId,
    attemptId,
    deadlineAt,
    playId,
    recordingId: "018f0000-4000-4000-8000-00000000c001",
    minimumPlays: 1,
  });
}

const kept = () =>
  Object.keys(localStorage)
    .filter((key) => /answer-draft|group-play/.test(key))
    .sort((a, b) => a.localeCompare(b));

async function signOut() {
  const { result } = renderHook(() => useLogout(), {
    wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>{children}</MemoryRouter>
      </QueryClientProvider>
    ),
  });
  await act(() => result.current());
}

beforeEach(() => {
  localStorage.clear();
  server.use(
    http.post(
      "http://localhost:8080/auth/logout",
      () => new HttpResponse(null, { status: 204 }),
    ),
  );
});

afterEach(() => {
  cleanup();
  useAuthStore.getState().clearSession();
  localStorage.clear();
});

it("keeps what the first student left when the second signs out, for the first alone", async () => {
  leave("first", FIRST.id, PLAYS.first, Date.now());
  leave("second", SECOND.id, PLAYS.second, Date.now());
  useAuthStore.getState().setSession("t", SECOND);
  expect(readDraft("first", SECOND.id, SESSION)).toBeNull();
  expect(readGroupPlays(SECOND.id, "first", Date.now())).toEqual([]);

  await signOut();

  expect(kept()).toEqual([
    "quizzivy.answer-draft.first",
    `quizzivy.group-play.${PLAYS.first}`,
  ]);
  expect(readDraft("first", FIRST.id, SESSION)).toMatchObject({
    answers: { q1: { type: "text", value: "went" } },
  });
  expect(readGroupPlays(FIRST.id, "first", Date.now())).toHaveLength(1);
});

it("removes a student's own answers as they sign out", async () => {
  leave("first", FIRST.id, PLAYS.first, Date.now());
  useAuthStore.getState().setSession("t", FIRST);
  await signOut();
  expect(kept()).toEqual([]);
});

it("removes what the first student left a week ago as the second signs out", async () => {
  leave("first", FIRST.id, PLAYS.first, Date.now() - 7 * DAY);
  useAuthStore.getState().setSession("t", SECOND);
  await signOut();
  expect(kept()).toEqual([]);
});

it("removes it as the second opens the app too, and keeps what is newer", async () => {
  leave("old", FIRST.id, PLAYS.first, Date.now() - 7 * DAY);
  leave("new", FIRST.id, PLAYS.second, Date.now() - 6 * DAY);
  useAuthStore.getState().setSession("t", SECOND);
  await expect(sendOverdueDrafts()).resolves.toMatchObject({
    told: [],
    waiting: false,
  });
  expect(kept()).toEqual(["quizzivy.answer-draft.new"]);
});
