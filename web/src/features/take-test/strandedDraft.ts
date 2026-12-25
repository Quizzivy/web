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

/**
 * DraftFate names the questions of a draft whose answer does not count: the
 * `late` ones, which the server kept for the teacher, and the `lost` ones,
 * which it did not keep.
 */
export type DraftFate = Readonly<{
  late: readonly string[];
  lost: readonly string[];
}>;

/** ALL_WELL is a draft that lost nothing: saved, or older than what counts. */
const ALL_WELL: DraftFate = { late: [], lost: [] };

function draftOf(attemptId: string): StrandedDraft | null {
  const studentId = useAuthStore.getState().user?.id;
  return studentId === undefined ? null : strandedDraft(attemptId, studentId);
}

/**
 * sendLateDraft hands over the draft of an attempt whose time is up, and
 * resolves to what became of it. The draft is removed once the server has kept or refused it; it stays when the deadline
 * turns out to have moved later. It rejects, leaving the draft, when the
 * server could not be asked.
 */
async function sendLateDraft(
  attemptId: string,
  draft: StrandedDraft,
): Promise<DraftFate> {
  const outcome = await keepLate(attemptId, draft.sessionId, draft);
  if (outcome.kind === "open") return ALL_WELL;
  dropDraft(attemptId, draft.raw);
  if (outcome.kind === "kept")
    return { late: outcome.questionIds, lost: outcome.lostIds };
  if (outcome.kind === "refused") return { late: [], lost: Object.keys(draft.answers) };
  return ALL_WELL;
}

/**
 * saveStrandedDraft sends the answers a closed tab left in this browser for
 * the attempt, under the session that wrote them, and returns once the server
 * has saved them, kept them as late or refused them with one of the attempt's
 * own codes; the draft is then removed. It resolves to the questions whose
 * answer does not count, none when they were saved in time. It rejects,
 * leaving the draft, on any other failure.
 */
export async function saveStrandedDraft(attemptId: string): Promise<DraftFate> {
  const draft = draftOf(attemptId);
  if (draft === null) return ALL_WELL;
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
  return ALL_WELL;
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
): Promise<DraftFate> {
  const draft = draftOf(attemptId);
  if (draft === null || !(ended || isOverdue(draft))) return ALL_WELL;
  try {
    return await sendLateDraft(attemptId, draft);
  } catch {
    return ALL_WELL;
  }
}

/** SentDraft is an attempt and what became of the draft of it that was just sent. */
export type SentDraft = Readonly<{ attemptId: string; fate: DraftFate }>;

/**
 * sendOverdueDrafts hands over every draft of the signed-in student whose time
 * is up, one attempt after another, and resolves to those with an answer that
 * does not count.
 */
export async function sendOverdueDrafts(): Promise<SentDraft[]> {
  const studentId = useAuthStore.getState().user?.id;
  if (studentId === undefined) return [];
  const sent: SentDraft[] = [];
  for (const attemptId of overdueAttempts(studentId)) {
    const fate = await sendOverdueDraft(attemptId);
    if (fate.late.length + fate.lost.length > 0) sent.push({ attemptId, fate });
  }
  return sent;
}
