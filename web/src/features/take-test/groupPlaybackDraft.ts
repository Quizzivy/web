import { z } from "zod";

const prefix = "quizzivy.group-play.";
const schema = z.object({
  studentId: z.string(),
  attemptId: z.string(),
  deadlineAt: z.number(),
  playId: z.uuid(),
  recordingId: z.uuid(),
  minimumPlays: z.number().int().positive(),
});

export type PendingGroupPlay = z.infer<typeof schema>;

/** readGroupPlays recovers this learner's pending gestures while the attempt remains writable. */
export function readGroupPlays(
  studentId: string,
  attemptId: string,
  serverTime: number,
  deadlineAt?: number,
): PendingGroupPlay[] {
  const plays: PendingGroupPlay[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      const parsed = schema.safeParse(parse(localStorage.getItem(key)));
      if (!parsed.success) {
        localStorage.removeItem(key);
        continue;
      }
      const owned =
        parsed.data.studentId === studentId && parsed.data.attemptId === attemptId;
      const expires = owned
        ? (deadlineAt ?? parsed.data.deadlineAt)
        : parsed.data.deadlineAt;
      if (expires <= serverTime) localStorage.removeItem(key);
      else if (owned) plays.push({ ...parsed.data, deadlineAt: expires });
    }
  } catch {
    return plays;
  }
  return plays.sort((a, b) => a.minimumPlays - b.minimumPlays);
}

function parse(raw: string | null): unknown {
  try {
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

/** persistGroupPlay keeps a gesture's identity for idempotent retry after a lost response or reload. */
export function persistGroupPlay(play: PendingGroupPlay): void {
  try {
    localStorage.setItem(prefix + play.playId, JSON.stringify(play));
  } catch {
    return;
  }
}

/** forgetGroupPlay removes only an acknowledged gesture, leaving other tabs' writes intact. */
export function forgetGroupPlay(playId: string): void {
  try {
    localStorage.removeItem(prefix + playId);
  } catch {
    return;
  }
}

/** clearGroupPlayDrafts removes this student's unconfirmed plays from the browser as they sign out. Another student's stay, as their answers do. */
export function clearGroupPlayDrafts(studentId: string): void {
  removeWhere((play) => play?.studentId === studentId);
}

/** dropEndedGroupPlays removes the plays that students other than `studentId` left for a paper whose time is up, and those nobody can read. */
export function dropEndedGroupPlays(studentId?: string): void {
  removeWhere(
    (play) =>
      play === null || (play.studentId !== studentId && play.deadlineAt <= Date.now()),
  );
}

function removeWhere(matches: (play: PendingGroupPlay | null) => boolean): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      const play = schema.safeParse(parse(localStorage.getItem(key)));
      if (matches(play.success ? play.data : null)) localStorage.removeItem(key);
    }
  } catch {
    return;
  }
}
