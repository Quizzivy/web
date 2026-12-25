import { ApiError, type ApiErrorCode } from "@/lib/api/errors";
import { sendLateAnswers } from "./api";
import type { Unsent } from "./draft";
import { notReached, refusedClock, type PaperClock } from "./timeLeft";

/**
 * LateOutcome is what the server did with answers that missed the deadline.
 * `kept` names the questions whose answer the teacher can read and which does
 * not count, and in `lostIds` those whose answer neither counts nor was kept; a
 * question in neither lost nothing. `open` says the time is not up after all:
 * the deadline moved later meanwhile, or the device's clock runs ahead, so the
 * answers are saved as usual. `superseded` says the student went on with the
 * paper in another tab or device. `refused` says the paper takes them no more,
 * because it was handed in before its time, went on elsewhere and has ended, or
 * was voided, and names in `lostIds` the questions whose answer is not the one
 * that counts: none on a voided paper, of which nothing counts and which has a
 * notice of its own.
 */
export type LateOutcome =
  | {
      readonly kind: "kept";
      readonly questionIds: readonly string[];
      readonly lostIds: readonly string[];
    }
  | { readonly kind: "open"; readonly clock: PaperClock }
  | { readonly kind: "superseded" }
  | { readonly kind: "refused"; readonly lostIds: readonly string[] };

const REFUSALS: ReadonlySet<string> = new Set<ApiErrorCode>([
  "ATTEMPT_CLOSED",
  "ATTEMPT_VOIDED",
  "VALIDATION_FAILED",
]);

/**
 * keepLate sends answers whose attempt's time is up, under the session that
 * wrote them, each with the time the device says it was typed. It rejects when
 * the server could not be asked, and the answers are then still to be sent.
 */
export async function keepLate(
  attemptId: string,
  sessionId: string,
  unsent: Unsent,
): Promise<LateOutcome> {
  const answers = Object.fromEntries(
    Object.entries(unsent.answers).map(([questionId, answer]) => {
      const typedAt = unsent.typedAt[questionId];
      return [
        questionId,
        typedAt === undefined
          ? { answer }
          : { answer, typedAt: new Date(typedAt).toISOString() },
      ];
    }),
  );
  try {
    const taken = await sendLateAnswers(attemptId, { sessionId, answers });
    return { kind: "kept", questionIds: taken.late, lostIds: taken.notKept };
  } catch (error) {
    if (notReached(error)) return { kind: "open", clock: refusedClock(error) };
    if (!(error instanceof ApiError)) throw error;
    if (error.code === "SESSION_SUPERSEDED") return { kind: "superseded" };
    if (error.code === "ATTEMPT_VOIDED") return { kind: "refused", lostIds: [] };
    if (REFUSALS.has(error.code))
      return { kind: "refused", lostIds: missing(error, Object.keys(answers)) };
    throw error;
  }
}

/** missing is the questions of `sent` a refusal says the paper lacks: all of them when it names none. */
function missing(error: ApiError, sent: readonly string[]): readonly string[] {
  const named = error.details?.["questionIds"];
  return Array.isArray(named) ? sent.filter((id) => named.includes(id)) : sent;
}
