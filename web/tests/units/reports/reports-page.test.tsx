import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { delay, http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import ReportsPage from "@/features/reports/pages/teacher/ReportsPage";
import { setLocale } from "@/lib/i18n";
import { useAuthStore } from "@/stores/auth";
import { server } from "@tests/support/server";
import { contractJson } from "@tests/support/contractResponse";
import { deckClass, DECK_CLASSES } from "@tests/support/calendar";
import { teacherUser } from "@tests/support/fixtures";
import { viewport } from "@tests/support/viewport";

const BASE = "http://localhost:8080";

/** The deck's now: Wednesday 24 September 2025, 20:15 in Ho Chi Minh City. */
const NOW = new Date("2025-09-24T13:15:00Z");

const EVENING = DECK_CLASSES.evening;
const KIDS = DECK_CLASSES.kids;

/** The deck's eight weeks, named by their Mondays, the last this week. */
const MONDAYS = [
  "2025-08-04",
  "2025-08-11",
  "2025-08-18",
  "2025-08-25",
  "2025-09-01",
  "2025-09-08",
  "2025-09-15",
  "2025-09-22",
];
const TREND = [64, 66, 65, 69, 68, 71, 70, 74];

const person = (n: number, name: string) => ({
  id: `019535d9-3df7-79fb-b466-fa907fa17${String(n).padStart(3, "0")}`,
  name,
});
const HUY = person(101, "Đặng Quốc Huy");
const NAM = person(102, "Lê Hoàng Nam");
const TUNG = person(103, "Ngô Thanh Tùng");
const MINH = person(104, "Hoàng Đức Minh");

const evening = { id: EVENING.id, name: EVENING.name };
const kids = { id: KIDS.id, name: KIDS.name };

/** report is the deck's report over every class for eight weeks. */
function report(over: Record<string, unknown> = {}) {
  return {
    range: { from: "2025-08-04", to: "2025-09-24" },
    previous: { from: "2025-06-09", to: "2025-08-03" },
    kpis: {
      averageScore: { value: 72.4, delta: 4.2 },
      completionRate: { value: 88, delta: 2 },
      activeStudents: { active: 79, total: 86, delta: -3 },
      attendance: { rate: 91, sessions: 42, delta: 1 },
    },
    weekly: MONDAYS.map((from, index) => ({
      isoWeek: `2025-W${32 + index}`,
      from,
      average: TREND[index] ?? null,
    })),
    skills: [
      { skill: "writing", percent: 62, answers: 40 },
      { skill: "grammar", percent: 81, answers: 120 },
      { skill: "listening", percent: 68, answers: 64 },
      { skill: "vocabulary", percent: 77, answers: 96 },
      { skill: "reading", percent: 74, answers: 88 },
    ],
    watchList: [
      { student: HUY, class: evening, reason: "average_dropped", value: 12 },
      { student: NAM, class: evening, reason: "flagged_attempts", value: 3 },
      { student: TUNG, class: evening, reason: "missed_assignments", value: 2 },
      { student: MINH, class: kids, reason: "never_signed_in", value: 0 },
    ],
    ...over,
  };
}

const TERM = {
  id: "019535d9-3df7-79fb-b466-fa907fa170f1",
  name: "Học kỳ 1",
  startsOn: "2025-09-01",
  endsOn: "2025-12-20",
};

type Read = { classId: string | null; range: string | null };
type Answer = ((read: Read) => unknown) | unknown;

let reads: Read[] = [];

/**
 * serve answers the page's three reads: the report (a body, "wait", "fail",
 * "gone" or "noTerm"), the caller's classes and today's calendar with `terms`.
 */
function serve({
  answer = report(),
  classes = [deckClass("evening"), deckClass("kids")],
  terms = [] as (typeof TERM)[],
}: { answer?: Answer; classes?: unknown[]; terms?: (typeof TERM)[] } = {}) {
  server.use(
    http.get(`${BASE}/teacher/reports`, async ({ request }) => {
      const params = new URL(request.url).searchParams;
      const read = { classId: params.get("classId"), range: params.get("range") };
      reads.push(read);
      const body =
        typeof answer === "function" ? (answer as (r: Read) => unknown)(read) : answer;
      if (body === "wait") await delay("infinite");
      if (body === "fail")
        return HttpResponse.json(
          { error: { code: "INTERNAL", message: "boom", requestId: "req-1" } },
          { status: 500 },
        );
      if (body === "gone")
        return contractJson("/teacher/reports", "get", 404, {
          error: {
            code: "NOT_FOUND",
            message: "Không tìm thấy.",
            requestId: "019535d9-3df7-79fb-b466-fa907fa17f9e",
          },
        });
      if (body === "noTerm")
        return contractJson("/teacher/reports", "get", 422, {
          error: {
            code: "NO_CURRENT_TERM",
            message: "Chưa có học kỳ nào đang diễn ra.",
            requestId: "019535d9-3df7-79fb-b466-fa907fa17f9d",
          },
        });
      return contractJson("/teacher/reports", "get", 200, body);
    }),
    http.get(`${BASE}/teacher/classes`, () =>
      contractJson("/teacher/classes", "get", 200, {
        facets: { all: classes.length, joinable: 0, archived: 0, students: 36 },
        page: 1,
        pageSize: 100,
        total: classes.length,
        items: classes,
      }),
    ),
    http.get(`${BASE}/teacher/calendar`, () =>
      contractJson("/teacher/calendar", "get", 200, {
        sessions: [],
        assignmentEvents: [],
        terms,
      }),
    ),
  );
}

function Address() {
  const location = useLocation();
  return <output data-testid="address">{location.pathname + location.search}</output>;
}

function open(path = "/teacher/reports") {
  const router = createMemoryRouter(
    [
      {
        path: "/teacher/reports",
        element: (
          <>
            <ReportsPage />
            <Address />
          </>
        ),
      },
      { path: "/teacher/messages/student/:id", element: <p>tin nhắn</p> },
    ],
    { initialEntries: [path] },
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), router };
}

