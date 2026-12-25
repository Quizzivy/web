import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAttempt,
  saveAnswers,
  sendLateAnswers,
  submitAttempt,
} from "@/features/take-test/api";
import { openAttempt } from "@/features/take-test/openAttempt";
import {
  DEADLINE_STEP_MS,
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
const taken = (ids: string[], notKept: string[] = []) => ({
  receivedAt: new Date().toISOString(),
  late: ids,
  notKept,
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

    expect(opened.fate).toEqual({ late: ["q1"], lost: [], replaced: [] });
    expect(late.mock.invocationCallOrder[0]).toBeLessThan(
      read.mock.invocationCallOrder[0]!,
    );
    expect(localStorage.getItem(DRAFT)).toBeNull();

    store().hydrate(opened.session);
    store().noteFate(opened.fate);
    store().noteFate({ late: ["q1"], lost: ["q2"], replaced: ["q3"] });
    expect(store()).toMatchObject({
      lock: "closed",
      lateIds: ["q1"],
      lostIds: ["q2"],
      replacedIds: ["q3"],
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

    expect(opened.fate).toEqual({ late: ["q1"], lost: [], replaced: [] });
    expect(late.mock.invocationCallOrder[0]).toBeGreaterThan(
      read.mock.invocationCallOrder[0]!,
    );
  });

  it("still says what became of the answers when they went through and the paper could not be read until later", async () => {
    await offlineThroughTheDeadline();
    store().reset({ keepDraft: true });
    late.mockReset().mockResolvedValue(taken(["q1"]));
    read
      .mockRejectedValueOnce(OFFLINE)
      .mockResolvedValue(paper({ status: "timed_out" }));
    const open = () => openAttempt("att-1", new AbortController().signal);

    await expect(open()).rejects.toBe(OFFLINE);
    expect((await open()).fate).toEqual({ late: ["q1"], lost: [], replaced: [] });
    expect((await open()).fate).toEqual({ late: [], lost: [], replaced: [] });
    expect(late).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["this tab's session was taken over", { superseded: true }],
    ["the paper opens in the session that took over", { sessionId: "ses-2" }],
  ])("says which answers stayed behind when %s", async (_when, over) => {
    store().hydrate(paper());
    offline();
    store().setAnswer("q1", text("typed offline"));
    store().reset({ keepDraft: true });
    late.mockReset().mockRejectedValue(refusal("SESSION_SUPERSEDED"));
    read.mockResolvedValue({ ...paper(), ...over });

    const opened = await openAttempt("att-1", new AbortController().signal);

    expect(late.mock.calls[0]?.[1].sessionId).toBe("ses-1");
    expect(opened.fate).toEqual({ late: [], lost: [], replaced: ["q1"] });
    expect(localStorage.getItem(DRAFT)).toBeNull();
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
  it("locks this one when the student went on in the other, and says which answers stayed behind", async () => {
    await offlineThroughTheDeadline();
    late.mockReset().mockRejectedValue(refusal("SESSION_SUPERSEDED"));

    reconnected();
    await pass(2_000);

    expect(store()).toMatchObject({
      lock: "superseded",
      lateIds: [],
      lostIds: [],
      replacedIds: ["q1"],
    });
    expect(store().answers["q1"]).toEqual(text("typed offline"));
    expect(submitted).not.toHaveBeenCalled();
    expect(localStorage.getItem(DRAFT)).toBeNull();
  });

  it("shows this one the paper has ended when the student finished it in the other, naming what does not count", async () => {
    store().hydrate(paper());
    await pass(10 * MINUTE);
    offline();
    store().setAnswer("q1", text("typed offline"));
    store().setAnswer("q2", text("typed offline too"));
    await pass(MINUTE);
    saved.mockReset().mockRejectedValue(refusal("ATTEMPT_CLOSED"));
    late
      .mockReset()
      .mockRejectedValue(refusal("ATTEMPT_CLOSED", { questionIds: ["q2"] }));

    reconnected();
    await pass(2_000);

    expect(store()).toMatchObject({
      lock: "closed",
      submitState: "idle",
      lostIds: ["q2"],
      replacedIds: [],
    });
    expect(store().dirty.size).toBe(0);
  });

  it("leaves the answers another tab of the same session still has to send", async () => {
    store().hydrate(paper());
    offline();
    store().setAnswer("q1", text("typed in the other tab"));
    const theirs = localStorage.getItem(DRAFT)!;
    store().reset({ keepDraft: true });
    localStorage.clear();

    store().hydrate(paper());
    localStorage.setItem(DRAFT, theirs);
    store().hydrate(
      paper({ deadlineAt: new Date(DEADLINE.getTime() + MINUTE).toISOString() }),
    );
    expect(store().answers["q1"]).toBeUndefined();
    expect(localStorage.getItem(DRAFT)).toBe(theirs);

    submitted.mockReset().mockResolvedValue(paper({ status: "submitted" }).attempt);
    await store().submit();
    expect(store().submitState).toBe("done");
    store().reset();
    expect(localStorage.getItem(DRAFT)).toBe(theirs);
  });

  it("does not call an answer lost that the paper was handed in with", async () => {
    await offlineThroughTheDeadline();
    late.mockReset().mockRejectedValue(refusal("ATTEMPT_CLOSED", { questionIds: [] }));
    submitted.mockReset().mockRejectedValue(refusal("ATTEMPT_CLOSED"));

    reconnected();
    await pass(2_000);

    expect(store()).toMatchObject({ submitState: "done", lateIds: [], lostIds: [] });
    expect(store().dirty.size).toBe(0);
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

describe("a device whose clock is set forward", () => {
  const refused = () =>
    refusal("DEADLINE_NOT_REACHED", {
      deadlineAt: DEADLINE.toISOString(),
      serverTime: "2026-09-01T08:05:00.000Z",
    });

  it("goes on with the time the server says is left, after one refusal", async () => {
    store().hydrate(paper());
    submitted.mockRejectedValue(refused());
    vi.setSystemTime(START.getTime() + 65 * MINUTE);

    await pass(DEADLINE_STEP_MS + 1);

    expect(submitted).toHaveBeenCalledTimes(1);
    expect(store()).toMatchObject({ lock: null, submitState: "idle" });
    expect(store().deadlineAt - Date.now() - store().offsetMs).toBeGreaterThan(
      24 * MINUTE,
    );
    store().setAnswer("q1", text("typed with time left"));
    expect(store().answers["q1"]).toEqual(text("typed with time left"));
    await pass(MINUTE);
    expect(submitted).toHaveBeenCalledTimes(1);
  });

  it("does not leave an answer typed in the future", async () => {
    store().hydrate(paper());
    offline();
    vi.setSystemTime(START.getTime() + 20 * MINUTE);
    store().setAnswer("q1", text("typed after the clock was changed"));
    vi.setSystemTime(START.getTime() + 65 * MINUTE);
    await pass(DEADLINE_STEP_MS + 1);
    expect(store().lock).toBe("deadline");

    late.mockReset().mockRejectedValue(refused());
    reconnected();
    await pass(1_000);

    expect(store().lock).toBeNull();
    expect(store().typedAt["q1"]).toBe(Date.parse("2026-09-01T08:05:00.000Z"));
  });
});

describe("a clock put right while the device is offline", () => {
  it("opens the paper again, since the lock was this device's own reckoning", async () => {
    store().hydrate(paper());
    offline();
    vi.setSystemTime(START.getTime() + 65 * MINUTE);
    await pass(DEADLINE_STEP_MS + 1);
    expect(store().lock).toBe("deadline");

    vi.setSystemTime(START.getTime() + 2 * MINUTE);
    reconnected();
    expect(store()).toMatchObject({ lock: null, submitReason: null });
    store().setAnswer("q1", text("typed with time left"));
    expect(store().answers["q1"]).toEqual(text("typed with time left"));

    saved.mockReset().mockImplementation(() =>
      Promise.resolve({
        serverTime: new Date().toISOString(),
        savedAt: new Date().toISOString(),
        deadlineAt: DEADLINE.toISOString(),
      }),
    );
    submitted.mockReset().mockResolvedValue(paper({ status: "timed_out" }).attempt);
    await pass(27 * MINUTE);
    expect(submitted).not.toHaveBeenCalled();
    await pass(2 * MINUTE);
    expect(submitted).toHaveBeenCalledTimes(1);
  });

  it("stays locked when it was the server that said the time is up", async () => {
    store().hydrate(paper());
    saved.mockRejectedValue(refusal("DEADLINE_PASSED"));
    late.mockResolvedValue(taken(["q1"]));
    submitted.mockRejectedValue(OFFLINE);
    store().setAnswer("q1", text("typed before"));
    await pass(FLUSH_DEBOUNCE_MS + 1);

    reconnected();
    expect(store().lock).toBe("deadline");
  });
});

describe("a hand-in that did not go in", () => {
  it("is not what a paper that ends later says of itself", async () => {
    store().hydrate(paper());
    offline();
    await store().submit();
    expect(store()).toMatchObject({ submitState: "idle", lock: null });

    saved.mockReset().mockRejectedValue(refusal("ATTEMPT_CLOSED"));
    late.mockReset().mockRejectedValue(refusal("ATTEMPT_VOIDED"));
    submitted.mockReset().mockRejectedValue(refusal("ATTEMPT_CLOSED"));
    store().setAnswer("q1", text("went on working"));
    await pass(MINUTE);

    expect(store()).toMatchObject({ lock: "closed", submitState: "idle" });
    expect(submitted).not.toHaveBeenCalled();
  });

  it("is tried less and less often at the deadline while the server is down", async () => {
    store().hydrate(paper());
    offline();
    await pass(30 * MINUTE + 1);
    submitted.mockClear();

    await pass(10 * MINUTE);
    expect(submitted.mock.calls.length).toBeGreaterThan(10);
    expect(submitted.mock.calls.length).toBeLessThan(40);
  });
});

describe("a voided attempt", () => {
  it("takes nothing, and leaves it to the notice of the void to say so", async () => {
    await offlineThroughTheDeadline();
    late.mockReset().mockRejectedValue(refusal("ATTEMPT_VOIDED"));
    submitted.mockReset().mockRejectedValue(refusal("ATTEMPT_CLOSED"));

    reconnected();
    await pass(2_000);

    expect(store()).toMatchObject({ submitState: "done", lostIds: [] });
    expect(store().dirty.size).toBe(0);
    expect(localStorage.getItem(DRAFT)).toBeNull();
  });
});

describe("a paper that ended before this tab knew", () => {
  it("sends the answers at once when only the server knows the time is up, naming those typed after that", async () => {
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
