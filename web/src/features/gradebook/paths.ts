/**
 * gradebookPath is the gradebook of `classId` opened on the page that holds
 * `studentId`'s row, tinted: where a student's "View results" goes (T-R9.7).
 */
export function gradebookPath(classId: string, studentId: string): string {
  const query = new URLSearchParams({ class: classId, student: studentId });
  return `/teacher/gradebook?${query.toString()}`;
}
