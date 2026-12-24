import { describe, expect, it } from "vitest";
import { activeNavId, navFor, TEACHER_NAV } from "@/layouts/teacherNav";
import type { PermissionKey, Workspace } from "@/features/auth/permissions";
import { adminUser, assistantUser, teacherUser } from "@tests/support/fixtures";

const WHOLE = [
  ["home", ["dashboard", "calendar", "messages"]],
  ["teaching", ["assignments", "grading", "classes", "students", "attendance"]],
  ["content", ["tests", "shared", "bank", "media", "courses", "vocabulary"]],
  ["insights", ["gradebook", "reports"]],
];

function role(permissions: PermissionKey[], workspaces: Workspace[] = ["teacher"]) {
  return { permissions, workspaces };
}

function shown(user: Parameters<typeof navFor>[0]) {
  return navFor(user).map((group) => [group.id, group.items.map((item) => item.id)]);
}

describe("the teacher sidebar's destinations", () => {
  it("are the deck's fifteen for R10, Vocabulary after Media library, Calendar after Dashboard, Attendance after Students and Gradebook and Reports under Insights, in its order, under its four groups", () => {
    expect(
      TEACHER_NAV.map((group) => [
        group.label,
        group.items.map((item) => [item.label, item.to]),
      ]),
    ).toEqual([
      [
        undefined,
        [
          ["teacherShell.nav.dashboard", "/teacher"],
          ["teacherShell.nav.calendar", "/teacher/calendar"],
          ["messages.title", "/teacher/messages"],
        ],
      ],
      [
        "teacherShell.group.teaching",
        [
          ["teacherShell.nav.assignments", "/teacher/assignments"],
          ["teacherShell.nav.grading", "/teacher/grading"],
          ["teacherShell.nav.classes", "/teacher/classes"],
          ["teacherShell.nav.students", "/teacher/students"],
          ["teacherShell.nav.attendance", "/teacher/attendance"],
        ],
      ],
      [
        "teacherShell.group.content",
        [
          ["teacherShell.nav.tests", "/teacher/tests"],
          ["teacherShell.nav.sharedWithMe", "/teacher/shared-with-me"],
          ["teacherShell.nav.questionBank", "/teacher/question-bank"],
          ["teacherShell.nav.media", "/teacher/media"],
          ["teacherShell.nav.courses", "/teacher/courses"],
          ["teacherShell.nav.vocabulary", "/teacher/vocabulary"],
        ],
      ],
      [
        "teacherShell.group.insights",
        [
          ["teacherShell.nav.gradebook", "/teacher/gradebook"],
          ["teacherShell.nav.reports", "/teacher/reports"],
        ],
      ],
    ]);
  });

  it("count unread messages, papers to grade and missed registers in the accent, live assignments and what is shared quietly, and nothing else", () => {
    const counted = TEACHER_NAV.flatMap((group) => group.items)
      .filter((item) => item.count !== undefined)
      .map((item) => [item.id, item.count]);
    expect(counted).toEqual([
      [
        "messages",
        {
          figure: "unreadMessages",
          tone: "urgent",
          sentence: "teacherShell.count.unreadMessages",
        },
      ],
      [
        "assignments",
        {
          figure: "liveAssignments",
          tone: "muted",
          sentence: "teacherShell.count.live",
        },
      ],
      [
        "grading",
        { figure: "toGrade", tone: "urgent", sentence: "teacherShell.count.toGrade" },
      ],
      [
        "attendance",
        {
          figure: "missedRegisters",
          tone: "urgent",
          sentence: "teacherShell.count.missedRegisters",
        },
      ],
      [
        "shared",
        {
          figure: "sharedWithMe",
          tone: "muted",
          sentence: "teacherShell.count.shared",
        },
      ],
    ]);
  });
});

