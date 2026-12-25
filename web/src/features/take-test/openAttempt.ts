import { getAttempt, type AttemptSession } from "./api";
import { takeTestStore } from "./store";
import { sendOverdueDraft } from "./strandedDraft";

/**
 * openAttempt loads the paper for the engine. Answers an earlier tab left in
 * this browser past the deadline are handed over first, because reading an
 * attempt whose time is up closes it; and again when the answer says it has
 * ended, for a draft this device's clock took for one still in time. `late`
 * names the questions whose answer was kept that way. A paper the engine
 * already holds hands over its own.
 */
export async function openAttempt(
  attemptId: string,
  signal: AbortSignal,
): Promise<{ session: AttemptSession; late: readonly string[] }> {
  if (takeTestStore.getState().attemptId === attemptId)
    return { session: await getAttempt(attemptId, signal), late: [] };
  const late = await sendOverdueDraft(attemptId);
  const session = await getAttempt(attemptId, signal);
  if (session.attempt.status === "in_progress") return { session, late };
  return { session, late: [...late, ...(await sendOverdueDraft(attemptId, true))] };
}
