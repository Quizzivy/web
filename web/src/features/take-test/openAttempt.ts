import { getAttempt, type AttemptSession } from "./api";
import { takeTestStore } from "./store";
import {
  ALL_WELL,
  holdFate,
  isLeftBehind,
  sendOverdueDraft,
  takeFate,
  type DraftFate,
} from "./strandedDraft";

/**
 * openAttempt loads the paper for the engine. Answers an earlier tab left in
 * this browser past the deadline are handed over first, because reading an
 * attempt whose time is up closes it; and again when the answer says it has
 * ended, or went on in another tab or device than the draft's, for a draft this
 * device's clock took for one still in time. `fate` says what became of those
 * answers, with what an earlier hand-over could not tell. A paper the engine
 * already holds hands over its own.
 */
export async function openAttempt(
  attemptId: string,
  signal: AbortSignal,
): Promise<{ session: AttemptSession; fate: DraftFate }> {
  if (takeTestStore.getState().attemptId === attemptId)
    return { session: await getAttempt(attemptId, signal), fate: ALL_WELL };
  await handOver(attemptId);
  const session = await getAttempt(attemptId, signal);
  if (
    session.attempt.status !== "in_progress" ||
    session.superseded === true ||
    isLeftBehind(attemptId, session.sessionId)
  )
    await handOver(attemptId, true);
  signal.throwIfAborted();
  return { session, fate: takeFate(attemptId) };
}

async function handOver(attemptId: string, settled = false): Promise<void> {
  const fate = await sendOverdueDraft(attemptId, settled);
  if (fate !== null) holdFate(attemptId, fate);
}
