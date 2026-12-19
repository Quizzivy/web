import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { components, operations } from "@/lib/api/schema";

/** CourseSummary is a card on Courses. */
export type CourseSummary = components["schemas"]["CourseSummary"];

/** Course is a course with its units and their lessons, in order. */
export type Course = components["schemas"]["Course"];

/** CourseUnit is one unit of a course and when it opens. */
export type CourseUnit = components["schemas"]["CourseUnit"];

/** CourseLessonRow is a lesson's line in its course. */
export type CourseLessonRow = components["schemas"]["CourseLessonRow"];

/** LessonKind is one of the five kinds of lesson. */
export type LessonKind = components["schemas"]["LessonKind"];

/** LearnStatus is whether a course or a lesson is out: draft or published. */
export type LearnStatus = components["schemas"]["LearnStatus"];

/** UnitReleaseRule is when a unit opens for a class. */
export type UnitReleaseRule = components["schemas"]["UnitReleaseRule"];

/** CourseLesson is one lesson whole: what it holds and the files it shows, signed. */
export type CourseLesson = components["schemas"]["CourseLesson"];

/** CoursePace is how a class works through a course. */
export type CoursePace = components["schemas"]["CoursePace"];

/** CourseClass is one of the caller's classes that have a course, with its settings and its figures. */
export type CourseClass = components["schemas"]["CourseClassProgress"];

/** CourseStudent is how far one student is with a course. */
export type CourseStudent = components["schemas"]["CourseStudent"];

/** CourseProgress is how a course is going with the caller's students. */
export type CourseProgress = components["schemas"]["CourseProgress"];

/** CoursePreview is a course as a student finds it: its published lessons, all open. */
export type CoursePreview = components["schemas"]["CoursePreview"];

type JsonBody<O extends keyof operations> = operations[O] extends {
  requestBody: { content: { "application/json": infer B } };
}
  ? B
  : never;

/** CourseCreate is the body of createCourse. */
export type CourseCreate = JsonBody<"createCourse">;

/** CourseUpdate is the body of updateCourse. */
export type CourseUpdate = JsonBody<"updateCourse">;

/** CourseOutline is the body of saveCourseOutline: every unit and every lesson, in order. */
export type CourseOutline = JsonBody<"saveCourseOutline">;

/** UnitCreate is the body of addCourseUnit. */
export type UnitCreate = JsonBody<"addCourseUnit">;

/** UnitUpdate is the body of updateCourseUnit. */
export type UnitUpdate = JsonBody<"updateCourseUnit">;

/** LessonCreate is the body of addCourseLesson. */
export type LessonCreate = JsonBody<"addCourseLesson">;

/** LessonUpdate is the body of updateCourseLesson. */
export type LessonUpdate = JsonBody<"updateCourseLesson">;

/** PaceSettings is when a class starts a course and at what pace. */
export type PaceSettings = Required<JsonBody<"updateCourseClass">>;

/** COURSES_PAGE is how many cards Courses shows on a page. */
export const COURSES_PAGE = 24;

/** COURSES_KEY heads the pages of the caller's own courses. */
export const COURSES_KEY = ["courses"] as const;

/** courseKey heads everything read about one course. */
export function courseKey(id: string) {
  return ["course", id] as const;
}

/** courseDetailsKey is the course itself, with its units and lessons. */
export function courseDetailsKey(id: string) {
  return [...courseKey(id), "details"] as const;
}

/** ListCoursesParams narrows Courses: a status, a search by title, a page. */
export type ListCoursesParams = Readonly<{
  status: LearnStatus | null;
  q: string;
  page: number;
}>;

/** coursesQuery reads a page of the caller's own courses with the count of each status. */
export function coursesQuery(params: ListCoursesParams) {
  return queryOptions({
    queryKey: [...COURSES_KEY, params],
    queryFn: ({ signal }) =>
      api("get", "/teacher/courses", {
        query: {
          ...(params.q === "" ? {} : { q: params.q }),
          ...(params.status === null ? {} : { status: params.status }),
          page: params.page,
          limit: COURSES_PAGE,
        },
        signal,
      }),
  });
}

/** courseQuery reads one course the caller owns or was given. */
export function courseQuery(id: string) {
  return queryOptions({
    queryKey: courseDetailsKey(id),
    queryFn: ({ signal }) =>
      api("get", "/teacher/courses/{id}", { path: { id }, signal }),
  });
}

/** courseClassesQuery reads the caller's classes that have a course, by name, archived ones last. */
export function courseClassesQuery(id: string) {
  return queryOptions({
    queryKey: [...courseKey(id), "classes"],
    queryFn: ({ signal }) =>
      api("get", "/teacher/courses/{id}/classes", { path: { id }, signal }),
  });
}

/** CourseStudentsParams narrows one class's students: a search, those who need a look, a page. */
export type CourseStudentsParams = Readonly<{
  q: string;
  attention: boolean;
  page: number;
  limit: number;
}>;

