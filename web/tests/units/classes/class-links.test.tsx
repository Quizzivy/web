import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { http, HttpResponse } from "msw";
import { ClassLinks } from "@/features/classes/components/ClassLinks";
import { addDays, isoWeekOf } from "@/features/calendar/week";
import { sessionLabel } from "@/features/attendance/dates";
import { wallClock } from "@/lib/i18n/schedule";
import { APP_TIME_ZONE } from "@/lib/i18n/datetime";
import { useAuthStore } from "@/stores/auth";
import type { components } from "@/lib/api/schema";
import { contractJson } from "@tests/support/contractResponse";
import { assistantUser, teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import "@/lib/i18n";

type Session = components["schemas"]["ClassSession"];

const BASE = "http://localhost:8080";
const CLASS_ID = "018f0000-0000-7000-8000-0000000000c1";
const DAY = 86_400_000;

function session(at: number, over: Partial<Session> = {}): Session {
  const startsAt = new Date(at).toISOString();
  return {
    id: "018f0000-0000-7000-8000-0000000000b1",
    classId: CLASS_ID,
    className: "IELTS 6.5 Evening",
    seriesId: null,
    series: null,
    date: wallClock(startsAt, APP_TIME_ZONE).date,
    startsAt,
    durationMinutes: 90,
    room: null,
    note: null,
    cancelled: false,
    changed: false,
    hasAttendance: false,
    ...over,
  };
}

let asked: URLSearchParams[];

function serve(...pages: Session[][]) {
  server.use(
    http.get(`${BASE}/teacher/calendar`, ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return contractJson("/teacher/calendar", "get", 200, {
        sessions: pages[asked.length - 1] ?? [],
        assignmentEvents: [],
        terms: [],
      });
    }),
  );
}

function mount() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter>
        <ClassLinks classId={CLASS_ID} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return within(screen.getByRole("navigation", { name: "Công việc của lớp" }));
}

beforeEach(() => {
  asked = [];
  useAuthStore.getState().setSession("token", teacherUser);
});

describe("the class's links (T-R11.22)", () => {
  it("carries the class to its next session, gradebook, announcements and report", async () => {
    const now = Date.now();
    const soon = session(now + 2 * DAY);
    serve([
      session(now - DAY / 24),
      session(now + DAY, { cancelled: true }),
      soon,
      session(now + 9 * DAY),
    ]);
    const links = mount();
    expect(await links.findByText(sessionLabel(soon.startsAt, "vi"))).toBeVisible();
    expect(
      links
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      [
        `Buổi tới${sessionLabel(soon.startsAt, "vi")}`,
        `/teacher/calendar?week=${isoWeekOf(soon.date)}`,
      ],
      ["Sổ điểmĐiểm từng bài", `/teacher/gradebook?class=${CLASS_ID}`],
      ["Thông báo lớpNhắn cả lớp", `/teacher/messages/class/${CLASS_ID}`],
      ["Báo cáoKết quả của lớp", `/teacher/reports?class=${CLASS_ID}`],
    ]);
    const today = wallClock(new Date(now), APP_TIME_ZONE).date;
    expect(asked.map((query) => Object.fromEntries(query))).toEqual([
      { from: today, to: addDays(today, 42), classId: CLASS_ID },
    ]);
  });

  it("looks a second six weeks ahead before it says that nothing is scheduled", async () => {
    const far = session(Date.now() + 50 * DAY);
    serve([], [far]);
    expect(await mount().findByText(sessionLabel(far.startsAt, "vi"))).toBeVisible();
    expect(asked[1]?.get("from")).toBe(asked[0]?.get("to"));
  });

  it("reads Chưa có lịch and opens the calendar when no session is ahead", async () => {
    serve([session(Date.now() - DAY)], []);
    const links = mount();
    expect(await links.findByText("Chưa có lịch")).toBeVisible();
    expect(links.getByRole("link", { name: /^Buổi tới/ })).toHaveAttribute(
      "href",
      "/teacher/calendar",
    );
    expect(asked).toHaveLength(2);
  });

  it("still opens the calendar when the next session cannot be read, and does not say there is none", async () => {
    server.use(
      http.get(`${BASE}/teacher/calendar`, () =>
        HttpResponse.json(
          { error: { code: "INTERNAL", message: "x" } },
          { status: 500 },
        ),
      ),
    );
    const links = mount();
    await waitFor(() =>
      expect(links.getByRole("link", { name: /^Buổi tới/ })).toHaveTextContent("Lịch"),
    );
    expect(links.queryByText("Chưa có lịch")).toBeNull();
  });

  it("shows a link only to a reader who may open its page", async () => {
    useAuthStore.getState().setSession("token", { ...assistantUser, permissions: [] });
    const links = mount();
    await links.findByText("Chưa có lịch");
    expect(links.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(
      ["/teacher/calendar", `/teacher/messages/class/${CLASS_ID}`],
    );
    // It opens the announcements, which this reader may not write.
    expect(links.queryByText("Nhắn cả lớp")).toBeNull();
    expect(links.getByText("Xem thông báo đã gửi")).toBeVisible();
  });
});
