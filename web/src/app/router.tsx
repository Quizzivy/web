import { createBrowserRouter, redirect, type RouteObject } from "react-router";
import { ADMIN_PATHS } from "@/app/adminPaths";
import { modules } from "@/app/modules";
import { hostKind, type HostKind } from "@/app/host";
import { ErrorBoundary } from "@/app/ErrorBoundary";
import { PageBoundary } from "@/app/PageBoundary";
import { lazyPage, lazyScreen } from "@/app/lazyPage";
import NotFoundPage from "@/app/pages/NotFoundPage";
import ForbiddenPage from "@/app/pages/ForbiddenPage";
import { RequireSession } from "@/app/guards/RequireSession";
import { RequirePermission } from "@/app/guards/RequirePermission";
import {
  AdminWorkspace,
  StudentArea,
  TeacherWorkspace,
} from "@/app/guards/RequireWorkspace";
import { HomeRedirect } from "@/app/guards/HomeRedirect";
import {
  AssignmentPapersRedirect,
  LegacyTeacherRedirect,
} from "@/app/LegacyTeacherRedirect";

/**
 * §3's four route trees: public, /teacher for the teacher, /admin for the
 * Admin console and the student's at the root. Which of them a host serves is
 * `routesFor`'s to say (§5.8).
 *
 * Guards are pathless routes so the tree structure states who may see what,
 * rather than each page re-checking.
 */

/**
 * A console's pages, under a boundary of their own: a page that fails to open,
 * or whose subject is gone, says so inside the console, whose bar and
 * destinations stay (T-R11.16, T-R11.18).
 */
const inConsole = (children: RouteObject[]): RouteObject[] => [
  { ErrorBoundary: PageBoundary, children },
];

/**
 * The signed-out screens every host has. Each owns the whole viewport and
 * draws its own brand frame, so there is no shared layout route above them.
 */
const authRoutes: RouteObject[] = [
  {
    path: "login",
    lazy: lazyScreen(() => import("@/features/auth/pages/LoginPage"), "auth"),
  },
  {
    path: "forgot-password",
    lazy: lazyScreen(() => import("@/features/auth/pages/ForgotPasswordPage"), "auth"),
  },
  {
    path: "set-password",
    lazy: lazyScreen(() => import("@/features/auth/pages/SetPasswordPage"), "auth"),
  },
  {
    path: "auth/google/callback",
    lazy: lazyScreen(() => import("@/features/auth/pages/GoogleCallbackPage"), "auth"),
  },
];

/** Joining a class makes a student, so these are the student host's. */
const joinRoutes: RouteObject[] = [
  {
    path: "join",
    lazy: lazyScreen(() => import("@/features/join/pages/JoinPage"), "student"),
  },
  {
    path: "join/:code",
    lazy: lazyScreen(() => import("@/features/join/pages/JoinPage"), "student"),
  },
  {
    path: "join/:code/confirm",
    loader: ({ params }) =>
      redirect(`/join/${encodeURIComponent(params["code"] ?? "")}`),
  },
];

