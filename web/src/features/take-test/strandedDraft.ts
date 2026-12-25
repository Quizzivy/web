import { ApiError, type ApiErrorCode } from "@/lib/api/errors";
import { useAuthStore } from "@/stores/auth";
import { saveAnswers } from "./api";
import {
  dropDraft,
  isOverdue,
  overdueAttempts,
  strandedDraft,
  type StrandedDraft,
} from "./draft";
import { keepLate } from "./lateAnswers";

const LATE: ReadonlySet<string> = new Set<ApiErrorCode>([
  "DEADLINE_PASSED",
  "ATTEMPT_CLOSED",
]);

const REFUSALS: ReadonlySet<string> = new Set<ApiErrorCode>([
  "SESSION_SUPERSEDED",
  "VALIDATION_FAILED",
]);

/** NONE_LATE is the answer when nothing was kept as late. */
const NONE_LATE: readonly string[] = [];

function draftOf(attemptId: string): StrandedDraft | null {
  const studentId = useAuthStore.getState().user?.id;
  return studentId === undefined ? null : strandedDraft(attemptId, studentId);
}

/**
 * sendLateDraft hands over the draft of an attempt whose time is up, and
 * resolves to the questions whose answer the server kept as late. The draft is
 * removed once the server has kept or refused it; it stays when the deadline
 * turns out to have moved later. It rejects, leaving the draft, when the
 * server could not be asked.
 */
async function sendLateDraft(
  attemptId: string,
  draft: StrandedDraft,
): Promise<readonly string[]> {
  const outcome = await keepLate(attemptId, draft.sessionId, draft);
  if (outcome.kind === "open") return NONE_LATE;
  dropDraft(attemptId, draft.raw);
  return outcome.kind === "kept" ? outcome.questionIds : NONE_LATE;
}

/**
 * saveStrandedDraft sends the answers a closed tab left in this browser for
 * the attempt, under the session that wrote them, and returns once the server
 * has saved them, kept them as late or refused them with one of the attempt's
 * own codes; the draft is then removed. It resolves to the questions whose
 * answer was kept as late, none when they were saved in time. It rejects,
 * leaving the draft, on any other failure.
 */
export async function saveStrandedDraft(attemptId: string): Promise<readonly string[]> {
  const draft = draftOf(attemptId);
  if (draft === null) return NONE_LATE;
  try {
    await saveAnswers(attemptId, {
      sessionId: draft.sessionId,
      answers: draft.answers,
    });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (LATE.has(error.code)) return sendLateDraft(attemptId, draft);
    if (!REFUSALS.has(error.code)) throw error;
  }
  dropDraft(attemptId, draft.raw);
  return NONE_LATE;
}

/**
 * sendOverdueDraft hands over the attempt's draft when its time is up, and
 * does nothing for one that may still be saved. A draft that could not be sent
 * stays for the next time, so this never rejects. `ended` is set once the
 * server has said the attempt is over, whatever this device's clock says.
 */
export async function sendOverdueDraft(
  attemptId: string,
  ended = false,
): Promise<readonly string[]> {
  const draft = draftOf(attemptId);
  if (draft === null || !(ended || isOverdue(draft))) return NONE_LATE;
  try {
    return await sendLateDraft(attemptId, draft);
  } catch {
    return NONE_LATE;
  }
}

/** LateDraft is an attempt and the questions of it whose answers were just kept as late. */
export type LateDraft = Readonly<{
  attemptId: string;
  questionIds: readonly string[];
}>;

/**
 * sendOverdueDrafts hands over every draft of the signed-in student whose time
 * is up, one attempt after another, and resolves to those some answers were
 * kept for.
 */
export async function sendOverdueDrafts(): Promise<LateDraft[]> {
  const studentId = useAuthStore.getState().user?.id;
  if (studentId === undefined) return [];
  const sent: LateDraft[] = [];
  for (const attemptId of overdueAttempts(studentId)) {
    const questionIds = await sendOverdueDraft(attemptId);
    if (questionIds.length > 0) sent.push({ attemptId, questionIds });
  }
  return sent;
}
