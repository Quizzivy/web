import { ApiError, type ApiErrorCode } from "@/lib/api/errors";
import { useAuthStore } from "@/stores/auth";
import { saveAnswers } from "./api";
import {
  dropDraft,
  dropOldDrafts,
  heldDrafts,
  isOverdue,
  strandedDraft,
  type StrandedDraft,
} from "./draft";
import { dropEndedGroupPlays } from "./groupPlaybackDraft";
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
 * DraftFate names the questions of a draft whose answer does not count, or may
 * not: the `late` ones, which the server kept for the teacher, the `lost` ones,
 * which it did not keep, and the `replaced` ones, left behind when the student
 * went on with the paper somewhere else, which nobody can say were saved.
 */
export type DraftFate = Readonly<{
  late: readonly string[];
  lost: readonly string[];
  replaced: readonly string[];
}>;

/** ALL_WELL is a draft that lost nothing. */
export const ALL_WELL: DraftFate = { late: [], lost: [], replaced: [] };

/** isWell says that there is nothing to tell the student. */
export function isWell({ late, lost, replaced }: DraftFate): boolean {
  return late.length + lost.length + replaced.length === 0;
}

/** bothFates is what became of two drafts of one attempt. */
export function bothFates(a: DraftFate, b: DraftFate): DraftFate {
  return {
    late: [...a.late, ...b.late],
    lost: [...a.lost, ...b.lost],
    replaced: [...a.replaced, ...b.replaced],
  };
}

function draftOf(attemptId: string): StrandedDraft | null {
  const studentId = useAuthStore.getState().user?.id;
  return studentId === undefined ? null : strandedDraft(attemptId, studentId);
}

/** What became of drafts and could not be told yet, by attempt, with whose they were. */
const untold = new Map<string, Readonly<{ studentId: string; fate: DraftFate }>>();

/** holdFate keeps what became of a draft until the student can be told. */
export function holdFate(attemptId: string, fate: DraftFate): void {
  const studentId = useAuthStore.getState().user?.id;
  if (studentId === undefined || isWell(fate)) return;
  untold.set(attemptId, { studentId, fate: bothFates(takeFate(attemptId), fate) });
}

/** takeFate returns what is still to be told of the attempt, once. */
export function takeFate(attemptId: string): DraftFate {
  const held = untold.get(attemptId);
  untold.delete(attemptId);
  return held !== undefined && held.studentId === useAuthStore.getState().user?.id
    ? held.fate
    : ALL_WELL;
}

/** isLeftBehind says that this browser holds answers typed under another session than `sessionId`. */
export function isLeftBehind(attemptId: string, sessionId: string): boolean {
  const draft = draftOf(attemptId);
  return draft !== null && draft.sessionId !== sessionId;
}

/**
 * sendLateDraft hands over the draft of an attempt whose time is up, and
 * resolves to what became of it. The draft is removed once the server has kept
 * or refused it; it stays when the time turns out not to be up. It rejects,
 * leaving the draft, when the server could not be asked.
 */
async function sendLateDraft(
  attemptId: string,
  draft: StrandedDraft,
): Promise<DraftFate> {
  const outcome = await keepLate(attemptId, draft.sessionId, draft);
  if (outcome.kind === "open") return ALL_WELL;
  dropDraft(attemptId, draft.raw);
  if (outcome.kind === "superseded") return leftBehind(draft);
  return {
    ...ALL_WELL,
    late: outcome.kind === "kept" ? outcome.questionIds : [],
    lost: outcome.lostIds,
  };
}

/** leftBehind is the fate of a draft whose session is no longer the attempt's. */
function leftBehind(draft: StrandedDraft): DraftFate {
  return { ...ALL_WELL, replaced: Object.keys(draft.answers) };
}

/**
 * saveStrandedDraft sends the answers a closed tab left in this browser for
 * the attempt, under the session that wrote them, and returns once the server
 * has saved them, kept them as late or refused them with one of the attempt's
 * own codes; the draft is then removed. It resolves to what became of them,
 * nothing to tell when they were saved in time. It rejects, leaving the draft,
 * on any other failure.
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
    dropDraft(attemptId, draft.raw);
    return error.code === "SESSION_SUPERSEDED" ? leftBehind(draft) : ALL_WELL;
  }
  dropDraft(attemptId, draft.raw);
  return ALL_WELL;
}

/**
 * sendOverdueDraft hands over the attempt's draft when its time is up, and
 * does nothing for one that may still be saved. A draft that could not be sent
 * stays for the next time, and null says so. `settled` is set once the
 * server has said that the attempt is over or went on elsewhere, whatever this
 * device's clock says.
 */
export async function sendOverdueDraft(
  attemptId: string,
  settled = false,
): Promise<DraftFate | null> {
  const draft = draftOf(attemptId);
  if (draft === null || !(settled || isOverdue(draft))) return ALL_WELL;
  try {
    return await sendLateDraft(attemptId, draft);
  } catch {
    return null;
  }
}

/** SentDraft is an attempt and what became of the draft of it that was just sent. */
export type SentDraft = Readonly<{ attemptId: string; fate: DraftFate }>;

/**
 * sendOverdueDrafts hands over every draft of the signed-in student whose time
 * is up, one attempt after another. `told` lists what there is to tell the
 * student, with what an earlier hand-over could not tell, `waiting` says that
 * the server could not be asked about one, and `nextDueMs` is when the next one
 * runs out of time, null when none will. What other students left in this
 * browser too long ago goes first.
 */
export async function sendOverdueDrafts(): Promise<{
  told: SentDraft[];
  waiting: boolean;
  nextDueMs: number | null;
}> {
  const studentId = useAuthStore.getState().user?.id;
  if (studentId === undefined) return { told: [], waiting: false, nextDueMs: null };
  dropOldDrafts(studentId);
  dropEndedGroupPlays(studentId);
  let waiting = false;
  const overdue = heldDrafts(studentId).filter(({ leftMs }) => leftMs <= 0);
  for (const { attemptId } of overdue) {
    const fate = await sendOverdueDraft(attemptId);
    if (fate === null) waiting = true;
    else holdFate(attemptId, fate);
  }
  const told = [...untold.keys()]
    .map((attemptId) => ({ attemptId, fate: takeFate(attemptId) }))
    .filter(({ fate }) => !isWell(fate));
  const toCome = heldDrafts(studentId).flatMap(({ leftMs }) =>
    leftMs > 0 ? [leftMs] : [],
  );
  return { told, waiting, nextDueMs: toCome.length === 0 ? null : Math.min(...toCome) };
}