const teacherTree: RouteObject = {
  path: "teacher",
  element: <TeacherWorkspace />,
  children: [
    {
      lazy: lazyScreen(() => import("@/layouts/TeacherLayout"), "teacher"),
      children: inConsole([
        {
          index: true,
          handle: { crumb: [{ key: "teacherShell.nav.dashboard" }] },
          lazy: lazyPage(
            () => import("@/features/dashboard/pages/teacher/TeacherDashboardPage"),
          ),
        },
        {
          path: "tests",
          handle: { crumb: [{ key: "teacherShell.nav.tests" }] },
          lazy: lazyPage(() => import("@/features/tests/pages/teacher/TestsListPage")),
        },
        {
          path: "tests/:id",
          handle: {
            crumb: [
              { key: "teacherShell.nav.tests", to: "/teacher/tests" },
              { key: "tests.detail.crumb" },
            ],
          },
          lazy: lazyPage(() => import("@/features/tests/pages/teacher/TestDetailPage")),
        },

        {
          path: "tests/:id/edit",
          handle: {
            crumb: [
              { key: "teacherShell.nav.tests", to: "/teacher/tests" },
              { key: "builder.titleLabel" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/tests/pages/teacher/TestBuilderPage"),
          ),
        },
        {
          path: "calendar",
          handle: { crumb: [{ key: "teacherShell.nav.calendar" }] },
          lazy: lazyPage(
            () => import("@/features/calendar/pages/teacher/CalendarPage"),
          ),
        },
        {
          path: "messages",
          handle: { crumb: [{ key: "messages.title" }] },
          lazy: lazyPage(
            () => import("@/features/messages/pages/teacher/TeacherMessagesPage"),
          ),
        },
        {
          path: "messages/class/:classId",
          handle: { crumb: [{ key: "messages.title" }] },
          lazy: lazyPage(
            () => import("@/features/messages/pages/teacher/TeacherMessagesPage"),
          ),
        },
        {
          path: "messages/student/:studentId",
          handle: { crumb: [{ key: "messages.title" }] },
          lazy: lazyPage(
            () => import("@/features/messages/pages/teacher/TeacherMessagesPage"),
          ),
        },
        {
          path: "messages/colleagues/:colleagueId",
          handle: { crumb: [{ key: "messages.title" }] },
          lazy: lazyPage(
            () => import("@/features/messages/pages/teacher/TeacherMessagesPage"),
          ),
        },
        {
          path: "shared-with-me",
          handle: { crumb: [{ key: "teacherShell.nav.sharedWithMe" }] },
          lazy: lazyPage(
            () => import("@/features/sharing/pages/teacher/SharedWithMePage"),
          ),
        },
        {
          path: "imports",
          lazy: lazyPage(() => import("@/features/imports/pages/teacher/ImportsGate")),
          children: [
            {
              index: true,
              handle: {
                crumb: [
                  { key: "teacherShell.nav.tests", to: "/teacher/tests" },
                  { key: "imports.historyTitle" },
                ],
              },
              lazy: lazyPage(
                () => import("@/features/imports/pages/teacher/ImportsListPage"),
              ),
            },
            {
              path: "new",
              handle: {
                crumb: [
                  { key: "teacherShell.nav.tests", to: "/teacher/tests" },
                  { key: "imports.historyTitle", to: "/teacher/imports" },
                  { key: "imports.newCrumb" },
                ],
              },
              lazy: lazyPage(
                () => import("@/features/imports/pages/teacher/ImportWorkspacePage"),
              ),
            },
            {
              path: ":id",
              handle: {
                crumb: [
                  { key: "teacherShell.nav.tests", to: "/teacher/tests" },
                  { key: "imports.historyTitle", to: "/teacher/imports" },
                  { key: "imports.detail.pageTitle" },
                ],
              },
              lazy: lazyPage(
                () => import("@/features/imports/pages/teacher/ImportWorkspacePage"),
              ),
            },
            {
              path: ":id/review",
              handle: {
                crumb: [
                  { key: "teacherShell.nav.tests", to: "/teacher/tests" },
                  { key: "imports.historyTitle", to: "/teacher/imports" },
                  { key: "imports.review.crumb" },
                ],
                width: "full",
                sidebar: "collapsed",
              },
              lazy: lazyPage(
                () => import("@/features/imports/pages/teacher/ImportReviewPage"),
              ),
            },
            {
              path: ":id/confirm",
              handle: {
                crumb: [
                  { key: "teacherShell.nav.tests", to: "/teacher/tests" },
                  { key: "imports.historyTitle", to: "/teacher/imports" },
                  { key: "imports.confirm.crumb" },
                ],
              },
              lazy: lazyPage(
                () => import("@/features/imports/pages/teacher/ImportConfirmPage"),
              ),
            },
          ],
        },
        {
          path: "question-bank",
          handle: { crumb: [{ key: "teacherShell.nav.questionBank" }] },
          lazy: lazyPage(
            () => import("@/features/question-bank/pages/teacher/QuestionBankPage"),
          ),
        },
        {
          path: "question-bank/groups",
          handle: {
            crumb: [
              { key: "teacherShell.nav.questionBank", to: "/teacher/question-bank" },
              { key: "groups.bankTitle" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/question-groups/pages/teacher/GroupsListPage"),
          ),
        },
        {
          path: "question-bank/groups/:id",
          handle: {
            crumb: [
              { key: "teacherShell.nav.questionBank", to: "/teacher/question-bank" },
              { key: "groups.bankTitle", to: "/teacher/question-bank/groups" },
              { key: "groups.one" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/question-groups/pages/teacher/GroupEditorPage"),
          ),
        },
        {
          path: "question-bank/sets/:id",
          handle: {
            crumb: [
              { key: "teacherShell.nav.questionBank", to: "/teacher/question-bank" },
              { key: "bank.sets.title" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/question-bank/pages/teacher/QuestionSetPage"),
          ),
        },
        {
          path: "question-bank/new",
          handle: {
            crumb: [
              { key: "teacherShell.nav.questionBank", to: "/teacher/question-bank" },
              { key: "questionEditor.newTitle" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/question-bank/pages/teacher/QuestionEditorPage"),
          ),
        },
        {
          path: "question-bank/:id",
          handle: {
            crumb: [
              { key: "teacherShell.nav.questionBank", to: "/teacher/question-bank" },
              { key: "questionEditor.editTitle" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/question-bank/pages/teacher/QuestionEditorPage"),
          ),
        },
        {
          path: "media",
          handle: { crumb: [{ key: "media.title" }] },
          lazy: lazyPage(() => import("@/features/media/pages/teacher/MediaPage")),
        },
        {
          path: "courses",
          handle: { crumb: [{ key: "teacherShell.nav.courses" }] },
          lazy: lazyPage(() => import("@/features/courses/pages/teacher/CoursesPage")),
        },
        {
          path: "courses/:id",
          handle: {
            crumb: [
              { key: "teacherShell.nav.courses", to: "/teacher/courses" },
              { key: "courses.course.crumb" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/courses/pages/teacher/CourseDetailPage"),
          ),
        },
        {
          path: "courses/:id/lessons/:lessonId",
          handle: {
            crumb: [
              { key: "teacherShell.nav.courses", to: "/teacher/courses" },
              { key: "courses.course.crumb" },
              { key: "courses.editor.crumb" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/courses/pages/teacher/LessonEditorPage"),
          ),
        },
        {
          path: "vocabulary",
          handle: { crumb: [{ key: "teacherShell.nav.vocabulary" }] },
          lazy: lazyPage(
            () => import("@/features/vocabulary/pages/teacher/VocabularyPage"),
          ),
        },
        {
          path: "vocabulary/:id",
          handle: {
            crumb: [
              { key: "teacherShell.nav.vocabulary", to: "/teacher/vocabulary" },
              { key: "vocabulary.list.crumb" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/vocabulary/pages/teacher/WordListPage"),
          ),
        },
        {
          path: "assignments",
          handle: { crumb: [{ key: "teacherShell.nav.assignments" }] },
          lazy: lazyPage(
            () => import("@/features/assignments/pages/teacher/AssignmentsListPage"),
          ),
        },
        {
          path: "assignments/new",
          handle: {
            crumb: [
              { key: "teacherShell.nav.assignments", to: "/teacher/assignments" },
              { key: "assignments.new" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/assignments/pages/teacher/AssignmentWizardPage"),
          ),
        },
        {
          path: "assignments/:id",
          handle: {
            crumb: [
              { key: "teacherShell.nav.assignments", to: "/teacher/assignments" },
              { key: "assignmentDetail.title" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/assignments/pages/teacher/AssignmentDetailPage"),
          ),
        },
        {
          path: "assignments/:id/edit",
          handle: {
            crumb: [
              { key: "teacherShell.nav.assignments", to: "/teacher/assignments" },
              { key: "assignments.edit" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/assignments/pages/teacher/AssignmentWizardPage"),
          ),
        },
        {
          path: "assignments/:id/attempts",
          element: <AssignmentPapersRedirect />,
        },
        {
          path: "attempts/:id",
          handle: {
            crumb: [
              { key: "teacherShell.nav.assignments", to: "/teacher/assignments" },
              { key: "assignmentDetail.title" },
              { key: "review.title" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/attempts/pages/teacher/AttemptReviewPage"),
          ),
        },
        {
          path: "grading",
          handle: { crumb: [{ key: "teacherShell.nav.grading" }] },
          lazy: lazyPage(() => import("@/features/attempts/pages/teacher/GradingPage")),
        },
        {
          path: "students",
          handle: { crumb: [{ key: "teacherShell.nav.students" }] },
          lazy: lazyPage(
            () => import("@/features/students/pages/teacher/StudentsPage"),
          ),
        },
        {
          path: "attendance",
          handle: { crumb: [{ key: "teacherShell.nav.attendance" }] },
          lazy: lazyPage(
            () => import("@/features/attendance/pages/teacher/AttendancePage"),
          ),
        },
        {
          path: "gradebook",
          handle: { crumb: [{ key: "teacherShell.nav.gradebook" }] },
          lazy: lazyPage(
            () => import("@/features/gradebook/pages/teacher/GradebookPage"),
          ),
        },
        {
          path: "reports",
          handle: { crumb: [{ key: "teacherShell.nav.reports" }] },
          lazy: lazyPage(() => import("@/features/reports/pages/teacher/ReportsPage")),
        },
        {
          path: "classes",
          handle: { crumb: [{ key: "teacherShell.nav.classes" }] },
          lazy: lazyPage(() => import("@/features/classes/pages/teacher/ClassesPage")),
        },
        {
          path: "classes/:id",
          handle: {
            crumb: [
              { key: "teacherShell.nav.classes", to: "/teacher/classes" },
              { key: "classDetail.crumb" },
            ],
          },
          lazy: lazyPage(
            () => import("@/features/classes/pages/teacher/ClassDetailPage"),
          ),
        },
        {
          path: "settings/:section?",
          handle: { crumb: [{ key: "nav.settings" }] },
          lazy: lazyPage(
            () => import("@/features/settings/pages/teacher/TeacherSettingsPage"),
          ),
        },
      ]),
    },
  ],
};

const ADMIN_CRUMB = { key: "adminShell.crumb" } as const;

/**
 * The Admin console (T-R5.20): behind the admin workspace, then the
 * permission each route's handle names, in `AdminLayout`. Every route
 * declares `crumb` and `permission`, the `x-permission` of the operation its
 * page opens with, and never a width, so it renders in the teacher's page frame
 * (DG-205).
 */
const adminTree: RouteObject = {
  path: "admin",
  element: <AdminWorkspace />,
  children: [
    {
      element: <RequirePermission />,
      children: [
        {
          lazy: lazyScreen(() => import("@/layouts/AdminLayout"), "teacher", "admin"),
          children: inConsole([
            {
              index: true,
              handle: {
                crumb: [ADMIN_CRUMB, { key: "adminShell.nav.overview" }],
                permission: "workspace.admin",
              },
              lazy: lazyPage(
                () => import("@/features/admin-overview/pages/admin/OverviewPage"),
              ),
            },
            {
              path: "users",
              handle: {
                crumb: [ADMIN_CRUMB, { key: "adminShell.nav.users" }],
                permission: "people.users.manage",
              },
              lazy: lazyPage(() => import("@/features/users/pages/admin/UsersPage")),
            },
            {
              path: "roles",
              handle: {
                crumb: [ADMIN_CRUMB, { key: "adminShell.nav.roles" }],
                permission: "people.roles.manage",
              },
              lazy: lazyPage(() => import("@/features/roles/pages/admin/RolesPage")),
            },
            {
              path: "leads/:id?",
              handle: {
                crumb: [ADMIN_CRUMB, { key: "adminShell.nav.leads" }],
                permission: "system.leads",
              },
              lazy: lazyPage(() => import("@/features/leads/pages/admin/LeadsPage")),
            },
            {
              path: "classes",
              handle: {
                crumb: [ADMIN_CRUMB, { key: "adminShell.nav.classes" }],
                permission: "scope.all",
              },
              lazy: lazyPage(
                () => import("@/features/classes/pages/admin/AdminClassesPage"),
              ),
            },
            {
              path: "ai",
              handle: {
                crumb: [ADMIN_CRUMB, { key: "adminShell.nav.ai" }],
                permission: "ai.credits.manage",
              },
              lazy: lazyPage(
                () => import("@/features/ai-credits/pages/admin/AiCreditsPage"),
              ),
            },
            {
              path: "audit",
              handle: {
                crumb: [ADMIN_CRUMB, { key: "adminShell.nav.audit" }],
                permission: "system.audit.read",
              },
              lazy: lazyPage(() => import("@/features/audit/pages/admin/AuditLogPage")),
            },
            {
              path: "api",
              handle: {
                crumb: [ADMIN_CRUMB, { key: "adminShell.nav.api" }],
                permission: "system.api_reference",
              },
              lazy: lazyPage(
                () => import("@/features/api-reference/pages/admin/ApiReferencePage"),
              ),
            },
            {
              path: "settings/:section?",
              handle: {
                crumb: [ADMIN_CRUMB, { key: "adminShell.nav.settings" }],
                permission: "system.settings.write",
              },
              lazy: lazyPage(
                () => import("@/features/organization/pages/admin/SystemSettingsPage"),
              ),
            },
            {
              path: "exports/:id",
              handle: {
                crumb: [
                  ADMIN_CRUMB,
                  { key: "adminShell.nav.settings", to: ADMIN_PATHS.settings },
                  { key: "adminShell.crumbExport" },
                ],
                permission: "system.data_export",
              },
              lazy: lazyPage(
                () => import("@/features/exports/pages/admin/DataExportPage"),
              ),
            },
          ]),
        },
      ],
    },
  ],
};

/**
 * One student layout, at the root of its host: a detail screen declares
 * `handle.detail`, which below 768px swaps the logo for a back arrow and that
 * title and hides the tab bar. From 768px the top bar is unchanged and the
 * page draws its own way back.
 */
const studentTree: RouteObject = {
  element: <StudentArea />,
  children: [
    {
      lazy: lazyScreen(() => import("@/layouts/StudentLayout"), "student"),
      children: inConsole([
        {
          index: true,
          lazy: lazyPage(() => import("@/features/assignments/pages/StudentHomePage")),
        },
        {
          path: "classes",
          lazy: lazyPage(() => import("@/features/classes/pages/StudentClassesPage")),
        },
        // This week is a detail route whose back arrow goes to Classes, where
        // its button is (DG-81, T-R8.15).
        {
          path: "week",
          handle: { detail: { titleKey: "student.week.title", back: "/classes" } },
          lazy: lazyPage(
            () => import("@/features/calendar/pages/student/ThisWeekPage"),
          ),
        },
        // Grades is a destination of its own, with no way back (T-R9.9, DG-81),
        // and no page at all until its module ships.
        ...(modules.grades
          ? [
              {
                path: "grades",
                lazy: lazyPage(
                  () => import("@/features/gradebook/pages/student/GradesPage"),
                ),
              },
            ]
          : []),
        // Learn is a destination of its own as Grades is (T-R10.15).
        ...(modules.learn
          ? [
              {
                path: "learn",
                lazy: lazyPage(() => import("@/features/learn/pages/LearnPage")),
              },
              {
                path: "learn/courses/:courseId",
                handle: {
                  detail: { titleKey: "student.course.title", back: "/learn" },
                },
                lazy: lazyPage(() => import("@/features/learn/pages/CoursePage")),
              },
              {
                path: "learn/lessons/:lessonId",
                handle: {
                  detail: { titleKey: "student.lesson.title", back: "/learn" },
                },
                lazy: lazyPage(() => import("@/features/learn/pages/LessonPage")),
              },
              {
                path: "learn/flashcards",
                handle: {
                  detail: { titleKey: "student.flashcards.title", back: "/learn" },
                },
                lazy: lazyPage(() => import("@/features/learn/pages/FlashcardsPage")),
              },
            ]
          : []),
        {
          path: "assignments/:id",
          handle: { detail: { titleKey: "student.shell.test", back: "/" } },
          lazy: lazyPage(
            () => import("@/features/assignments/pages/AssignmentIntroPage"),
          ),
        },
        {
          path: "settings/:section?",
          handle: { detail: { titleKey: "nav.settings", back: "/" } },
          lazy: lazyPage(() => import("@/features/auth/pages/StudentSettingsPage")),
        },
        {
          path: "attempts/:attemptId/result",
          handle: { detail: { titleKey: "result.title", back: "/" } },
          lazy: lazyPage(() => import("@/features/results/pages/ResultPage")),
        },
        // Messages is a detail route whose back arrow goes home (DG-81); the
        // open thread is in the address, as on the staff side (T-R7.21).
        {
          path: "messages",
          handle: { detail: { titleKey: "messages.title", back: "/" } },
          lazy: lazyPage(
            () => import("@/features/messages/pages/student/StudentMessagesPage"),
          ),
        },
        {
          path: "messages/class/:classId",
          handle: { detail: { titleKey: "messages.title", back: "/" } },
          lazy: lazyPage(
            () => import("@/features/messages/pages/student/StudentMessagesPage"),
          ),
        },
        {
          path: "messages/teacher/:teacherId",
          handle: { detail: { titleKey: "messages.title", back: "/" } },
          lazy: lazyPage(
            () => import("@/features/messages/pages/student/StudentMessagesPage"),
          ),
        },
      ]),
    },
  ],
};

/**
 * The take-test route is the student's but outside StudentLayout: §9 gives it
 * FocusLayout, a shell with nothing to click away to.
 */
const takeTestTree: RouteObject = {
  path: "attempts/:attemptId",
  handle: { focus: true },
  lazy: lazyScreen(() => import("@/layouts/FocusLayout"), "student"),
  children: [
    {
      index: true,
      lazy: lazyPage(() => import("@/features/take-test/pages/TakeTestPage")),
    },
  ],
};

/**
 * routesFor is the route table of one host (§5.8). The student host serves the
 * student's pages at its root and the join pages; the staff host serves the
 * teacher's and the Admin's, and answers `/` with the user's console; `all`,
 * one host for everyone, serves both, with the student's home at `/`. A path
 * of the other host matches nothing here and is this host's 404.
 *
 * Everything that needs a session is under one pathless guard, so it runs once
 * for every tree rather than being repeated -- and so a route added to any of
 * them is protected without anyone remembering to protect it.
 */
export function routesFor(kind: HostKind): RouteObject[] {
  const student = kind !== "staff";
  const staff = kind !== "student";
  return [
    {
      ErrorBoundary,
      HydrateFallback: () => null,
      children: [
        ...(student ? [] : [{ index: true, element: <HomeRedirect /> }]),
        { children: student ? [...authRoutes, ...joinRoutes] : authRoutes },
        ...(staff ? [{ path: "admin/*", element: <LegacyTeacherRedirect /> }] : []),
        {
          element: <RequireSession />,
          children: [
            {
              path: "change-password",
              lazy: lazyScreen(
                () => import("@/features/auth/pages/ChangePasswordPage"),
                "auth",
              ),
            },
            ...(staff ? [teacherTree, adminTree] : []),
            ...(student ? [studentTree, takeTestTree] : []),
          ],
        },
        // Eager, like the guard that also renders it.
        { path: "403", element: <ForbiddenPage /> },
        { path: "*", element: <NotFoundPage /> },
      ],
    },
  ];
}

export const router = createBrowserRouter(routesFor(hostKind()));