/** courseStudentsQuery reads a page of one class's students, the ones who need a look first. */
export function courseStudentsQuery(
  id: string,
  classId: string,
  { q, attention, page, limit }: CourseStudentsParams,
) {
  return queryOptions({
    queryKey: [...courseKey(id), "students", classId, { q, attention, page, limit }],
    queryFn: ({ signal }) =>
      api("get", "/teacher/courses/{id}/classes/{classId}/students", {
        path: { id, classId },
        query: {
          ...(q === "" ? {} : { q }),
          ...(attention ? { attention } : {}),
          page,
          limit,
        },
        signal,
      }),
  });
}

/** courseProgressQuery reads how a course is going with all the caller's classes, or with one. */
export function courseProgressQuery(id: string, classId?: string) {
  return queryOptions({
    queryKey: [...courseKey(id), "progress", classId ?? null],
    queryFn: ({ signal }) =>
      api("get", "/teacher/courses/{id}/progress", {
        path: { id },
        query: classId === undefined ? {} : { classId },
        signal,
      }),
  });
}

/** coursePreviewQuery reads a course as a student finds it. */
export function coursePreviewQuery(id: string) {
  return queryOptions({
    queryKey: [...courseKey(id), "preview"],
    queryFn: ({ signal }) =>
      api("get", "/teacher/courses/{id}/preview", { path: { id }, signal }),
  });
}

/** lessonKey heads everything read about one lesson. */
export function lessonKey(id: string) {
  return ["course-lesson", id] as const;
}

/** lessonQuery reads one lesson whole. */
export function lessonQuery(id: string) {
  return queryOptions({
    queryKey: lessonKey(id),
    queryFn: ({ signal }) =>
      api("get", "/teacher/lessons/{id}", { path: { id }, signal }),
  });
}

/** addCourseClasses gives a published course to more of the caller's classes, all with the same start and pace. */
export function addCourseClasses(
  id: string,
  classIds: readonly string[],
  settings: PaceSettings,
) {
  return api("post", "/teacher/courses/{id}/classes", {
    path: { id },
    body: { classIds: [...classIds], ...settings },
  });
}

/** updateCourseClass changes when one class starts a course or its pace. */
export function updateCourseClass(id: string, classId: string, settings: PaceSettings) {
  return api("patch", "/teacher/courses/{id}/classes/{classId}", {
    path: { id, classId },
    body: settings,
  });
}

/** removeCourseClass takes a course away from one class; its students' progress is kept. */
export function removeCourseClass(id: string, classId: string) {
  return api("delete", "/teacher/courses/{id}/classes/{classId}", {
    path: { id, classId },
  });
}

/** createCourse makes an empty draft course. */
export function createCourse(body: CourseCreate) {
  return api("post", "/teacher/courses", { body });
}

/** updateCourse changes a course's title, level or description. */
export function updateCourse(id: string, body: CourseUpdate) {
  return api("patch", "/teacher/courses/{id}", { path: { id }, body });
}

/** deleteCourse deletes a course no class has; otherwise it answers 409. */
export function deleteCourse(id: string) {
  return api("delete", "/teacher/courses/{id}", { path: { id } });
}

/** copyCourse makes the caller's own copy of a course they may open. */
export function copyCourse(id: string) {
  return api("post", "/teacher/courses/{id}/copy", { path: { id } });
}

/** publishCourse publishes a course and, when asked, every finished draft lesson with it. */
export function publishCourse(id: string, withFinishedDrafts: boolean) {
  return api("post", "/teacher/courses/{id}/publish", {
    path: { id },
    body: { withFinishedDrafts },
  });
}

/** saveCourseOutline puts the units and the lessons in order, all in one step. */
export function saveCourseOutline(id: string, body: CourseOutline) {
  return api("put", "/teacher/courses/{id}/outline", { path: { id }, body });
}

/** addUnit adds a unit at the end of a course. */
export function addUnit(courseId: string, body: UnitCreate) {
  return api("post", "/teacher/courses/{id}/units", { path: { id: courseId }, body });
}

/** updateUnit renames a unit or changes when it opens. */
export function updateUnit(id: string, body: UnitUpdate) {
  return api("patch", "/teacher/units/{id}", { path: { id }, body });
}

/** deleteUnit deletes a unit with its lessons. */
export function deleteUnit(id: string) {
  return api("delete", "/teacher/units/{id}", { path: { id } });
}

/** addLesson adds a draft lesson at the end of a unit. */
export function addLesson(unitId: string, body: LessonCreate) {
  return api("post", "/teacher/units/{id}/lessons", { path: { id: unitId }, body });
}

/** updateLesson changes a lesson: what it holds, whether it is out, or its unit. */
export function updateLesson(id: string, body: LessonUpdate) {
  return api("patch", "/teacher/lessons/{id}", { path: { id }, body });
}

/** deleteLesson deletes a lesson with its students' progress on it. */
export function deleteLesson(id: string) {
  return api("delete", "/teacher/lessons/{id}", { path: { id } });
}

/** refreshCourse reads again everything shown about one course, and the cards that count its units. */
export async function refreshCourse(client: QueryClient, id: string) {
  await Promise.all([
    client.invalidateQueries({ queryKey: courseKey(id) }),
    client.invalidateQueries({ queryKey: COURSES_KEY }),
  ]);
}
