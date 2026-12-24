import { beforeEach, describe, expect, it } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import TeacherDashboardPage from "@/features/dashboard/pages/teacher/TeacherDashboardPage";
import type { AttendanceSessionRow } from "@/features/attendance/api";
import { sessionLabel, startOfDay } from "@/features/attendance/dates";
import TeacherLayout from "@/layouts/TeacherLayout";
import { contractJson } from "@tests/support/contractResponse";
import {
  dashboard23,
  dashboard23Assignments,
  dashboard23Summary,
} from "@tests/support/dashboard23";
import { teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import { viewport } from "@tests/support/viewport";
import { BASE, DASHBOARD, renderRoutes } from "../shell/support";
import "@/lib/i18n";

const CLASS_ID = "018f0000-0000-7000-8000-0000000000c1";

function missed(index: number): AttendanceSessionRow {
  return {
    id: `018f0000-0000-7000-8000-0000000000b${index}`,
    classId: CLASS_ID,
    className: `Lớp ${index}`,
    room: null,
    startsAt: new Date(
      startOfDay(new Date()).getTime() - index * 3_600_000,
    ).toISOString(),
    marked: false,
    studentCount: 12,
    counts: null,
  };
}

let asked: URLSearchParams[];

function serve(items: AttendanceSessionRow[], more: number | null = null) {
  server.use(
    http.get(`${BASE}/teacher/attendance/sessions`, ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return contractJson("/teacher/attendance/sessions", "get", 200, {
        items,
        nextBefore: more === null ? null : items.at(-1)!.startsAt,
        // It counts today's sessions too, which are not missed yet.
        notMarked: more ?? items.length + 1,
      });
    }),
  );
}

function open(user = teacherUser) {
  renderRoutes(
    "/teacher",
    [
      {
        path: "/teacher",
        element: <TeacherLayout />,
        children: [
          { index: true, element: <TeacherDashboardPage />, handle: DASHBOARD },
        ],
      },
    ],
    user,
  );
}

const today = () => screen.findByRole("region", { name: "Hôm nay" });

beforeEach(() => {
  asked = [];
  server.use(
    http.get(`${BASE}/teacher/summary`, () =>
      contractJson("/teacher/summary", "get", 200, dashboard23Summary()),
    ),
    http.get(`${BASE}/teacher/dashboard`, () =>
      contractJson("/teacher/dashboard", "get", 200, dashboard23()),
    ),
    http.get(`${BASE}/teacher/assignments`, () =>
      contractJson("/teacher/assignments", "get", 200, dashboard23Assignments()),
    ),
  );
});

describe("the sessions with no register (T-R11.21)", () => {
  it("lists the three newest on Home, each opening its register, and counts them in the sidebar with the same read", async () => {
    const rows = [1, 2, 3, 4].map(missed);
    serve(rows);
    open();
    const card = within(await today());
    const list = within(await card.findByRole("region", { name: "Cần điểm danh" }));
    expect(list.getByText("4")).toBeVisible();
    expect(list.getAllByRole("listitem").map((row) => row.textContent)).toEqual(
      rows
        .slice(0, 3)
        .map((row) => `${row.className}${sessionLabel(row.startsAt, "vi")}Điểm danh`),
    );
    expect(list.getAllByRole("link", { name: /^Điểm danh Lớp/ })[0]).toHaveAttribute(
      "href",
      `/teacher/classes/${CLASS_ID}?tab=attendance&session=${rows[0]!.id}`,
    );
    expect(list.getByRole("link", { name: "Xem tất cả" })).toHaveAttribute(
      "href",
      "/teacher/attendance",
    );
    expect(
      await screen.findByRole("link", { name: /^Điểm danh\s*4 buổi chưa điểm danh$/ }),
    ).toHaveAttribute("href", "/teacher/attendance");
    expect(asked).toHaveLength(1);
    expect(asked[0]!.get("marked")).toBe("false");
    expect(asked[0]!.get("before")).toBe(startOfDay(new Date()).toISOString());
  });

  it("gives the server's own count past one page", async () => {
    serve([1, 2, 3].map(missed), 57);
    open();
    expect(
      await screen.findByRole("link", { name: /^Điểm danh\s*57 buổi chưa điểm danh$/ }),
    ).toBeVisible();
  });

  it("is absent with nothing missed, and has no View all up to three", async () => {
    serve([]);
    open();
    await today();
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(screen.queryByRole("region", { name: "Cần điểm danh" })).toBeNull();
    expect(screen.getByRole("link", { name: "Điểm danh" })).toBeVisible();
  });

  it("says nothing when the sessions cannot be read", async () => {
    let calls = 0;
    server.use(
      http.get(`${BASE}/teacher/attendance/sessions`, () => {
        calls += 1;
        return HttpResponse.json(
          { error: { code: "INTERNAL", message: "x" } },
          { status: 500 },
        );
      }),
    );
    open();
    const card = within(await today());
    await waitFor(() => expect(calls).toBeGreaterThan(0));
    expect(await card.findByText("Reading Mock đóng")).toBeVisible();
    expect(screen.queryByText("Cần điểm danh")).toBeNull();
    expect(card.queryByRole("alert")).toBeNull();
  });

  it("neither lists nor counts nor asks for a teacher who takes no attendance", async () => {
    serve([1].map(missed));
    open({
      ...teacherUser,
      permissions: teacherUser.permissions.filter(
        (key) => key !== "teaching.attendance",
      ),
    });
    await within(await today()).findByText("Reading Mock đóng");
    expect(asked).toHaveLength(0);
    expect(screen.queryByText("Cần điểm danh")).toBeNull();
    expect(screen.queryByRole("link", { name: /^Điểm danh/ })).toBeNull();
  });

  it("puts today before the chart on a phone, in the order a keyboard reads", async () => {
    const names = () =>
      screen
        .getAllByRole("region")
        .map((region) => region.getAttribute("aria-labelledby"))
        .filter((id) => id === "dashboard-today" || id === "dashboard-submissions");
    const { resize } = viewport(1280);
    open();
    await today();
    expect(names()).toEqual(["dashboard-submissions", "dashboard-today"]);
    act(() => resize(360));
    await waitFor(() =>
      expect(names()).toEqual(["dashboard-today", "dashboard-submissions"]),
    );
  });
});
