import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearAnswerDrafts,
  dropDraft,
  dropOldDrafts,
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
  localStorage.clear();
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

describe("a browser that a class shares", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = Date.UTC(2026, 11, 26, 3);
  const held = () =>
    Object.keys(localStorage)
      .map((key) => key.replace("quizzivy.answer-draft.", ""))
      .sort((a, b) => a.localeCompare(b));
  const typed = (at: number, over: Partial<AnswerDraft> = {}) =>
    draft({ deadlineAt: at + DAY, typedAt: { q0: at - DAY, q1: at }, ...over });

  beforeEach(() => vi.useFakeTimers({ now }));

  it("loses only the answers of the student who signs out", () => {
    writeDraft("mine", typed(now));
    writeDraft("theirs", typed(now, { studentId: "another-student" }));
    localStorage.setItem("quizzivy.answer-draft.damaged", "{");
    clearAnswerDrafts("student");
    expect(held()).toEqual(["damaged", "theirs"]);
  });

  it("keeps another student's answers for seven days after the last one was typed", () => {
    const other = { studentId: "another-student" };
    writeDraft("fresh", typed(now - 7 * DAY + 1, other));
    writeDraft("old", typed(now - 7 * DAY, other));
    localStorage.setItem("quizzivy.answer-draft.damaged", "{");
    dropOldDrafts("student");
    expect(held()).toEqual(["fresh"]);
    vi.setSystemTime(now + 1);
    dropOldDrafts("student");
    expect(held()).toEqual([]);
  });

  it("never finds a student's own answers too old for that student", () => {
    writeDraft("mine", typed(now - 30 * DAY));
    dropOldDrafts("student");
    expect(held()).toEqual(["mine"]);
    dropOldDrafts();
    expect(held()).toEqual([]);
  });

  it("reckons on the clock the draft was written by, and trusts no time far ahead", () => {
    const slow = { studentId: "another-student", offsetMs: 30 * DAY };
    writeDraft("slow-clock", typed(now + 30 * DAY, slow));
    writeDraft(
      "clock-set-back",
      typed(now + 30 * DAY, { studentId: "another-student" }),
    );
    dropOldDrafts("student");
    expect(held()).toEqual(["slow-clock"]);
  });

  it("counts from the deadline for a draft that does not say when it was typed", () => {
    const before = { studentId: "another-student", typedAt: {} };
    writeDraft("ended-lately", draft({ ...before, deadlineAt: now - 6 * DAY }));
    writeDraft("ended-long-ago", draft({ ...before, deadlineAt: now - 8 * DAY }));
    writeDraft("ends-in-a-month", draft({ ...before, deadlineAt: now + 30 * DAY }));
    dropOldDrafts("student");
    expect(held()).toEqual(["ended-lately", "ends-in-a-month"]);
  });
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
