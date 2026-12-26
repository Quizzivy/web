import { z } from "zod";
import type { Answer } from "./api";

const prefix = "quizzivy.answer-draft.";

/** How long a student's unsent answers stay in a browser that other people use (spec §9). */
const KEPT_FOR_OTHERS_MS = 7 * 24 * 60 * 60 * 1000;

const answerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("choice"), optionIds: z.array(z.string()) }),
  z.object({ type: z.literal("true_false"), value: z.boolean() }),
  z.object({ type: z.literal("text"), value: z.string() }),
  z.object({
    type: z.literal("fill_blank"),
    values: z.record(z.string(), z.string()),
  }),
  z.object({
    type: z.literal("matching"),
    pairs: z.record(z.string(), z.string()),
  }),
]);

/**
 * The answers parse one entry at a time: an entry this build cannot read, a
 * newer answer shape or a damaged value, is dropped and the rest of the
 * draft is kept.
 */
const answersSchema = z.record(z.string(), z.unknown()).transform((entries) => {
  const answers: Record<string, Answer> = {};
  for (const [questionId, entry] of Object.entries(entries)) {
    const parsed = answerSchema.safeParse(entry);
    if (parsed.success) answers[questionId] = parsed.data;
  }
  return answers;
});

/** A draft written before v1.1 says neither when its answers were typed nor how far the device's clock was off. */
const schema = z.object({
  studentId: z.string(),
  sessionId: z.string(),
  deadlineAt: z.number(),
  answers: answersSchema,
  typedAt: z.record(z.string(), z.number()).catch({}),
  offsetMs: z.number().catch(0),
});

/**
 * Unsent is the answers a tab holds and the server does not: each question's
 * answer, and when it was last changed, in milliseconds on the server's clock
 * as the device reckons it.
 */
export type Unsent = Readonly<{
  answers: Record<string, Answer>;
  typedAt: Record<string, number>;
}>;

/** AnswerDraft is what the browser keeps of one attempt while answers wait to be saved. */
export type AnswerDraft = Unsent &
  Readonly<{
    studentId: string;
    sessionId: string;
    deadlineAt: number;
    /** The server's clock minus the device's, when the draft was written. */
    offsetMs: number;
  }>;

/**
 * readDraft returns this student's unconfirmed answers under this session, or
 * null when there are none, whatever their deadline: whether the time is up is
 * the server's to say. A draft that nobody can read is removed.
 */
export function readDraft(
  attemptId: string,
  studentId: string,
  sessionId: string,
): StrandedDraft | null {
  const draft = strandedDraft(attemptId, studentId);
  if (draft === null) dropDamaged(prefix + attemptId);
  return draft !== null && draft.sessionId === sessionId ? draft : null;
}

/**
 * writeDraft persists unconfirmed answers without tokens, including during a
 * network outage, and returns the text it wrote, which dropDraft takes back: null
 * when the browser refused it.
 */
export function writeDraft(attemptId: string, draft: AnswerDraft): string | null {
  try {
    const raw = JSON.stringify(draft);
    localStorage.setItem(prefix + attemptId, raw);
    return raw;
  } catch {
    return null;
  }
}

/** StrandedDraft is a draft as the browser holds it, with the text it was read from. */
export type StrandedDraft = AnswerDraft & Readonly<{ raw: string }>;

/**
 * strandedDraft returns the draft this browser holds for the attempt, whatever
 * session wrote it, when it is this student's and holds at least one answer,
 * and null otherwise. It changes nothing: a draft that does not parse, that is
 * another student's or that is past its own deadline is neither rewritten nor
 * removed.
 */
export function strandedDraft(
  attemptId: string,
  studentId: string,
): StrandedDraft | null {
  try {
    const raw = localStorage.getItem(prefix + attemptId);
    if (raw === null) return null;
    const parsed = schema.safeParse(JSON.parse(raw));
    if (
      !parsed.success ||
      parsed.data.studentId !== studentId ||
      Object.keys(parsed.data.answers).length === 0
    )
      return null;
    return { ...parsed.data, raw };
  } catch {
    return null;
  }
}

/**
 * isOverdue says whether the draft's time is up, on the server's clock as the
 * device reckoned it when it wrote the draft. The server may know of a later
 * deadline, and says so when it is asked to take the answers.
 */
export function isOverdue(draft: AnswerDraft): boolean {
  return leftMs(draft) <= 0;
}

function leftMs(draft: AnswerDraft): number {
  return draft.deadlineAt - Date.now() - draft.offsetMs;
}

/**
 * isOld says whether the last answer was typed too long ago for the draft to
 * stay among other people. A draft from before v1.1 does not say when, and
 * counts from its deadline. A typing time as far ahead is no better: the
 * device's clock was set back since, and nobody knows how old the draft is.
 */
function isOld(draft: DraftFrame): boolean {
  const typed = Object.values(draft.typedAt);
  const now = Date.now() + draft.offsetMs;
  if (typed.length === 0) return now - draft.deadlineAt >= KEPT_FOR_OTHERS_MS;
  return Math.abs(now - Math.max(...typed)) >= KEPT_FOR_OTHERS_MS;
}

/** heldDrafts lists the attempts this browser holds a draft of this student's for, with the time each has left. */
export function heldDrafts(
  studentId: string,
): Readonly<{ attemptId: string; leftMs: number }>[] {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length))
      .flatMap((attemptId) => {
        const draft = strandedDraft(attemptId, studentId);
        return draft === null ? [] : [{ attemptId, leftMs: leftMs(draft) }];
      });
  } catch {
    return [];
  }
}

/**
 * dropDraft removes the draft that was read as `raw`, and leaves one a live
 * tab has rewritten since.
 */
export function dropDraft(attemptId: string, raw: string): void {
  try {
    if (localStorage.getItem(prefix + attemptId) === raw)
      localStorage.removeItem(prefix + attemptId);
  } catch {
    return;
  }
}

/**
 * clearAnswerDrafts removes this student's unsent answers from the browser as
 * they sign out. Another student's stay until that student is back: the next
 * person on a shared computer cannot know of them.
 */
export function clearAnswerDrafts(studentId: string): void {
  removeWhere((draft) => draft?.studentId === studentId);
}

/**
 * dropOldDrafts removes the answers that students other than `studentId` left
 * in this browser too long ago, and those nobody can read. A student's own are
 * never too old for them: they are sent when the student is back.
 */
export function dropOldDrafts(studentId?: string): void {
  removeWhere(
    (draft) => draft === null || (draft.studentId !== studentId && isOld(draft)),
  );
}

function removeWhere(matches: (draft: DraftFrame | null) => boolean): void {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith(prefix) && matches(frameOf(key))) localStorage.removeItem(key);
  } catch {
    return;
  }
}

/** dropDamaged removes a draft that nobody can read. */
function dropDamaged(key: string): void {
  if (frameOf(key) !== null) return;
  try {
    localStorage.removeItem(key);
  } catch {
    return;
  }
}

type DraftFrame = z.infer<typeof schema>;

/** frameOf is the draft `key` holds, whoever wrote it, or null for one that does not parse. */
function frameOf(key: string): DraftFrame | null {
  try {
    const parsed = schema.safeParse(JSON.parse(localStorage.getItem(key) ?? "null"));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
