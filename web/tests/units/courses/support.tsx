import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { http, HttpResponse } from "msw";
import { Toaster } from "@/components/ui/sonner";
import CourseDetailPage from "@/features/courses/pages/teacher/CourseDetailPage";
import CoursesPage from "@/features/courses/pages/teacher/CoursesPage";
import type { components } from "@/lib/api/schema";
import { useAuthStore } from "@/stores/auth";
import { contentWidth } from "@tests/support/contentWidth";
import { contractJson } from "@tests/support/contractResponse";
import { teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import { refused } from "../vocabulary/support";
import "@/lib/i18n";

type Schemas = components["schemas"];
type Course = Schemas["Course"];
type CourseUnit = Schemas["CourseUnit"];
type CourseSummary = Schemas["CourseSummary"];
type CourseLesson = Schemas["CourseLesson"];
type LessonRow = Schemas["CourseLessonRow"];
type ClassProgress = Schemas["CourseClassProgress"];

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

/** courseClass is a class of the caller's that has the course. */
export function courseClass(
  n: number,
  name: string,
  overrides: Partial<ClassProgress> = {},
): ClassProgress {
  return {
    class: { id: `018f0000-0000-7000-8000-0000000000c${n}`, name },
    archived: false,
    startsOn: "2026-09-21",
    pace: "self_paced",
    students: 24,
    averageCompletion: 21,
    needAttention: 5,
    ...overrides,
  };
}

type Refusal = Readonly<{ status: number; body: ReturnType<typeof refused> }>;

/** What the server holds and what it was asked. */
export const school = {
  courses: [] as CourseSummary[],
  course: course(),
  classes: [] as ClassProgress[],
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
      const { unitId: to, ...body } = await sent<{ unitId?: string }>(request);
      const at = school.course.units.find((one) =>
        one.lessons.some((row) => row.id === params["id"]),
      )!;
      const row = {
        ...at.lessons.find((one) => one.id === params["id"])!,
        ...body,
      };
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
      return contractJson("/teacher/lessons/{id}", "patch", 200, fullLesson(row, at));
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
      contractJson("/teacher/courses/{id}/classes", "get", 200, {
        items: school.classes,
      }),
    ),
  );
}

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

/** signIn signs the fixture teacher in. */
export function signIn() {
  useAuthStore.setState({ user: teacherUser, accessToken: "token" });
}