describe("the sidebar a user sees", () => {
  it.each([
    ["a teacher", teacherUser],
    ["the admin", adminUser],
    ["an assistant", assistantUser],
  ])("is whole for %s", (_who, user) => {
    expect(shown(user)).toEqual(WHOLE);
  });

  it("has Attendance only for a role holding teaching.attendance, as listAttendanceSessions declares", () => {
    expect(shown(role(["teaching.attendance"]))[1]).toEqual([
      "teaching",
      ["assignments", "classes", "attendance"],
    ]);
    expect(shown(role(["people.students.read"]))[1]).toEqual([
      "teaching",
      ["assignments", "classes", "students"],
    ]);
  });

  it("has Courses only for a role holding content.tests.write, as listCourses declares", () => {
    expect(shown(role(["content.tests.write"]))[2]?.[1]).toContain("courses");
    expect(shown(role(["content.questions.write"]))[2]?.[1]).not.toContain("courses");
  });

  it("has Vocabulary only for a role holding content.questions.write, as listWordLists declares", () => {
    expect(shown(role(["content.questions.write"]))[2]).toEqual([
      "content",
      ["tests", "shared", "bank", "media", "vocabulary"],
    ]);
  });

  it("has no Students for a role without people.students.read", () => {
    expect(shown(role(["teaching.grading", "content.tests.write"]))).toEqual([
      ["home", ["dashboard", "calendar", "messages"]],
      ["teaching", ["assignments", "grading", "classes"]],
      ["content", ["tests", "shared", "bank", "media", "courses"]],
      ["insights", ["gradebook"]],
    ]);
  });

  it("has no Grading for a role with neither grading key", () => {
    expect(shown(role(["people.students.read", "teaching.assignments.write"]))).toEqual(
      [
        ["home", ["dashboard", "calendar", "messages"]],
        ["teaching", ["assignments", "classes", "students"]],
        ["content", ["tests", "shared", "bank", "media"]],
        ["insights", ["reports"]],
      ],
    );
  });

  it.each([["teaching.attempts.intervene"], ["teaching.grading"]] as const)(
    "has Grading for a role holding %s alone",
    (key) => {
      expect(shown(role([key]))[1]).toEqual([
        "teaching",
        ["assignments", "grading", "classes"],
      ]);
    },
  );

  it("has Gradebook only for a role holding teaching.grading, as getGradebook declares", () => {
    expect(shown(role(["teaching.grading"])).at(-1)).toEqual([
      "insights",
      ["gradebook"],
    ]);
    expect(shown(role(["teaching.attempts.intervene"])).map(([id]) => id)).toEqual([
      "home",
      "teaching",
      "content",
    ]);
  });

  it("is the nine workspace destinations, in order, for a role with no key at all", () => {
    expect(shown(role([]))).toEqual([
      ["home", ["dashboard", "calendar", "messages"]],
      ["teaching", ["assignments", "classes"]],
      ["content", ["tests", "shared", "bank", "media"]],
    ]);
  });

  it("drops a group left with no destination", () => {
    expect(
      shown(role(["people.students.read", "teaching.grading"], ["admin"])),
    ).toEqual([
      ["teaching", ["grading", "students"]],
      ["insights", ["gradebook", "reports"]],
    ]);
    expect(shown(role([], ["app"]))).toEqual([]);
    expect(shown(null)).toEqual([]);
  });
});

describe("the destination a path lights", () => {
  it.each([
    ["/teacher", "dashboard"],
    ["/teacher/tests", "tests"],
    ["/teacher/tests/018f-a1", "tests"],
    ["/teacher/tests/018f-a1/edit", "tests"],
    ["/teacher/imports", "tests"],
    ["/teacher/imports/", "tests"],
    ["/teacher/imports/new", "tests"],
    ["/teacher/imports/018f-b1", "tests"],
    ["/teacher/imports/018f-b1/review", "tests"],
    ["/teacher/question-bank", "bank"],
    ["/teacher/question-bank/groups", "bank"],
    ["/teacher/question-bank/groups/018f-c1", "bank"],
    ["/teacher/question-bank/new", "bank"],
    ["/teacher/question-bank/018f-d1", "bank"],
    ["/teacher/media", "media"],
    ["/teacher/courses", "courses"],
    ["/teacher/courses/018f0000-0000-7000-8000-000000000c01", "courses"],
    ["/teacher/vocabulary", "vocabulary"],
    ["/teacher/vocabulary/018f0000-0000-7000-8000-0000000007a1", "vocabulary"],
    ["/teacher/assignments", "assignments"],
    ["/teacher/assignments/new", "assignments"],
    ["/teacher/assignments/018f-e1", "assignments"],
    ["/teacher/assignments/018f-e1/edit", "assignments"],
    ["/teacher/assignments/018f-e1/attempts", "assignments"],
    ["/teacher/attempts/018f-f1", "assignments"],
    ["/teacher/grading", "grading"],
    ["/teacher/students", "students"],
    ["/teacher/classes", "classes"],
    ["/teacher/classes/018f-g1", "classes"],
    ["/teacher/messages", "messages"],
    ["/teacher/messages/class/018f-h1", "messages"],
    ["/teacher/messages/student/018f-h2", "messages"],
    ["/teacher/shared-with-me", "shared"],
    ["/teacher/gradebook", "gradebook"],
    ["/teacher/settings", null],
  ])("%s lights %s", (path, id) => {
    expect(activeNavId(path)).toBe(id);
  });

  it("lights Tests for an import page that does not exist yet", () => {
    expect(activeNavId("/teacher/imports/018f-b1/confirm")).toBe("tests");
  });

  it("lights nothing for a section of Settings", () => {
    expect(activeNavId("/teacher/settings/security")).toBeNull();
  });

  it.each([
    "/teacher/testsuite",
    "/teacher/importsx",
    "/teacher/attemptsx/1",
    "/teacher/gradings",
    "/teachers",
    "/",
    "/",
  ])("lights nothing for %s, which only begins like a destination", (path) => {
    expect(activeNavId(path)).toBeNull();
  });

  it("reads a trailing slash and another letter case as the router does", () => {
    expect(activeNavId("/teacher/")).toBe("dashboard");
    expect(activeNavId("/teacher/classes/")).toBe("classes");
    expect(activeNavId("/Teacher/Question-Bank/New")).toBe("bank");
  });
});
