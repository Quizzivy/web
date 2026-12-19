import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { http, HttpResponse } from "msw";
import { Toaster } from "@/components/ui/sonner";
import CourseDetailPage from "@/features/courses/pages/teacher/CourseDetailPage";
import CoursesPage from "@/features/courses/pages/teacher/CoursesPage";
import LessonEditorPage from "@/features/courses/pages/teacher/LessonEditorPage";
import type { LessonUpdate } from "@/features/courses/api";
import type { components } from "@/lib/api/schema";
import { useAuthStore } from "@/stores/auth";
import { contentWidth } from "@tests/support/contentWidth";
import { contractJson } from "@tests/support/contractResponse";
import { teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import { testFixture } from "../tests/detailHarness";
import { classItem, listSummary, refused } from "../vocabulary/support";
import "@/lib/i18n";

type Schemas = components["schemas"];
type Course = Schemas["Course"];
type CourseUnit = Schemas["CourseUnit"];
type CourseSummary = Schemas["CourseSummary"];
type CourseLesson = Schemas["CourseLesson"];
type LessonRow = Schemas["CourseLessonRow"];
type ClassProgress = Schemas["CourseClassProgress"];
type CourseStudent = Schemas["CourseStudent"];
type CourseProgress = Schemas["CourseProgress"];
type MediaAsset = Schemas["MediaAsset"];
type WordListSummary = Schemas["WordListSummary"];
type Test = Schemas["Test"];

export const BASE = "http://localhost:8080";
export const COURSE_ID = "018f0000-0000-7000-8000-000000000c01";
export const NEW_COURSE_ID = "018f0000-0000-7000-8000-000000000c02";
export const COURSE_PATH = `/teacher/courses/${COURSE_ID}`;
export const ME = { id: teacherUser.id, name: teacherUser.fullName };
export const DUC = {
  id: "018f0000-0000-7000-8000-000000000101",
  name: "Phan Minh Đức",
};

/** lessonId is the id of the fixture lesson numbered `n`. */
export function lessonId(n: number) {
  return `018f0000-0000-7000-8000-0000000001${String(n).padStart(2, "0")}`;
}

/** unitId is the id of the fixture unit numbered `n`. */
export function unitId(n: number) {
  return `018f0000-0000-7000-8000-0000000002${String(n).padStart(2, "0")}`;
}

/** lesson is a published reading of 8 minutes unless `overrides` say otherwise. */
export function lesson(
  n: number,
  title: string,
  overrides: Partial<LessonRow> = {},
): LessonRow {
  return {
    id: lessonId(n),
    kind: "reading",
    title,
    status: "published",
    minutes: 8,
    wordCount: null,
    questionCount: null,
    missing: null,
    ...overrides,
  };
}

/** unit is a unit open with the course unless `overrides` say otherwise. */
export function unit(
  n: number,
  title: string,
  lessons: LessonRow[],
  overrides: Partial<CourseUnit> = {},
): CourseUnit {
  return {
    id: unitId(n),
    title,
    releaseRule: "open",
    releaseOn: null,
    lessons,
    ...overrides,
  };
}

/** THREE_UNITS are two units of two lessons and an empty third one. */
export function threeUnits(): CourseUnit[] {
  return [
    unit(1, "Skimming and scanning", [
      lesson(1, "What skimming is for"),
      lesson(2, "Unit 1 word list", {
        kind: "flashcards",
        minutes: null,
        wordCount: 18,
      }),
    ]),
    unit(
      2,
      "True / False / Not Given",
      [
        lesson(3, "Practice set A", { kind: "test", minutes: null, questionCount: 14 }),
        lesson(4, "Practice set B", {
          kind: "test",
          minutes: null,
          status: "draft",
          missing: "test",
        }),
      ],
      { releaseRule: "after_previous" },
    ),
    unit(3, "Summary completion", [], {
      releaseRule: "on_date",
      releaseOn: "2026-10-05",
    }),
  ];
}

/** courseSummary is a card of `listCourses`. */
export function courseSummary(overrides: Partial<CourseSummary> = {}): CourseSummary {
  return {
    id: COURSE_ID,
    title: "IELTS Reading Foundations",
    level: "b1",
    status: "published",
    unitCount: 6,
    lessonCount: 24,
    classes: [
      { id: "018f0000-0000-7000-8000-0000000000c1", name: "IELTS 6.5 Evening" },
    ],
    averageCompletion: 58,
    access: "owner",
    owner: ME,
    sharedWith: 0,
    updatedAt: "2026-12-17T03:00:00Z",
    ...overrides,
  };
}

/** course is a `getCourse` answer: the signed-in teacher's own, published, with three units, unless `overrides` say otherwise. */
export function course(overrides: Partial<Course> = {}): Course {
  return {
    id: COURSE_ID,
    title: "IELTS Reading Foundations",
    level: "b1",
    description: null,
    status: "published",
    access: "owner",
    owner: ME,
    sharedWith: 0,
    units: threeUnits(),
    createdAt: "2026-12-01T03:00:00Z",
    updatedAt: "2026-12-17T03:00:00Z",
    ...overrides,
  };
}

export const TEST_ID = "018f0000-0000-7000-8000-0000000004e1";

/** classId is the id of the fixture class numbered `n`. */
export function classId(n: number) {
  return `018f0000-0000-7000-8000-0000000000c${n}`;
}

/** courseClass is a class of the caller's that has the course. */
export function courseClass(
  n: number,
  name: string,
  overrides: Partial<ClassProgress> = {},
): ClassProgress {
  return {
    class: { id: classId(n), name },
    archived: false,
    startsOn: "2026-09-21",
    pace: "self_paced",
    students: 24,
    averageCompletion: 21,
    needAttention: 5,
    ...overrides,
  };
}

/** courseStudent is one student of a class, on track with 3 of 4 lessons done unless `overrides` say otherwise. */
export function courseStudent(
  n: number,
  name: string,
  overrides: Partial<CourseStudent> = {},
): CourseStudent {
  return {
    student: {
      id: `018f0000-0000-7000-8000-0000000003${String(n).padStart(2, "0")}`,
      name,
    },
    done: 3,
    total: 4,
    lesson: { id: lessonId(3), name: "Practice set A" },
    reason: null,
    days: null,
    unitsBehind: null,
    ...overrides,
  };
}

/** courseProgress is how the course goes with the caller's classes. */
export function courseProgress(
  overrides: Partial<CourseProgress> = {},
): CourseProgress {
  return {
    students: 24,
    averageCompletion: 21,
    currentUnitForMost: { no: 2, title: "True / False / Not Given" },
    lastActivityAt: "2026-12-18T02:48:00Z",
    needAttention: 5,
    lessons: [],
    ...overrides,
  };
}

/** VIDEO is a video in the teacher's Media, of twelve minutes. */
export const VIDEO: MediaAsset = {
  id: "018f0000-0000-7000-8000-0000000005a1",
  kind: "video",
  url: "https://files.test/first.mp4",
  mimeType: "video/mp4",
  bytes: 1_200_000,
  durationMs: 12 * 60_000,
  originalFilename: "skim.mp4",
  createdAt: "2026-12-17T03:00:00Z",
};

type Refusal = Readonly<{ status: number; body: ReturnType<typeof refused> }>;

/** What the server holds and what it was asked. */
export const school = {
  courses: [] as CourseSummary[],
  course: course(),
  classes: [] as ClassProgress[],
  classesStatus: 200,
  students: [] as CourseStudent[],
  studentsAsked: [] as string[],
  progress: courseProgress(),
  progressStatus: 200,
  lessons: {} as Record<string, Partial<CourseLesson>>,
  lessonReads: 0,
  lessonStatus: 200,
  lessonRefusal: null as Refusal | null,
  wordLists: [] as WordListSummary[],
  tests: [] as Test[],
  picked: [] as string[],
  listStatus: 200,
  courseStatus: 200,
  outlineRefusal: null as Refusal | null,
  publishRefusal: null as Refusal | null,
  deleteRefusal: null as Refusal | null,
  asked: [] as string[],
  sent: [] as { path: string; body: unknown }[],
  deleted: [] as string[],
  copied: 0,
};

const FRESH = { ...school };

function answer(path: string, method: string, refusal: Refusal) {
  return contractJson(
    path as "/teacher/courses",
    method as "get",
    refusal.status as 200,
    refusal.body as never,
  );
}

function fullLesson(row: LessonRow, inUnit: CourseUnit): CourseLesson {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    status: row.status,
    minutes: row.minutes,
    estimatedMinutes: null,
    body: null,
    media: null,
    wordList: null,
    test: null,
    missing: row.missing,
    course: { id: school.course.id, name: school.course.title },
    unit: { id: inUnit.id, name: inUnit.title },
    access: school.course.access,
    updatedAt: "2026-12-17T03:00:00Z",
  };
}

