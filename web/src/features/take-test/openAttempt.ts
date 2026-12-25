import { getAttempt, type AttemptSession } from "./api";
import { takeTestStore } from "./store";
import { sendOverdueDraft, type DraftFate } from "./strandedDraft";

/**
 * openAttempt loads the paper for the engine. Answers an earlier tab left in
 * this browser past the deadline are handed over first, because reading an
 * attempt whose time is up closes it; and again when the answer says it has
 * ended, for a draft this device's clock took for one still in time. `fate`
 * says which of those answers do not count. A paper the engine already holds
 * hands over its own.
 */
export async function openAttempt(
  attemptId: string,
  signal: AbortSignal,
): Promise<{ session: AttemptSession; fate: DraftFate }> {
  if (takeTestStore.getState().attemptId === attemptId)
    return {
      session: await getAttempt(attemptId, signal),
      fate: { late: [], lost: [] },
    };
  const before = await sendOverdueDraft(attemptId);
  const session = await getAttempt(attemptId, signal);
  if (session.attempt.status === "in_progress") return { session, fate: before };
  const after = await sendOverdueDraft(attemptId, true);
  return {
    session,
    fate: {
      late: [...before.late, ...after.late],
      lost: [...before.lost, ...after.lost],
    },
  };
}
