import { http } from "msw";
import { contractJson } from "./contractResponse";
import {
  adminUser,
  myClass,
  notificationDefaults,
  sampleClass,
  sampleTerms,
  studentUser,
} from "./fixtures";

const BASE = "http://localhost:8080";

/**
 * Default handlers: the happy path, enough for a component to mount. Tests
 * override per-case with `server.use(...)`.
 */
export const handlers = [
  // F2: the colleague threads Messages merges into All; none by default.
  http.get(`${BASE}/teacher/messages/colleagues`, () =>
    contractJson("/teacher/messages/colleagues", "get", 200, { threads: [] }),
  ),
  // T-R11.21: the sidebar counts the sessions with no register; none by default.
  http.get(`${BASE}/teacher/attendance/sessions`, () =>
    contractJson("/teacher/attendance/sessions", "get", 200, {
      items: [],
      nextBefore: null,
      notMarked: 0,
    }),
  ),
  // T-R11.22: a class's next session; nothing scheduled by default.
  http.get(`${BASE}/teacher/calendar`, () =>
    contractJson("/teacher/calendar", "get", 200, {
      sessions: [],
      assignmentEvents: [],
      terms: [],
    }),
  ),
  http.get(`${BASE}/teacher/questions`, () =>
    contractJson("/teacher/questions", "get", 200, {
      items: [],
      tags: [],
      bankTotal: 0,
      page: 1,
      pageSize: 20,
      total: 0,
      facets: {
        levels: {
          pre_a1: 0,
          a1: 0,
          a2: 0,
          b1: 0,
          b2: 0,
          c1: 0,
          c2: 0,
        },
        skills: {
          grammar: 0,
          vocabulary: 0,
          reading: 0,
          listening: 0,
          writing: 0,
          speaking: 0,
        },
        all: 0,
        single_choice: 0,
        multiple_choice: 0,
        true_false: 0,
        fill_blank: 0,
        short_answer: 0,
        tfng: 0,
        matching: 0,
        essay: 0,
      },
    }),
  ),
  http.get(`${BASE}/auth/me`, () => contractJson("/auth/me", "get", 200, studentUser)),
  http.get(`${BASE}/me/notification-preferences`, () =>
    contractJson("/me/notification-preferences", "get", 200, notificationDefaults),
  ),
  http.get(`${BASE}/me/summary`, () =>
    contractJson("/me/summary", "get", 200, {
      unreadNotifications: 0,
      unreadMessages: 0,
    }),
  ),
  http.get(`${BASE}/me/notifications`, () =>
    contractJson("/me/notifications", "get", 200, { items: [], nextBefore: null }),
  ),
  http.get(`${BASE}/public/status`, () =>
    contractJson("/public/status", "get", 200, { maintenance: null, ai: false }),
  ),
  http.get(`${BASE}/public/organization`, () =>
    contractJson("/public/organization", "get", 200, {
      name: "Quizzivy",
      shortName: null,
      website: null,
      contactEmail: null,
      frontDeskPhone: null,
      frontDeskHours: null,
      address: null,
      logo: { lightUrl: null, darkUrl: null },
      signIn: { google: true, password: true },
      joinCodes: true,
    }),
  ),
  http.get(`${BASE}/teacher/imports/capabilities`, () =>
    contractJson("/teacher/imports/capabilities", "get", 200, {
      intakeEnabled: true,
      processingEnabled: true,
      retention: { afterCommitDays: 30, afterCancelDays: 7, idleDays: 60 },
    }),
  ),

  http.post(`${BASE}/auth/login`, () =>
    contractJson("/auth/login", "post", 200, {
      accessToken: "test-access-token",
      expiresIn: 900,
      user: adminUser,
    }),
  ),

  http.post(`${BASE}/auth/refresh`, () =>
    contractJson("/auth/refresh", "post", 200, {
      accessToken: "test-refreshed-token",
      expiresIn: 900,
    }),
  ),

  http.post(`${BASE}/join/preview`, () =>
    contractJson("/join/preview", "post", 200, {
      classId: sampleClass.id,
      className: sampleClass.name,
      teacherName: "Thuong",
      schedule: null,
      room: null,
    }),
  ),

  http.get(`${BASE}/admin/settings/terms`, () =>
    contractJson("/admin/settings/terms", "get", 200, { items: sampleTerms }),
  ),

  // A class's Attendance tab reads its latest session for the badge; no
  // session has started unless a test says so.
  http.get(`${BASE}/teacher/attendance/sessions`, () =>
    contractJson("/teacher/attendance/sessions", "get", 200, {
      items: [],
      nextBefore: null,
      notMarked: 0,
    }),
  ),

  http.get(`${BASE}/app/classes`, () =>
    contractJson("/app/classes", "get", 200, { items: [myClass] }),
  ),

  http.get(`${BASE}/app/assignments`, () =>
    contractJson("/app/assignments", "get", 200, {
      dueNow: [],
      upcoming: [],
      completed: [],
    }),
  ),
];