const address = () => new URL(screen.getByTestId("address").textContent!, "https://x");
const region = (name: string) => screen.getByRole("region", { name });
const kpi = (label: string) => screen.getByText(label).closest("div.rounded-xl")!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
  viewport(1280);
  reads = [];
  useAuthStore.setState({ user: teacherUser });
});

afterEach(async () => {
  vi.useRealTimers();
  useAuthStore.setState({ user: null });
  await setLocale("vi");
});

describe("Reports", () => {
  it("reads the report for every class over eight weeks, and says so under its title", async () => {
    serve();
    open();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Báo cáo" }),
    ).toBeVisible();
    expect(await screen.findByText("Tất cả lớp · 8 tuần qua")).toBeVisible();
    await screen.findByText("72%");
    expect(reads).toEqual([{ classId: null, range: "8w" }]);
    expect(
      screen.getByRole("button", { name: "Lớp của báo cáo: Tất cả lớp" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Khoảng thời gian của báo cáo: 8 tuần" }),
    ).toBeVisible();
  });

  it("draws the four figures with the deck's changes: up in success ink, down in danger ink", async () => {
    serve();
    open();
    await screen.findByText("72%");

    const figures = [
      ["Điểm trung bình", "72%", "+4 điểm", "so với 8 tuần trước đó"],
      ["Tỷ lệ hoàn thành", "88%", "+2%", "Bài giao nộp đúng hạn"],
      ["Học viên hoạt động", "79 / 86", "−3", "Đăng nhập trong tuần này"],
      ["Điểm danh", "91%", "+1%", "Trên 42 buổi học"],
    ] as const;
    for (const [label, value, delta, hint] of figures) {
      const tile = within(kpi(label) as HTMLElement);
      expect(tile.getByText(value)).toHaveClass("text-kpi-sm");
      const moved = tile.getByText(delta);
      expect(moved).toHaveAttribute("data-slot", "kpi-delta");
      const up = !delta.startsWith("−");
      expect(moved).toHaveClass(up ? "text-success-ink" : "text-danger-ink");
      expect(moved.querySelector("svg")).toHaveClass(
        up ? "lucide-trending-up" : "lucide-trending-down",
      );
      expect(tile.getByText(hint)).toBeVisible();
    }
  });

  it("shows no arrow for a change of zero or none, a dash for nothing to count, and attendance never taken", async () => {
    serve({
      answer: report({
        kpis: {
          averageScore: { value: null, delta: null },
          completionRate: { value: 88, delta: 0.3 },
          activeStudents: { active: 21, total: 24, delta: 0 },
          attendance: null,
        },
      }),
    });
    open();
    await screen.findByText("21 / 24");

    expect(document.querySelectorAll('[data-slot="kpi-delta"]')).toHaveLength(0);
    expect(within(kpi("Điểm trung bình") as HTMLElement).getByText("—")).toBeVisible();
    const attendance = within(kpi("Điểm danh") as HTMLElement);
    expect(attendance.getByText("—")).toBeVisible();
    expect(attendance.getByText("Chưa điểm danh buổi nào")).toBeVisible();
  });

  it("draws a bar a week, named by its Monday, scaled over the averages rounded out to tens, this week's lime", async () => {
    serve();
    open();
    const chart = await waitFor(() => region("Điểm trung bình theo tuần"));
    await within(chart).findAllByText("74%");

    const plot = chart.querySelector(".h-45")!;
    const columns = [...plot.children] as HTMLElement[];
    expect(columns).toHaveLength(8);
    expect(columns.map((column) => column.textContent)).toEqual(
      TREND.map((value) => `${value}%`),
    );
    const bars = columns.map((column) => column.lastElementChild as HTMLElement);
    // 60 to 80: 64% is a fifth of the way up, 74% seven tenths.
    expect(bars[0]!.style.height).toBe("20%");
    expect(bars[7]!.style.height).toBe("70%");
    expect(bars[7]).toHaveClass("bg-brand");
    expect(bars[0]).toHaveClass("bg-hover", "min-h-1");
    const labels = [...plot.nextElementSibling!.children].map(
      (label) => label.textContent,
    );
    expect(labels).toEqual([
      "4/8",
      "11/8",
      "18/8",
      "25/8",
      "1/9",
      "8/9",
      "15/9",
      "22/9",
    ]);
  });

  it("leaves a week with no average without a bar, with a dash in its place", async () => {
    serve({
      answer: report({
        weekly: MONDAYS.map((from, index) => ({
          isoWeek: `2025-W${32 + index}`,
          from,
          average: index === 2 ? null : (TREND[index] ?? null),
        })),
      }),
    });
    open();
    const chart = await waitFor(() => region("Điểm trung bình theo tuần"));
    await within(chart).findAllByText("74%");

    const empty = chart.querySelector("[data-empty]") as HTMLElement;
    expect(empty.textContent).toBe("—");
    expect(empty.children).toHaveLength(1);
  });

  it("on a phone names every other week, and past eight weeks writes every other value, counted back from this week", async () => {
    viewport(360);
    const twelve = ["2025-07-07", "2025-07-14", "2025-07-21", "2025-07-28", ...MONDAYS];
    serve({
      answer: report({
        weekly: twelve.map((from, index) => ({
          isoWeek: `2025-W${String(28 + index).padStart(2, "0")}`,
          from,
          average: [61, 63, 60, 62, ...TREND][index] ?? null,
        })),
      }),
    });
    open("/teacher/reports?range=12w");
    const chart = await waitFor(() => region("Điểm trung bình theo tuần"));
    await within(chart).findAllByText("74");

    const plot = chart.querySelector(".h-45")!;
    const values = [...plot.children].map(
      (column) => column.firstElementChild!.textContent,
    );
    expect(values).toEqual([
      "",
      "63",
      "",
      "62",
      "",
      "66",
      "",
      "69",
      "",
      "71",
      "",
      "74",
    ]);
    const labels = [...plot.nextElementSibling!.children].map(
      (label) => label.textContent,
    );
    expect(labels).toEqual([
      "",
      "14/7",
      "",
      "28/7",
      "",
      "11/8",
      "",
      "25/8",
      "",
      "8/9",
      "",
      "22/9",
    ]);
  });

  it("lists the skills in the bank's order, on 8px bars, in warning below 65", async () => {
    serve();
    open();
    const skills = await waitFor(() => region("Theo kỹ năng"));
    await within(skills).findByText("81%");

    const rows = within(skills).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Ngữ pháp81%",
      "Từ vựng77%",
      "Đọc74%",
      "Nghe68%",
      "Viết62%",
    ]);
    const bars = within(skills).getAllByRole("progressbar");
    expect(bars[0]).toHaveClass("h-2");
    expect(bars.map((bar) => bar.firstElementChild!.className)).toEqual([
      expect.stringContaining("bg-brand"),
      expect.stringContaining("bg-brand"),
      expect.stringContaining("bg-brand"),
      expect.stringContaining("bg-brand"),
      expect.stringContaining("bg-warning"),
    ]);
  });

  it("gives each student to check in with the deck's chip for their reason, and a Message that opens their direct thread", async () => {
    serve();
    const { user } = open();
    const watch = await waitFor(() => region("Học viên cần quan tâm"));
    await within(watch).findByText("Đặng Quốc Huy");

    const chips = [
      ["Trung bình giảm 12 điểm", "average_dropped", "danger", "lucide-trending-down"],
      ["3 lượt làm bài bị gắn cờ", "flagged_attempts", "danger", "lucide-flag"],
      ["Bỏ lỡ 2 bài giao", "missed_assignments", "warning", "lucide-circle-alert"],
      ["Chưa từng đăng nhập", "never_signed_in", "warning", "lucide-user-x"],
    ] as const;
    for (const [text, reason, tone, icon] of chips) {
      const chip = within(watch).getByText(text);
      expect(chip).toHaveAttribute("data-reason", reason);
      expect(chip).toHaveClass(`bg-${tone}-soft`, `text-${tone}-ink`);
      expect(chip.querySelector("svg")).toHaveClass(icon);
    }
    const rows = within(watch).getAllByRole("listitem");
    expect(within(rows[3]!).getByText("Kids Starters B")).toBeVisible();
    expect(within(rows[3]!).getByText("MH")).toBeInTheDocument();

    const message = within(rows[0]!).getByRole("link", {
      name: "Nhắn tin cho Đặng Quốc Huy",
    });
    expect(message).toHaveTextContent("Nhắn tin");
    expect(message).toHaveAttribute("href", `/teacher/messages/student/${HUY.id}`);
    await user.click(message);
    expect(await screen.findByText("tin nhắn")).toBeVisible();
  });

  it("offers no Message to a reader who does not open Messages", async () => {
    useAuthStore.setState({
      user: {
        ...teacherUser,
        workspaces: ["admin"],
        permissions: ["people.students.read"],
      },
    });
    serve();
    open();
    const watch = await waitFor(() => region("Học viên cần quan tâm"));
    await within(watch).findByText("Đặng Quốc Huy");
    expect(within(watch).queryByRole("link")).toBeNull();
  });

  it("writes the class and the range into the address, and reads the report the address names", async () => {
    serve();
    const { user } = open();
    await screen.findByText("72%");

    await user.click(screen.getByRole("button", { name: /^Lớp của báo cáo/ }));
    await user.click(await screen.findByRole("option", { name: "IELTS 6.5 Evening" }));
    await waitFor(() => expect(address().searchParams.get("class")).toBe(EVENING.id));
    await waitFor(() =>
      expect(reads.at(-1)).toEqual({ classId: EVENING.id, range: "8w" }),
    );
    expect(await screen.findByText("IELTS 6.5 Evening · 8 tuần qua")).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: /^Khoảng thời gian của báo cáo/ }),
    );
    await user.click(await screen.findByRole("menuitemradio", { name: "12 tuần" }));
    await waitFor(() => expect(address().searchParams.get("range")).toBe("12w"));
    await waitFor(() =>
      expect(reads.at(-1)).toEqual({ classId: EVENING.id, range: "12w" }),
    );
    expect(await screen.findByText("IELTS 6.5 Evening · 12 tuần qua")).toBeVisible();

    await user.click(
      screen.getByRole("button", { name: /^Khoảng thời gian của báo cáo/ }),
    );
    await user.click(await screen.findByRole("menuitemradio", { name: "8 tuần" }));
    await waitFor(() => expect(address().searchParams.has("range")).toBe(false));

    await user.click(screen.getByRole("button", { name: /^Lớp của báo cáo/ }));
    await user.click(await screen.findByRole("option", { name: "Tất cả lớp" }));
    await waitFor(() => expect(address().search).toBe(""));
  });

  it("opens on the class and the range the address names, and ignores what is not one", async () => {
    serve();
    open(`/teacher/reports?class=${KIDS.id}&range=4w`);
    expect(await screen.findByText("Kids Starters B · 4 tuần qua")).toBeVisible();
    expect(reads[0]).toEqual({ classId: KIDS.id, range: "4w" });
    expect(
      screen.getByRole("button", { name: "Lớp của báo cáo: Kids Starters B" }),
    ).toBeVisible();
    await screen.findByText("so với 4 tuần trước đó");
  });

  it("puts the class under the title and leaves the range in the heading (Quizzivy/web#208)", async () => {
    serve();
    open();
    await screen.findByText("72%");
    const heading = screen.getByRole("heading", { level: 1, name: "Báo cáo" });
    const range = screen.getByRole("button", { name: /^Khoảng thời gian của báo cáo/ });
    const picker = screen.getByRole("button", { name: "Lớp của báo cáo: Tất cả lớp" });
    const head = range.closest('[data-slot="page-head"]');
    expect(head).toContainElement(heading);
    expect(head).not.toContainElement(picker);
  });

  it("names a teacher's one class with nothing to press, and under the title", async () => {
    serve({ classes: [deckClass("evening")] });
    open();
    expect(await screen.findByText("IELTS 6.5 Evening · 8 tuần qua")).toBeVisible();
    expect(
      screen.getByText(
        (_, node) =>
          node?.tagName === "P" &&
          node.textContent === "Lớp của báo cáo: IELTS 6.5 Evening",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Lớp của báo cáo/ })).toBeNull();
    expect(reads[0]).toEqual({ classId: null, range: "8w" });
  });

  it("names an archived class opened by its address, and lists it last", async () => {
    const archived = {
      ...deckClass("kids"),
      id: "019535d9-3df7-79fb-b466-fa907fa170a9",
      name: "Kids Starters A · Hè 2025",
      archivedAt: "2025-08-30T03:00:00Z",
    };
    serve();
    server.use(
      http.get(`${BASE}/teacher/classes/${archived.id}`, () =>
        contractJson("/teacher/classes/{id}", "get", 200, archived),
      ),
    );
    const { user } = open(`/teacher/reports?class=${archived.id}`);
    expect(
      await screen.findByText("Kids Starters A · Hè 2025 · 8 tuần qua"),
    ).toBeVisible();
    expect(reads[0]).toEqual({ classId: archived.id, range: "8w" });
    await user.click(
      screen.getByRole("button", {
        name: "Lớp của báo cáo: Kids Starters A · Hè 2025, Đã lưu trữ",
      }),
    );
    const options = within(
      screen.getByRole("listbox", { name: "Lớp của báo cáo" }),
    ).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "Tất cả lớp",
      "IELTS 6.5 Evening",
      "Kids Starters B",
      "Kids Starters A · Hè 2025",
    ]);
    expect(options.at(-1)).toHaveAttribute("aria-selected", "true");
  });

  it("reads every class over eight weeks for an address that names neither", async () => {
    serve();
    open("/teacher/reports?class=lop-toi&range=3w");
    await screen.findByText("Tất cả lớp · 8 tuần qua");
    expect(reads[0]).toEqual({ classId: null, range: "8w" });
  });

  it("disables This term with its reason while no term is running", async () => {
    serve({ terms: [] });
    const { user } = open();
    await screen.findByText("72%");

    await user.click(
      screen.getByRole("button", { name: /^Khoảng thời gian của báo cáo/ }),
    );
    const term = await screen.findByRole("menuitemradio", { name: /Học kỳ này/ });
    await waitFor(() => expect(term).toHaveAttribute("aria-disabled", "true"));
    expect(within(term).getByText("Chưa có học kỳ nào đang diễn ra.")).toBeVisible();
    for (const name of ["4 tuần", "8 tuần", "12 tuần"])
      expect(screen.getByRole("menuitemradio", { name })).not.toHaveAttribute(
        "aria-disabled",
      );
  });

  it("offers This term while one is running, and names the term under the title", async () => {
    serve({ terms: [TERM] });
    const { user } = open();
    await screen.findByText("72%");

    await user.click(
      screen.getByRole("button", { name: /^Khoảng thời gian của báo cáo/ }),
    );
    const term = await screen.findByRole("menuitemradio", { name: "Học kỳ này" });
    expect(term).not.toHaveAttribute("aria-disabled");
    await user.click(term);
    await waitFor(() => expect(address().searchParams.get("range")).toBe("term"));
    expect(await screen.findByText("Tất cả lớp · Học kỳ 1")).toBeVisible();
    expect(await screen.findByText("so với học kỳ trước")).toBeVisible();
    expect(reads.at(-1)).toEqual({ classId: null, range: "term" });
  });

  it("goes back to eight weeks, with This term disabled, when the term the address names has ended", async () => {
    serve({
      terms: [TERM],
      answer: (read: Read) => (read.range === "term" ? "noTerm" : report()),
    });
    const { user } = open("/teacher/reports?range=term");

    await waitFor(() => expect(address().searchParams.has("range")).toBe(false));
    await screen.findByText("72%");
    expect(reads.map((read) => read.range)).toEqual(["term", "8w"]);
    await user.click(
      screen.getByRole("button", { name: /^Khoảng thời gian của báo cáo/ }),
    );
    const term = await screen.findByRole("menuitemradio", { name: /Học kỳ này/ });
    expect(term).toHaveAttribute("aria-disabled", "true");
  });

  it("goes back to every class when the address names one the teacher cannot report on", async () => {
    serve({ answer: (read: Read) => (read.classId === null ? report() : "gone") });
    open(`/teacher/reports?class=${KIDS.id}`);

    await waitFor(() => expect(address().searchParams.has("class")).toBe(false));
    expect(await screen.findByText("72%")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("waits in each card's own shape, every title known", async () => {
    serve({ answer: "wait" });
    open();

    const waiting = await screen.findByRole("status", { name: "Đang tải…" });
    expect(waiting).toHaveAttribute("aria-busy", "true");
    for (const label of [
      "Điểm trung bình",
      "Tỷ lệ hoàn thành",
      "Học viên hoạt động",
      "Điểm danh",
    ])
      expect(within(waiting).getByText(label)).toBeVisible();
    for (const title of [
      "Điểm trung bình theo tuần",
      "Theo kỹ năng",
      "Học viên cần quan tâm",
    ])
      expect(within(waiting).getByRole("region", { name: title })).toBeVisible();
    expect(waiting.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(
      20,
    );
  });

  it("says a range with nothing in it in the chart and the skills, and the list's own sentence", async () => {
    serve({
      answer: report({
        kpis: {
          averageScore: { value: null, delta: null },
          completionRate: { value: null, delta: null },
          activeStudents: { active: 21, total: 24, delta: null },
          attendance: null,
        },
        weekly: MONDAYS.slice(4).map((from, index) => ({
          isoWeek: `2025-W${36 + index}`,
          from,
          average: null,
        })),
        skills: [],
        watchList: [],
      }),
    });
    open("/teacher/reports?range=4w");
    await screen.findByText("21 / 24");

    expect(
      within(region("Điểm trung bình theo tuần")).getByText(
        "Chưa có kết quả nào trong khoảng này.",
      ),
    ).toBeVisible();
    expect(
      within(region("Theo kỹ năng")).getByText("Chưa có kết quả nào trong khoảng này."),
    ).toBeVisible();
    expect(
      within(region("Học viên cần quan tâm")).getByText(
        "Hiện chưa có ai cần quan tâm.",
      ),
    ).toBeVisible();
  });

  it("fails as one, with one sentence and Retry where the cards were, keeping the menus", async () => {
    let failing = true;
    serve({ answer: () => (failing ? "fail" : report()) });
    const { user } = open();

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Không tải được báo cáo.")).toBeVisible();
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.getByRole("button", { name: /^Lớp của báo cáo/ })).toBeVisible();
    failing = false;
    await user.click(within(alert).getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("72%")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("asks a teacher with no class to make one, with no menus", async () => {
    serve({ classes: [] });
    const { user } = open();

    expect(await screen.findByText("Tạo lớp để xem báo cáo.")).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Lớp của báo cáo/ })).toBeNull();
    expect(screen.queryByRole("region")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Lớp mới" }));
    expect(await screen.findByRole("dialog", { name: "Lớp mới" })).toBeVisible();
  });

  it("speaks English worded as the deck", async () => {
    await setLocale("en");
    serve();
    open();

    expect(await screen.findByText("All classes · last 8 weeks")).toBeVisible();
    await screen.findByText("72%");
    expect(screen.getByText("+4 pts")).toBeVisible();
    expect(screen.getByText("vs previous 8 weeks")).toBeVisible();
    expect(screen.getByText("Across 42 sessions")).toBeVisible();
    expect(screen.getByText("Average dropped 12 pts")).toBeVisible();
    expect(screen.getByText("3 flagged attempts")).toBeVisible();
    expect(screen.getByText("Missed 2 assignments")).toBeVisible();
    expect(screen.getByText("Has never signed in")).toBeVisible();
    expect(screen.getAllByText("22 Sep")[0]).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "Students to check in with" }),
    ).toBeVisible();
  });
});
