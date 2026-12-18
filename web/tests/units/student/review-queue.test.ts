import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createReviewQueue } from "@/features/learn/reviewQueue";
import type { Review } from "@/features/learn/api";
import { ApiError } from "@/lib/api/errors";

const review = (n: number): Review => ({
  reviewId: `review-${n}`,
  wordId: `word-${n}`,
  grade: "good",
});
const down = () => new ApiError({ status: 503, code: "UNKNOWN", message: "down" });
const gone = () => new ApiError({ status: 404, code: "NOT_FOUND", message: "gone" });
const settle = () => vi.advanceTimersByTimeAsync(0);

/** queueOver is a queue whose posts answer as `answers` says, in order, then well. */
function queueOver(answers: (Error | Promise<void>)[] = []) {
  const sent: string[] = [];
  const saved = vi.fn();
  let mine = true;
  const queue = createReviewQueue({
    send: ({ reviewId }) => {
      sent.push(reviewId);
      const answer = answers.shift();
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
    },
    saved,
    ours: () => mine,
  });
  return { queue, sent, saved, leave: () => (mine = false) };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("a session's queue of grades", () => {
  it("holds the last grade and sends the one before it", async () => {
    const { queue, sent } = queueOver();
    queue.hold(review(1));
    await settle();
    expect(sent).toEqual([]);
    expect(queue.state()).toEqual({ held: true, unsaved: 0, retrying: false });

    queue.hold(review(2));
    await settle();
    expect(sent).toEqual(["review-1"]);
    expect(queue.state()).toEqual({ held: true, unsaved: 0, retrying: false });
  });

  it("sends nothing for a grade taken back", async () => {
    const { queue, sent } = queueOver();
    queue.hold(review(1));
    expect(queue.takeBack()).toBe(true);
    expect(queue.takeBack()).toBe(false);
    queue.release();
    await settle();
    expect(sent).toEqual([]);
  });

  it("sends a failed grade again as it was, before the next, waiting longer each time", async () => {
    const { queue, sent, saved } = queueOver([down(), new TypeError("offline")]);
    queue.hold(review(1));
    queue.hold(review(2));
    queue.release();
    await settle();
    expect(sent).toEqual(["review-1"]);
    expect(queue.state()).toEqual({ held: false, unsaved: 2, retrying: true });

    await vi.advanceTimersByTimeAsync(1000);
    expect(sent).toEqual(["review-1", "review-1"]);
    await vi.advanceTimersByTimeAsync(1999);
    expect(sent).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toEqual(["review-1", "review-1", "review-1", "review-2"]);
    expect(queue.state()).toEqual({ held: false, unsaved: 0, retrying: false });
    expect(saved).toHaveBeenCalledTimes(2);
  });

  it("tries again at once when the browser is back online", async () => {
    const { queue, sent } = queueOver([down(), down(), down(), down()]);
    queue.hold(review(1));
    queue.release();
    await vi.advanceTimersByTimeAsync(7000);
    expect(sent).toHaveLength(4);
    window.dispatchEvent(new Event("online"));
    await settle();
    expect(sent).toHaveLength(5);
    expect(queue.state().unsaved).toBe(0);
  });

  it("gives up on a grade the server refuses, and goes on with the rest", async () => {
    const { queue, sent, saved } = queueOver([gone()]);
    queue.hold(review(1));
    queue.hold(review(2));
    queue.release();
    await settle();
    expect(sent).toEqual(["review-1", "review-2"]);
    expect(saved).toHaveBeenCalledTimes(1);
    expect(queue.state()).toEqual({ held: false, unsaved: 0, retrying: false });
  });

  it("waits for no turn when the page goes away", async () => {
    let answer = () => {};
    const { queue, sent } = queueOver([new Promise<void>((done) => (answer = done))]);
    queue.hold(review(1));
    queue.hold(review(2));
    queue.flush();
    expect(sent).toEqual(["review-1", "review-2"]);
    answer();
    await settle();
    expect(queue.state().unsaved).toBe(0);
  });

  it("leaves no grade behind when the page goes away between two tries", async () => {
    const { queue, sent } = queueOver([down()]);
    queue.hold(review(1));
    queue.hold(review(2));
    await settle();
    expect(queue.state()).toEqual({ held: true, unsaved: 1, retrying: true });
    queue.flush();
    expect(sent).toEqual(["review-1", "review-1", "review-2"]);
  });

  it("never sends a grade as the next person to sign in", async () => {
    const { queue, sent, leave } = queueOver([down()]);
    queue.hold(review(1));
    queue.hold(review(2));
    queue.release();
    await settle();
    leave();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sent).toEqual(["review-1"]);
    expect(queue.state().unsaved).toBe(0);
  });
});
