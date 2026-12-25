import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearAnswerDrafts,
  dropDraft,
  heldDrafts,
  isOverdue,
  readDraft,
  writeDraft,
  type AnswerDraft,
} from "@/features/take-test/draft";

const KEY = "quizzivy.answer-draft.attempt";

const pending = { q1: { type: "text" as const, value: "pending answer" } };

function draft(over: Partial<AnswerDraft> = {}): AnswerDraft {
  return {
    studentId: "student",
    sessionId: "session",
    deadlineAt: 2000,
    answers: pending,
    typedAt: { q1: 1500 },
    offsetMs: 0,
    ...over,
  };
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  clearAnswerDrafts();
});

it("only restores a draft for its student and active session", () => {
  writeDraft("attempt", draft());
  expect(readDraft("attempt", "another-student", "session")).toBeNull();
  expect(readDraft("attempt", "student", "another-session")).toBeNull();
  expect(readDraft("attempt", "student", "session")).toMatchObject({
    answers: pending,
    typedAt: { q1: 1500 },
  });
});

it("still holds the answers once their deadline has passed, and not once their writer drops them", () => {
  const raw = writeDraft("attempt", draft({ deadlineAt: 1 }));
  expect(readDraft("attempt", "student", "session")).toMatchObject({
    answers: pending,
    raw,
  });
  dropDraft("attempt", raw!);
  expect(localStorage.getItem(KEY)).toBeNull();
});

it("keeps a matching answer", () => {
  const answers = {
    q1: { type: "matching" as const, pairs: { i1: "o2", i2: "o1" } },
  };
  writeDraft("attempt", draft({ answers }));
  expect(readDraft("attempt", "student", "session")).toMatchObject({ answers });
});

it("drops an entry it cannot read and keeps the rest of the draft", () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({
      studentId: "student",
      sessionId: "session",
      deadlineAt: 2000,
      answers: {
        q1: { type: "text", value: "kept" },
        q2: { type: "drawing", strokes: [] },
        q3: { type: "choice", optionIds: "o1" },
        q4: { type: "matching", pairs: { i1: 7 } },
        q5: null,
        q6: { type: "choice", optionIds: ["o2", "o1"] },
      },
    }),
  );
  expect(readDraft("attempt", "student", "session")).toMatchObject({
    answers: {
      q1: { type: "text", value: "kept" },
      q6: { type: "choice", optionIds: ["o2", "o1"] },
    },
    typedAt: {},
  });
});

it("reads a draft whose typing times or clock are damaged as one that says neither", () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({ ...draft(), typedAt: { q1: "ten" }, offsetMs: null }),
  );
  expect(readDraft("attempt", "student", "session")).toMatchObject({
    answers: pending,
    typedAt: {},
    offsetMs: 0,
  });
});

it("still clears a draft whose frame does not parse", () => {
  localStorage.setItem(
    KEY,
    JSON.stringify({ studentId: "student", sessionId: "session", answers: {} }),
  );
  expect(readDraft("attempt", "student", "session")).toBeNull();
  expect(localStorage.getItem(KEY)).toBeNull();
});

describe("a draft whose time is up", () => {
  it("is judged on the server's clock as the device last reckoned it", () => {
    vi.useFakeTimers({ now: 10_000 });
    expect(isOverdue(draft({ deadlineAt: 10_000 }))).toBe(true);
    expect(isOverdue(draft({ deadlineAt: 10_001 }))).toBe(false);
    expect(isOverdue(draft({ deadlineAt: 13_000, offsetMs: 3_000 }))).toBe(true);
    expect(isOverdue(draft({ deadlineAt: 10_000, offsetMs: -1 }))).toBe(false);
  });

  it("is listed for its own student only, with the time each has left", () => {
    vi.useFakeTimers({ now: 10_000 });
    writeDraft("overdue", draft({ deadlineAt: 9_000 }));
    writeDraft("open", draft({ deadlineAt: 11_000 }));
    writeDraft("theirs", draft({ deadlineAt: 9_000, studentId: "another-student" }));
    localStorage.setItem("quizzivy.answer-draft.damaged", "{");
    expect(heldDrafts("student")).toHaveLength(2);
    expect(heldDrafts("student")).toEqual(
      expect.arrayContaining([
        { attemptId: "overdue", leftMs: -1_000 },
        { attemptId: "open", leftMs: 1_000 },
      ]),
    );
  });
});