function saved(
  had: Partial<CourseLesson>,
  { body, minutes, mediaAssetId, wordListId, testId }: LessonUpdate,
): Partial<CourseLesson> {
  const list = school.wordLists.find((one) => one.id === wordListId);
  const test = school.tests.find((one) => one.id === testId);
  return {
    ...had,
    ...(body === undefined ? {} : { body }),
    ...(minutes === undefined ? {} : { minutes }),
    ...(mediaAssetId === undefined
      ? {}
      : { media: mediaAssetId === null ? null : VIDEO }),
    ...(list && {
      wordList: { id: list.id, name: list.name, wordCount: list.wordCount },
    }),
    ...(test && {
      test: { id: test.id, title: test.title, questionCount: test.questionCount },
    }),
  };
}

async function sent<T>(request: Request): Promise<T> {
  const body = (await request.json()) as T;
  school.sent.push({ path: new URL(request.url).pathname, body });
  return body;
}

/** serveCourses answers the course operations from `school`, reset to one published course of three units that no class has. */
export function serveCourses() {
  Object.assign(school, FRESH, {
    courses: [courseSummary()],
    course: course(),
    classes: [],
    students: [],
    studentsAsked: [],
    lessons: {},
    wordLists: [],
    tests: [],
    picked: [],
    asked: [],
    sent: [],
    deleted: [],
  });
  const change = (units: CourseUnit[]) => {
    school.course = { ...school.course, units };
  };
  server.use(
    http.get(`${BASE}/public/status`, () =>
      contractJson("/public/status", "get", 200, { maintenance: null, ai: false }),
    ),
    http.get(`${BASE}/teacher/courses`, ({ request }) => {
      const url = new URL(request.url);
      school.asked.push(url.search);
      if (school.listStatus !== 200) return new HttpResponse(null, { status: 500 });
      const q = url.searchParams.get("q") ?? "";
      const status = url.searchParams.get("status");
      const found = school.courses.filter((one) => one.title.includes(q));
      const items = found.filter((one) => status === null || one.status === status);
      const count = (of: string) => found.filter((one) => one.status === of).length;
      return contractJson("/teacher/courses", "get", 200, {
        items,
        counts: {
          all: found.length,
          published: count("published"),
          draft: count("draft"),
        },
        page: 1,
        pageSize: Number(url.searchParams.get("limit") ?? 24),
        total: items.length,
      });
    }),
    http.post(`${BASE}/teacher/courses`, async ({ request }) => {
      const body = await sent<{ title: string }>(request);
      school.course = course({
        id: NEW_COURSE_ID,
        ...body,
        status: "draft",
        units: [],
      });
      return contractJson("/teacher/courses", "post", 201, school.course);
    }),
    http.get(`${BASE}/teacher/courses/:id`, () => {
      if (school.courseStatus === 404)
        return answer("/teacher/courses/{id}", "get", {
          status: 404,
          body: refused("NOT_FOUND"),
        });
      if (school.courseStatus !== 200) return new HttpResponse(null, { status: 500 });
      return contractJson("/teacher/courses/{id}", "get", 200, school.course);
    }),
    http.patch(`${BASE}/teacher/courses/:id`, async ({ request }) => {
      school.course = { ...school.course, ...(await sent<Partial<Course>>(request)) };
      return contractJson("/teacher/courses/{id}", "patch", 200, school.course);
    }),
    http.delete(`${BASE}/teacher/courses/:id`, ({ params }) => {
      if (school.deleteRefusal !== null)
        return answer("/teacher/courses/{id}", "delete", school.deleteRefusal);
      school.deleted.push(String(params["id"]));
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${BASE}/teacher/courses/:id/copy`, () => {
      school.copied += 1;
      return contractJson(
        "/teacher/courses/{id}/copy",
        "post",
        201,
        course({ id: NEW_COURSE_ID }),
      );
    }),
    http.post(`${BASE}/teacher/courses/:id/publish`, async ({ request }) => {
      const body = await sent<{ withFinishedDrafts: boolean }>(request);
      if (school.publishRefusal !== null)
        return answer("/teacher/courses/{id}/publish", "post", school.publishRefusal);
      school.course = {
        ...school.course,
        status: "published",
        units: school.course.units.map((one) => ({
          ...one,
          lessons: one.lessons.map((row) =>
            body.withFinishedDrafts && row.missing === null
              ? { ...row, status: "published" as const }
              : row,
          ),
        })),
      };
      return contractJson("/teacher/courses/{id}/publish", "post", 200, school.course);
    }),
    http.put(`${BASE}/teacher/courses/:id/outline`, async ({ request }) => {
      const body = await sent<{ units: { id: string; lessonIds: string[] }[] }>(
        request,
      );
      if (school.outlineRefusal !== null)
        return answer("/teacher/courses/{id}/outline", "put", school.outlineRefusal);
      const rows = school.course.units.flatMap((one) => one.lessons);
      const rowOf = (id: string) => rows.find((row) => row.id === id)!;
      change(
        body.units.map((one) => ({
          ...school.course.units.find((had) => had.id === one.id)!,
          lessons: one.lessonIds.map(rowOf),
        })),
      );
      return contractJson("/teacher/courses/{id}/outline", "put", 200, school.course);
    }),
    http.post(`${BASE}/teacher/courses/:id/units`, async ({ request }) => {
      const body = await sent<Partial<CourseUnit>>(request);
      const added = unit(9, body.title ?? "", [], {
        releaseRule: body.releaseRule ?? "open",
        releaseOn: body.releaseOn ?? null,
      });
      change([...school.course.units, added]);
      return contractJson("/teacher/courses/{id}/units", "post", 201, added);
    }),
    http.patch(`${BASE}/teacher/units/:id`, async ({ params, request }) => {
      const body = await sent<Partial<CourseUnit>>(request);
      change(
        school.course.units.map((one) =>
          one.id === params["id"] ? { ...one, releaseOn: null, ...body } : one,
        ),
      );
      return contractJson(
        "/teacher/units/{id}",
        "patch",
        200,
        school.course.units.find((one) => one.id === params["id"])!,
      );
    }),
    http.delete(`${BASE}/teacher/units/:id`, ({ params }) => {
      school.deleted.push(String(params["id"]));
      change(school.course.units.filter((one) => one.id !== params["id"]));
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(`${BASE}/teacher/units/:id/lessons`, async ({ params, request }) => {
      const body = await sent<{ kind: LessonRow["kind"]; title: string }>(request);
      const row = lesson(9, body.title, {
        kind: body.kind,
        status: "draft",
        minutes: null,
        missing: "body",
      });
      const inUnit = school.course.units.find((one) => one.id === params["id"])!;
      change(
        school.course.units.map((one) =>
          one === inUnit ? { ...one, lessons: [...one.lessons, row] } : one,
        ),
      );
      return contractJson(
        "/teacher/units/{id}/lessons",
        "post",
        201,
        fullLesson(row, inUnit),
      );
    }),
    http.patch(`${BASE}/teacher/lessons/:id`, async ({ params, request }) => {
      const { unitId: to, ...body } = await sent<LessonUpdate>(request);
      if (school.lessonRefusal !== null)
        return answer("/teacher/lessons/{id}", "patch", school.lessonRefusal);
      const at = school.course.units.find((one) =>
        one.lessons.some((row) => row.id === params["id"]),
      )!;
      const row = {
        ...at.lessons.find((one) => one.id === params["id"])!,
        ...(body.title === undefined ? {} : { title: body.title }),
        ...(body.status === undefined ? {} : { status: body.status }),
      };
      school.lessons[row.id] = saved(school.lessons[row.id] ?? {}, body);
      const goes = to ?? at.id;
      change(
        school.course.units.map((one) => {
          const rest = one.lessons.filter((had) => had.id !== row.id);
          if (one.id !== goes) return { ...one, lessons: rest };
          const lessons =
            to === undefined
              ? one.lessons.map((had) => (had.id === row.id ? row : had))
              : [...rest, row];
          return { ...one, lessons };
        }),
      );
      return contractJson("/teacher/lessons/{id}", "patch", 200, {
        ...fullLesson(row, at),
        ...school.lessons[row.id],
      });
    }),
    http.delete(`${BASE}/teacher/lessons/:id`, ({ params }) => {
      school.deleted.push(String(params["id"]));
      change(
        school.course.units.map((one) => ({
          ...one,
          lessons: one.lessons.filter((row) => row.id !== params["id"]),
        })),
      );
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${BASE}/teacher/courses/:id/classes`, () =>
      school.classesStatus === 200
        ? contractJson("/teacher/courses/{id}/classes", "get", 200, {
            items: school.classes,
          })
        : new HttpResponse(null, { status: 500 }),
    ),
    http.post(`${BASE}/teacher/courses/:id/classes`, async ({ request }) => {
      const body = await sent<{
        classIds: string[];
        startsOn: string;
        pace: ClassProgress["pace"];
      }>(request);
      const added = body.classIds.map((id) => ({
        class: { id, name: "TOEIC 600" },
        startsOn: body.startsOn,
        pace: body.pace,
      }));
      school.classes = [
        ...school.classes,
        ...added.map((one) => ({
          ...one,
          archived: false,
          students: 18,
          averageCompletion: 0,
          needAttention: 0,
        })),
      ];
      return contractJson("/teacher/courses/{id}/classes", "post", 200, {
        items: added,
      });
    }),
    http.patch(
      `${BASE}/teacher/courses/:id/classes/:classId`,
      async ({ params, request }) => {
        const body = await sent<Pick<ClassProgress, "startsOn" | "pace">>(request);
        const one = school.classes.find((had) => had.class.id === params["classId"])!;
        Object.assign(one, body);
        return contractJson("/teacher/courses/{id}/classes/{classId}", "patch", 200, {
          class: one.class,
          ...body,
        });
      },
    ),
    http.delete(`${BASE}/teacher/courses/:id/classes/:classId`, ({ params }) => {
      school.deleted.push(String(params["classId"]));
      school.classes = school.classes.filter(
        (one) => one.class.id !== params["classId"],
      );
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${BASE}/teacher/courses/:id/classes/:classId/students`, ({ request }) => {
      const url = new URL(request.url);
      school.studentsAsked.push(url.search);
      const q = url.searchParams.get("q") ?? "";
      const items = school.students.filter(
        (row) =>
          row.student.name.includes(q) &&
          (url.searchParams.get("attention") !== "true" || row.reason !== null),
      );
      return contractJson(
        "/teacher/courses/{id}/classes/{classId}/students",
        "get",
        200,
        { items, page: 1, pageSize: 10, total: items.length },
      );
    }),
    http.get(`${BASE}/teacher/courses/:id/progress`, () =>
      school.progressStatus === 200
        ? contractJson("/teacher/courses/{id}/progress", "get", 200, school.progress)
        : new HttpResponse(null, { status: 500 }),
    ),
    http.get(`${BASE}/teacher/courses/:id/preview`, () => {
      const units = school.course.units
        .map((one) => ({
          id: one.id,
          title: one.title,
          lessons: one.lessons
            .filter((row) => row.status === "published")
            .map((row) => ({
              id: row.id,
              kind: row.kind,
              title: row.title,
              minutes: row.minutes,
              words: row.wordCount,
              questions: row.questionCount,
              test: row.kind === "test" ? { id: TEST_ID, version: 2 } : null,
            })),
        }))
        .filter((one) => one.lessons.length > 0)
        .map((one, at) => ({ no: at + 1, ...one }));
      return contractJson("/teacher/courses/{id}/preview", "get", 200, {
        id: school.course.id,
        title: school.course.title,
        level: school.course.level,
        total: units.flatMap((one) => one.lessons).length,
        units,
      });
    }),
    http.get(`${BASE}/teacher/lessons/:id`, ({ params }) => {
      school.lessonReads += 1;
      if (school.lessonStatus === 404)
        return answer("/teacher/lessons/{id}", "get", {
          status: 404,
          body: refused("NOT_FOUND"),
        });
      if (school.lessonStatus !== 200) return new HttpResponse(null, { status: 500 });
      const at = school.course.units.find((one) =>
        one.lessons.some((row) => row.id === params["id"]),
      )!;
      const row = at.lessons.find((one) => one.id === params["id"])!;
      return contractJson("/teacher/lessons/{id}", "get", 200, {
        ...fullLesson(row, at),
        ...school.lessons[row.id],
      });
    }),
    http.get(`${BASE}/teacher/word-lists`, ({ request }) => {
      const url = new URL(request.url);
      school.picked.push(url.search);
      const q = url.searchParams.get("q") ?? "";
      const items = school.wordLists.filter((one) => one.name.includes(q));
      return contractJson("/teacher/word-lists", "get", 200, {
        items,
        page: 1,
        pageSize: 20,
        total: items.length,
      });
    }),
    http.get(`${BASE}/teacher/tests`, ({ request }) => {
      const url = new URL(request.url);
      school.picked.push(url.search);
      const items = school.tests;
      return contractJson("/teacher/tests", "get", 200, {
        items,
        page: 1,
        pageSize: 20,
        total: items.length,
        facets: { all: items.length, draft: 0, published: items.length, archived: 0 },
        tags: [],
      });
    }),
    http.get(`${BASE}/teacher/classes`, () =>
      contractJson("/teacher/classes", "get", 200, {
        items: [classItem(1, "TOEIC 600"), classItem(2, "IELTS 6.5 Evening", 24)],
        page: 1,
        pageSize: 100,
        total: 2,
        facets: { all: 2, joinable: 0, archived: 0, students: 42 },
      }),
    ),
  );
}

/** schoolList and schoolTest are what the caller may point a lesson at. */
export const schoolList = listSummary;
export const schoolTest = testFixture;

/** openCourses renders Courses and the course page at `path`, in a content area of `width` pixels. */
export function openCourses(path: string, width = 1100) {
  contentWidth(width);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: "/teacher/courses", element: <CoursesPage /> },
      { path: "/teacher/courses/:id", element: <CourseDetailPage /> },
      {
        path: "/teacher/courses/:id/lessons/:lessonId",
        element: <LessonEditorPage />,
      },
      { path: "*", element: null },
    ],
    { initialEntries: [path] },
  );
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toaster />
    </QueryClientProvider>,
  );
  return { router, user, client };
}

/** signIn signs the fixture teacher in, without the permissions in `less`. */
export function signIn({ less = [] }: Readonly<{ less?: readonly string[] }> = {}) {
  useAuthStore.setState({
    user: {
      ...teacherUser,
      permissions: teacherUser.permissions.filter((one) => !less.includes(one)),
    },
    accessToken: "token",
  });
}
