import { ApiError } from "@/lib/api/errors";
import type { Review } from "./api";

/**
 * ReviewQueueState is what a session shows of its queue: whether the last
 * grade is still held, so it can be taken back, how many grades the server
 * has not confirmed, the held one left out, and whether the last try failed.
 */
export interface ReviewQueueState {
  held: boolean;
  unsaved: number;
  retrying: boolean;
}

/** ReviewQueue keeps a session's grades on their way to the server, in order. */
export interface ReviewQueue {
  /** hold keeps `review` in the page and sends the one held before it. */
  hold: (review: Review) => void;
  /** takeBack forgets the held grade, and says whether there was one. */
  takeBack: () => boolean;
  /** release sends the held grade: the session ended, or the page is hidden or left. */
  release: () => void;
  /** flush is release for a page going away: nothing waits for its turn. */
  flush: () => void;
  subscribe: (listener: () => void) => () => void;
  state: () => ReviewQueueState;
}

const FIRST_PAUSE_MS = 1000;
const LONGEST_PAUSE_MS = 30_000;

/** A refusal the same request would meet again: the word or its lesson is gone. */
function refused(error: unknown): boolean {
  return error instanceof ApiError && [400, 404, 409, 422].includes(error.status);
}

function pause(failures: number): Promise<void> {
  const ms = Math.min(FIRST_PAUSE_MS * 2 ** (failures - 1), LONGEST_PAUSE_MS);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener("online", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    window.addEventListener("online", done);
  });
}

/**
 * createReviewQueue makes the queue of one session. `send` posts one grade,
 * and the same grade is posted again, with its `reviewId`, until it is
 * answered: one at a time, in order, waiting longer after each failure and no
 * longer than it takes to be online again. `saved` runs after each one the
 * server has. `ours` says whether the student who gave the grades is still
 * the one signed in; once they are not, the rest are dropped, never sent as
 * someone else's.
 */
export function createReviewQueue({
  send,
  saved,
  ours,
}: Readonly<{
  send: (review: Review) => Promise<unknown>;
  saved: () => void;
  ours: () => boolean;
}>): ReviewQueue {
  let held: Review | null = null;
  let waiting: Review[] = [];
  let running = false;
  let pausing = false;
  let failures = 0;
  let snapshot: ReviewQueueState = { held: false, unsaved: 0, retrying: false };
  const listeners = new Set<() => void>();

  const publish = () => {
    snapshot = {
      held: held !== null,
      unsaved: waiting.length,
      retrying: failures > 0,
    };
    for (const listener of listeners) listener();
  };

  const run = async () => {
    if (running) return;
    running = true;
    for (let next = waiting[0]; next !== undefined; next = waiting[0]) {
      if (!ours()) {
        waiting = [];
        break;
      }
      try {
        await send(next);
        saved();
      } catch (error) {
        if (!refused(error)) {
          failures += 1;
          publish();
          pausing = true;
          await pause(failures);
          pausing = false;
          continue;
        }
      }
      failures = 0;
      waiting = waiting.slice(1);
      publish();
    }
    failures = 0;
    running = false;
    publish();
  };

  const release = () => {
    if (held === null) return;
    waiting = [...waiting, held];
    held = null;
    publish();
    void run();
  };

  return {
    hold: (review) => {
      release();
      held = review;
      publish();
    },
    takeBack: () => {
      if (held === null) return false;
      held = null;
      publish();
      return true;
    },
    release,
    flush: () => {
      release();
      if (!ours()) return;
      const unsent = pausing ? waiting : waiting.slice(1);
      for (const review of unsent) send(review).catch(() => {});
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    state: () => snapshot,
  };
}
