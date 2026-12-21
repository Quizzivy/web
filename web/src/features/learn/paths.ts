/** LEARN_PATH is Learn, the student's root destination for courses and words. */
export const LEARN_PATH = "/learn";

/** coursePath is a course's own page. */
export function coursePath(courseId: string): string {
  return `${LEARN_PATH}/courses/${courseId}`;
}

/** lessonPath is a lesson's own page. */
export function lessonPath(lessonId: string): string {
  return `${LEARN_PATH}/lessons/${lessonId}`;
}

/** sessionPath is a practice session: every word due, or those of one list or one lesson. */
export function sessionPath(only: { list?: string; lesson?: string } = {}): string {
  const query = new URLSearchParams(only).toString();
  const path = `${LEARN_PATH}/flashcards`;
  return query === "" ? path : `${path}?${query}`;
}
