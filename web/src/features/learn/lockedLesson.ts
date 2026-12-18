import { ApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

/** LessonLock is why a lesson is closed and what opens it, as `LESSON_LOCKED` details it. */
export type LessonLock = Readonly<{
  courseId: string;
  reason: "after_lesson" | components["schemas"]["UnitLockReason"];
  unitNo: number;
  lesson: components["schemas"]["PersonRef"] | null;
  afterUnitNo: number | null;
  opensOn: string | null;
}>;

/** lockOf reads a refusal of a lesson that is not open yet, or null for any other error. */
export function lockOf(error: unknown): LessonLock | null {
  if (!(error instanceof ApiError) || error.code !== "LESSON_LOCKED") return null;
  return (error.details ?? null) as LessonLock | null;
}

/** isMissing tells a read of something that is not there, or not the student's to see. */
export function isMissing(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
