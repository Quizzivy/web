import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAttempt,
  saveAnswers,
  sendLateAnswers,
  submitAttempt,
} from "@/features/take-test/api";
import { openAttempt } from "@/features/take-test/openAttempt";
import {
  FLUSH_DEBOUNCE_MS,
  reconnected,
  useTakeTestStore,
} from "@/features/take-test/store";
import { ApiError } from "@/lib/api/errors";
import { useAuthStore } from "@/stores/auth";
import { studentUser } from "@tests/support/fixtures";
import { session, text } from "./support";

vi.mock("@/features/take-test/api", () => ({
  getAttempt: vi.fn(),
  saveAnswers: vi.fn(),
  sendLateAnswers: vi.fn(),
  submitAttempt: vi.fn(),
  recordAudioPlay: vi.fn(),
}));

const saved = vi.mocked(saveAnswers);
const late = vi.mocked(sendLateAnswers);
const submitted = vi.mocked(submitAttempt);
const read = vi.mocked(getAttempt);

const START = new Date("2026-09-01T08:00:00.000Z");
const MINUTE = 60_000;
const DEADLINE = new Date(START.getTime() + 30 * MINUTE);
const DRAFT = "quizzivy.answer-draft.att-1";
const OFFLINE = new TypeError("Failed to fetch");

const store = () => useTakeTestStore.getState();
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const refusal = (code: ApiError["code"], details?: Record<string, unknown>) =>
  new ApiError({ status: 409, code, message: "x", details });
const paper = (over: Partial<Parameters<typeof session>[0]> = {}) =>
  session({
    serverTime: new Date().toISOString(),
    deadlineAt: DEADLINE.toISOString(),
    ...over,
  });
const taken = (ids: string[], typedAfter: string[] = []) => ({
  receivedAt: new Date().toISOString(),
  late: ids,
  typedAfter,
});

function offline() {
  saved.mockRejectedValue(OFFLINE);
  late.mockRejectedValue(OFFLINE);
  submitted.mockRejectedValue(OFFLINE);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  localStorage.clear();
  sessionStorage.clear();
  store().reset();
  for (const call of [saved, late, submitted, read]) call.mockReset();
  useAuthStore.setState({ user: { ...studentUser, id: "stu-1" } });
});

afterEach(() => {
  store().reset();
  useAuthStore.getState().clearSession();
  localStorage.clear();
  vi.useRealTimers();
});

/** One answer typed five minutes before the deadline by a device that is offline until well after it. */
async function offlineThroughTheDeadline() {
  store().hydrate(paper());
  await pass(25 * MINUTE);
  offline();
  store().setAnswer("q1", text("typed offline"));
  await pass(10 * MINUTE);
}

describe("offline through the deadline", () => {
  it("locks the paper, keeps the answer with the time it was typed, and takes no more", async () => {
    await offlineThroughTheDeadline();

    expect(store()).toMatchObject({ lock: "deadline", submitState: "idle" });
    expect([...store().dirty]).toEqual(["q1"]);
    expect(JSON.parse(localStorage.getItem(DRAFT)!)).toMatchObject({
      answers: { q1: text("typed offline") },
      typedAt: { q1: START.getTime() + 25 * MINUTE },
    });
    expect(submitted).not.toHaveBeenCalled();

    store().setAnswer("q2", text("typed after the end"));
    expect(store().answers["q2"]).toBeUndefined();
  });

  it("sends it as late once the device is back, before the hand-in, and says which question", async () => {
    await offlineThroughTheDeadline();
    late.mockReset().mockResolvedValue(taken(["q1"]));
    submitted.mockReset().mockRejectedValue(refusal("ATTEMPT_CLOSED"));

    reconnected();
    await pass(2_000);

    expect(late.mock.calls).toStrictEqual([
      [
        "att-1",
        {
          sessionId: "ses-1",
          answers: {
            q1: { answer: text("typed offline"), typedAt: "2026-09-01T08:25:00.000Z" },
          },
        },
      ],
    ]);
    expect(late.mock.invocationCallOrder[0]).toBeLessThan(
      submitted.mock.invocationCallOrder[0]!,
    );
    expect(store()).toMatchObject({
      submitState: "done",
      submitReason: "timer_expired",
      submittedAt: DEADLINE.toISOString(),
      lateIds: ["q1"],
      lostIds: [],
    });
    expect(localStorage.getItem(DRAFT)).toBeNull();
  });

  it("goes on when the deadline was moved later meanwhile, and saves the answer as usual", async () => {
    await offlineThroughTheDeadline();
    const later = new Date(DEADLINE.getTime() + 20 * MINUTE).toISOString();
    late
      .mockReset()
      .mockRejectedValue(refusal("DEADLINE_NOT_REACHED", { deadlineAt: later }));
    saved.mockReset().mockImplementation(async () => ({
      serverTime: new Date().toISOString(),
      savedAt: new Date().toISOString(),
      deadlineAt: later,
    }));

    reconnected();
    await pass(1_000 + FLUSH_DEBOUNCE_MS);

    expect(store()).toMatchObject({ lock: null, submitState: "idle", lateIds: [] });
    expect(store().deadlineAt).toBe(Date.parse(later));
    expect(saved).toHaveBeenCalledWith("att-1", {
      sessionId: "ses-1",
      answers: { q1: text("typed offline") },
    });
    expect(store().dirty.size).toBe(0);
    store().setAnswer("q1", text("typed after the extension"));
    expect(store().answers["q1"]).toEqual(text("typed after the extension"));
  });

  it("does not type on a device that slept through the deadline and wakes before its timer", async () => {
    store().hydrate(paper());
    submitted.mockResolvedValue(paper({ status: "submitted" }).attempt);
    vi.setSystemTime(DEADLINE.getTime() + 5 * MINUTE);

    store().setAnswer("q1", text("typed after waking"));

    expect(store().answers["q1"]).toBeUndefined();
    await pass(0);
    expect(submitted).toHaveBeenCalledWith("att-1", { reason: "timer_expired" });
  });
});

describe("a reload", () => {
  it("hands the draft over before it reads the paper, which would close it", async () => {
    await offlineThroughTheDeadline();
    store().reset({ keepDraft: true });
    late.mockReset().mockResolvedValue(taken(["q1"]));
    read.mockResolvedValue(paper({ status: "timed_out" }));

    const opened = await openAttempt("att-1", new AbortController().signal);

    expect(opened.fate).toEqual({ late: ["q1"], lost: [] });
    expect(late.mock.invocationCallOrder[0]).toBeLessThan(
      read.mock.invocationCallOrder[0]!,
    );
    expect(localStorage.getItem(DRAFT)).toBeNull();

    store().hydrate(opened.session);
    store().noteFate(opened.fate);
    store().noteFate({ late: ["q1"], lost: ["q2"] });
    expect(store()).toMatchObject({
      lock: "closed",
      lateIds: ["q1"],
      lostIds: ["q2"],
    });
  });

  it("hands it over after the read when only the server knows the time is up", async () => {
    store().hydrate(paper());
    offline();
    store().setAnswer("q1", text("typed offline"));
    store().reset({ keepDraft: true });
    late.mockReset().mockResolvedValue(taken(["q1"]));
    read.mockResolvedValue(paper({ status: "timed_out" }));

    const opened = await openAttempt("att-1", new AbortController().signal);

    expect(opened.fate).toEqual({ late: ["q1"], lost: [] });
    expect(late.mock.invocationCallOrder[0]).toBeGreaterThan(
      read.mock.invocationCallOrder[0]!,
    );
  });

  it("keeps the draft while the server cannot be asked", async () => {
    await offlineThroughTheDeadline();
    const stored = localStorage.getItem(DRAFT);
    store().reset({ keepDraft: true });
    read.mockRejectedValue(OFFLINE);

    await expect(openAttempt("att-1", new AbortController().signal)).rejects.toBe(
      OFFLINE,
    );

    expect(localStorage.getItem(DRAFT)).toBe(stored);
  });
});

describe("two tabs", () => {
  it("locks this one when the student went on in the other, whose answers are the newer ones", async () => {
    await offlineThroughTheDeadline();
    late.mockReset().mockRejectedValue(refusal("SESSION_SUPERSEDED"));

    reconnected();
    await pass(2_000);

    expect(store()).toMatchObject({ lock: "superseded", lateIds: [], lostIds: [] });
    expect(submitted).not.toHaveBeenCalled();
    expect(localStorage.getItem(DRAFT)).toBeNull();
  });

  it("says the answer was not saved when the other handed the paper in on time", async () => {
    await offlineThroughTheDeadline();
    late.mockReset().mockRejectedValue(refusal("ATTEMPT_CLOSED"));
    submitted.mockReset().mockRejectedValue(refusal("ATTEMPT_CLOSED"));

    reconnected();
    await pass(2_000);

    expect(store()).toMatchObject({
      submitState: "done",
      lock: "closed",
      lateIds: [],
      lostIds: ["q1"],
    });
    expect(localStorage.getItem(DRAFT)).toBeNull();
  });
});

describe("a voided attempt", () => {
  it("takes nothing, and says the answer does not count", async () => {
    await offlineThroughTheDeadline();
    late.mockReset().mockRejectedValue(refusal("ATTEMPT_VOIDED"));
    submitted.mockReset().mockRejectedValue(refusal("ATTEMPT_CLOSED"));

    reconnected();
    await pass(2_000);

    expect(store()).toMatchObject({ submitState: "done", lostIds: ["q1"] });
    expect(localStorage.getItem(DRAFT)).toBeNull();
  });
});

describe("a paper that ended before this tab knew", () => {
  it("sends the answers at once when the assignment was closed early, naming those typed after that", async () => {
    store().hydrate(paper());
    saved.mockRejectedValue(refusal("DEADLINE_PASSED"));
    late.mockResolvedValue(taken(["q1"], ["q2"]));
    store().setAnswer("q1", text("typed before"));
    store().setAnswer("q2", text("typed after"));

    await pass(FLUSH_DEBOUNCE_MS + 1);

    expect(late).toHaveBeenCalledTimes(1);
    expect(store()).toMatchObject({
      lock: "deadline",
      lateIds: ["q1"],
      lostIds: ["q2"],
    });
    expect(store().dirty.size).toBe(0);
  });

  it("tries again until the answers are through, and at once when the device is back online", async () => {
    store().hydrate(paper());
    saved.mockRejectedValue(refusal("ATTEMPT_CLOSED"));
    late.mockRejectedValue(OFFLINE);
    store().setAnswer("q1", text("typed before"));
    await pass(FLUSH_DEBOUNCE_MS + 1);
    expect(store().lock).toBe("closed");

    await pass(5 * MINUTE);
    expect(late.mock.calls.length).toBeGreaterThan(5);
    expect([...store().dirty]).toEqual(["q1"]);
    expect(localStorage.getItem(DRAFT)).not.toBeNull();

    late.mockReset().mockResolvedValue(taken(["q1"]));
    reconnected();
    await pass(1);
    expect(store().lateIds).toEqual(["q1"]);
    expect(submitted).not.toHaveBeenCalled();

    await pass(5 * MINUTE);
    expect(late).toHaveBeenCalledTimes(1);
  });
});
