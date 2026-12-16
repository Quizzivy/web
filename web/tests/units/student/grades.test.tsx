import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { matchRoutes, useLocation } from "react-router";
import GradesPage from "@/features/gradebook/pages/student/GradesPage";
import StudentLayout from "@/layouts/StudentLayout";
import { routesFor } from "@/app/router";
import { setLocale } from "@/lib/i18n";
import { useAuthStore } from "@/stores/auth";
import { server } from "@tests/support/server";
import { contractJson } from "@tests/support/contractResponse";
import { viewport } from "@tests/support/viewport";
import { BASE, STUDENT, renderAt } from "./support";

const flags = vi.hoisted(() => ({
  notifications: false,
  messages: false,
  schedule: true,
  grades: true,
  learn: false,
}));
vi.mock("@/app/modules", () => ({ modules: flags }));

/** The deck's now: Wednesday 24 September 2025, 20:15 in Ho Chi Minh City. */
const NOW = new Date("2025-09-24T13:15:00Z");

const EVENING = {
  id: "018f0000-0000-7000-8000-0000000000c1",
  name: "IELTS 6.5 Evening",
};
const FOUNDATION = {
  id: "018f0000-0000-7000-8000-0000000000c2",
  name: "IELTS Foundation A",
};

const id = (n: number, tail: string) =>
  `018f0000-0000-7000-8000-${String(n).padStart(10, "0")}${tail}`;

type Shown = { score?: number; max?: number; percent: number; band?: number };

/** item is one result; a shown score carries its keys, any other display none at all. */
function item(
  n: number,
  title: string,
  cls: typeof EVENING | null,
  submittedAt: string,
  display: "score" | "pending" | "submitted",
  shown?: Shown,
) {
  return {
    assignmentId: id(n, "d1"),
    attemptId: id(n, "e1"),
    title,
    class: cls,
    submittedAt,
    display,
    ...(display === "score" ? shown : {}),
  };
}

/** The R9 page's seven results, newest first: one held back, one being graded. */
const RESULTS = [
  item(1, "Writing Task 1 Practice", EVENING, "2025-09-21T03:00:00Z", "score", {
    score: 6,
    max: 9,
    percent: 67,
    band: 6,
  }),
  item(2, "Mock test 2 · Reading", EVENING, "2025-09-20T03:00:00Z", "submitted"),
  item(3, "Unit 3 · Grammar check", FOUNDATION, "2025-09-19T03:00:00Z", "score", {
    score: 8,
    max: 10,
    percent: 80,
  }),
  item(4, "Reading · TFNG Practice A", EVENING, "2025-09-17T03:00:00Z", "pending"),
  item(5, "Unit 2 · Listening: Numbers", FOUNDATION, "2025-09-16T03:00:00Z", "score", {
    score: 17,
    max: 20,
    percent: 85,
  }),
  item(6, "Vocabulary check · Unit 1", FOUNDATION, "2025-09-11T03:00:00Z", "score", {
    score: 13,
    max: 15,
    percent: 87,
  }),
  item(7, "Reading · Skimming check", EVENING, "2025-09-08T03:00:00Z", "score", {
    score: 7,
    max: 10,
    percent: 70,
  }),
];

/** The page the server answers: the deck's figures over the shown scores only. */
function grades(over: Record<string, unknown> = {}) {
  return {
    classes: [EVENING, FOUNDATION],
    average: 78,
    skills: [
      { skill: "reading", percent: 70 },
      { skill: "listening", percent: 85 },
      { skill: "grammar", percent: 80 },
      { skill: "vocabulary", percent: 87 },
      { skill: "writing", percent: 67 },
    ],
    items: RESULTS,
    nextBefore: null,
    ...over,
  };
}

type Read = { classId: string | null; before: string | null; limit: string | null };
let reads: Read[] = [];

function serve(answer: (read: Read) => unknown) {
  server.use(
    http.get(`${BASE}/app/grades`, async ({ request }) => {
      const params = new URL(request.url).searchParams;
      const read = {
        classId: params.get("classId"),
        before: params.get("before"),
        limit: params.get("limit"),
      };
      reads.push(read);
      const body = answer(read);
      if (body === "wait") await delay("infinite");
      if (body === "fail")
        return HttpResponse.json(
          { error: { code: "INTERNAL", message: "boom", requestId: "req-1" } },
          { status: 500 },
        );
      if (body === "gone")
        return contractJson("/app/grades", "get", 404, {
          error: {
            code: "NOT_FOUND",
            message: "Không tìm thấy.",
            requestId: "019535d9-3df7-79fb-b466-fa907fa17f9e",
          },
        });
      return contractJson("/app/grades", "get", 200, body);
    }),
  );
}

function Address() {
  const location = useLocation();
  return <output aria-label="address">{location.pathname + location.search}</output>;
}

function show(path = "/grades", user: Parameters<typeof renderAt>[3] = STUDENT) {
  return renderAt(
    path,
    [
      {
        path: "/grades",
        element: (
          <main>
            <GradesPage />
            <Address />
          </main>
        ),
      },
      { path: "/attempts/:id/result", element: <p>result</p> },
    ],
    undefined,
    user,
  );
}

const ENGLISH = { ...STUDENT, locale: "en" as const };

const rows = () => within(screen.getByRole("list")).getAllByRole("link");
const row = (title: string) => screen.getByRole("link", { name: new RegExp(title) });
const tiles = () =>
  [...document.querySelectorAll("main .grid > div")].map((tile) =>
    [...tile.querySelectorAll(":scope > span:not([role])")].map(
      (part) => part.textContent,
    ),
  );

beforeEach(() => {
  reads = [];
  viewport("desktop");
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
});
afterEach(async () => {
  vi.useRealTimers();
  useAuthStore.getState().clearSession();
  await setLocale("vi");
});

describe("Grades", () => {
  it("is headed as the deck heads it, with the classes as tabs", async () => {
    serve(() => grades());
    show();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Điểm số");
    expect(screen.getByText("Mọi kết quả, theo từng lớp.")).toBeInTheDocument();
    const tabs = await screen.findByRole("group", { name: "Lớp" });
    expect(
      within(tabs)
        .getAllByRole("button")
        .map((tab) => [tab.textContent, tab.getAttribute("aria-pressed")]),
    ).toEqual([
      ["Tất cả lớp", "true"],
      ["IELTS 6.5 Evening", "false"],
      ["IELTS Foundation A", "false"],
    ]);
    expect(reads).toEqual([{ classId: null, before: null, limit: "20" }]);
  });

  it("puts the average first, then one tile per skill in the bank's order", async () => {
    serve(() => grades());
    show();
    await screen.findByText("Writing Task 1 Practice");

    expect(tiles()).toEqual([
      ["Trung bình", "78%"],
      ["Ngữ pháp", "80%"],
      ["Từ vựng", "87%"],
      ["Đọc", "70%"],
      ["Nghe", "85%"],
      ["Viết", "67%"],
    ]);
    const bars = screen.getAllByRole("progressbar", { name: /Trung bình|Đọc|Nghe/ });
    expect(bars.map((bar) => bar.getAttribute("aria-valuenow"))).toEqual([
      "78",
      "70",
      "85",
    ]);
    expect(bars[0]!.firstElementChild).toHaveClass("bg-brand");
    expect(bars[2]!.firstElementChild).toHaveClass("bg-success");
  });

  it("lists every result, newest first, each opening its result page", async () => {
    serve(() => grades());
    show();
    await screen.findByText("Writing Task 1 Practice");

    expect(rows().map((link) => link.getAttribute("href"))).toEqual(
      RESULTS.map((result) => `/attempts/${result.attemptId}/result`),
    );
    const grammar = within(row("Unit 3 · Grammar check"));
    expect(
      grammar.getByText("IELTS Foundation A · Th 6, 19 thg 9"),
    ).toBeInTheDocument();
    expect(grammar.getByText("8 / 10")).toBeInTheDocument();
    expect(
      row("Unit 3 · Grammar check").querySelector("[role=progressbar]"),
    ).toHaveAttribute("aria-valuenow", "80");
    expect(
      row("Reading · Skimming check").querySelector("[role=progressbar] > span"),
    ).toHaveClass("bg-brand");
  });

  it("shows a banded result's band, with a bar at its percentage", async () => {
    serve(() => grades());
    show();
    const writing = within(await screen.findByRole("link", { name: /Writing Task 1/ }));
    expect(writing.getByText("Band 6,0")).toBeInTheDocument();
    expect(writing.queryByText(/\/ 9/)).toBeNull();
    expect(
      row("Writing Task 1 Practice").querySelector("[role=progressbar]"),
    ).toHaveAttribute("aria-valuenow", "67");
  });

  it("says a result is being graded, with the deck's chip and no bar", async () => {
    serve(() => grades());
    show();
    await screen.findByText("Writing Task 1 Practice");
    const pending = row("Reading · TFNG Practice A");
    expect(within(pending).getByText("Chờ chấm")).toBeInTheDocument();
    expect(pending.querySelector("[role=progressbar]")).toBeNull();
  });

  it("shows no score for a withheld result, whose keys the read leaves out", async () => {
    expect(Object.keys(RESULTS[1]!)).not.toContain("score");
    serve(() => grades());
    show();
    await screen.findByText("Writing Task 1 Practice");
    const held = row("Mock test 2 · Reading");
    expect(held).toHaveTextContent(
      /^Mock test 2 · ReadingIELTS 6.5 Evening · .+Đã nộp$/,
    );
    expect(held.querySelector("[role=progressbar]")).toBeNull();
  });

  it("names no class on a result given to the student by name", async () => {
    serve(() =>
      grades({
        classes: [EVENING],
        items: [item(8, "Placement test", null, "2025-09-22T03:00:00Z", "submitted")],
        average: null,
        skills: [],
      }),
    );
    show();
    const placement = await screen.findByRole("link", { name: /Placement test/ });
    expect(within(placement).getByText("Th 2, 22 thg 9")).toBeInTheDocument();
  });
});

describe("the tiles", () => {
  it("are not drawn while no score is shown", async () => {
    serve(() =>
      grades({
        average: null,
        skills: [],
        items: [RESULTS[1], RESULTS[3]],
      }),
    );
    show();
    await screen.findByText("Mock test 2 · Reading");
    expect(tiles()).toEqual([]);
    expect(screen.queryByText("Trung bình")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("leave out a skill with no shown score, rather than showing it at 0%", async () => {
    serve(() =>
      grades({
        classes: [FOUNDATION],
        average: 82,
        skills: [
          { skill: "listening", percent: 85 },
          { skill: "grammar", percent: 80 },
        ],
        items: [RESULTS[2], RESULTS[4]],
      }),
    );
    show();
    await screen.findByText("Unit 3 · Grammar check");
    expect(tiles()).toEqual([
      ["Trung bình", "82%"],
      ["Ngữ pháp", "80%"],
      ["Nghe", "85%"],
    ]);
  });
});

describe("the classes", () => {
  it("are not tabs when every result is in one class", async () => {
    serve(() =>
      grades({ classes: [FOUNDATION], items: [RESULTS[2], RESULTS[4], RESULTS[5]] }),
    );
    show();
    await screen.findByText("Unit 3 · Grammar check");
    expect(screen.queryByRole("group", { name: "Lớp" })).toBeNull();
  });

  it("choose whose results show, and the address keeps the choice", async () => {
    const user = userEvent.setup();
    const foundation = RESULTS.filter((result) => result.class === FOUNDATION);
    serve((read) =>
      read.classId === FOUNDATION.id
        ? grades({
            average: 84,
            skills: [
              { skill: "grammar", percent: 80 },
              { skill: "vocabulary", percent: 87 },
              { skill: "listening", percent: 85 },
            ],
            items: foundation,
          })
        : grades(),
    );
    show();
    const tabs = await screen.findByRole("group", { name: "Lớp" });
    await user.click(within(tabs).getByRole("button", { name: "IELTS Foundation A" }));

    await waitFor(() => expect(rows()).toHaveLength(3));
    expect(rows().map((link) => link.textContent)).toEqual([
      expect.stringContaining("Unit 3 · Grammar check"),
      expect.stringContaining("Unit 2 · Listening: Numbers"),
      expect.stringContaining("Vocabulary check · Unit 1"),
    ]);
    expect(tiles()[0]).toEqual(["Trung bình", "84%"]);
    expect(screen.getByRole("status", { name: "address" })).toHaveTextContent(
      `/grades?class=${FOUNDATION.id}`,
    );
    expect(
      within(tabs).getByRole("button", { name: "IELTS Foundation A" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(reads.map((read) => read.classId)).toEqual([null, FOUNDATION.id]);

    await user.click(within(tabs).getByRole("button", { name: "Tất cả lớp" }));
    await waitFor(() => expect(rows()).toHaveLength(7));
    expect(screen.getByRole("status", { name: "address" })).toHaveTextContent(
      /^\/grades$/,
    );
  });

  it("opens on the class the address names", async () => {
    serve(() =>
      grades({ items: RESULTS.filter((result) => result.class === EVENING) }),
    );
    show(`/grades?class=${EVENING.id}`);
    const tabs = await screen.findByRole("group", { name: "Lớp" });
    expect(
      within(tabs).getByRole("button", { name: "IELTS 6.5 Evening" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(reads.map((read) => read.classId)).toEqual([EVENING.id]);
  });

  it("ignores a class in the address that is not an id", async () => {
    serve(() => grades());
    show("/grades?class=evening");
    await screen.findByText("Writing Task 1 Practice");
    expect(reads.map((read) => read.classId)).toEqual([null]);
  });

  it("falls back to every class when the student is no longer in the one named", async () => {
    serve((read) => (read.classId === null ? grades() : "gone"));
    show(`/grades?class=${EVENING.id}`);
    await screen.findByText("Unit 3 · Grammar check");
    expect(screen.getByRole("status", { name: "address" })).toHaveTextContent(
      /^\/grades$/,
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("more results", () => {
  it("come under the others with Load more, asked for by the cursor, while there are more", async () => {
    const user = userEvent.setup();
    const cursor = "2025-09-16T03:00:00Z";
    serve((read) =>
      read.before === null
        ? grades({ items: RESULTS.slice(0, 5), nextBefore: cursor })
        : grades({ items: RESULTS.slice(5), nextBefore: null }),
    );
    show();
    await screen.findByText("Writing Task 1 Practice");
    expect(rows()).toHaveLength(5);

    await user.click(screen.getByRole("button", { name: "Xem thêm" }));
    await waitFor(() => expect(rows()).toHaveLength(7));
    expect(reads.map((read) => read.before)).toEqual([null, cursor]);
    expect(screen.queryByRole("button", { name: "Xem thêm" })).toBeNull();
    expect(tiles()[0]).toEqual(["Trung bình", "78%"]);
  });
});

describe("the states", () => {
  it("draws the tabs, tiles and rows in their own shapes while it loads, under the heading", async () => {
    serve(() => "wait");
    show();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Điểm số");
    const status = await screen.findByRole("status", { name: "Đang tải…" });
    expect(status.querySelectorAll("[data-slot=skeleton]")).toHaveLength(
      1 + 4 * 3 + 4 * 3,
    );
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("says once that nothing has been handed in, with no tabs and no tiles", async () => {
    serve(() => grades({ classes: [], average: null, skills: [], items: [] }));
    show();
    expect(
      await screen.findByText(
        "Chưa có kết quả nào. Kết quả sẽ hiện ở đây sau khi bạn nộp bài.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says Grades could not load, keeps the heading, and reads again on retry", async () => {
    const user = userEvent.setup();
    let fail = true;
    serve(() => (fail ? "fail" : grades()));
    show();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Không tải được điểm số.");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Điểm số");

    fail = false;
    await user.click(within(alert).getByRole("button", { name: "Thử lại" }));
    await screen.findByText("Writing Task 1 Practice");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("in the shell", () => {
  it("is a root destination: the phone keeps the logo and the tabs, with Grades lit", async () => {
    viewport("phone");
    serve(() => grades());
    server.use(
      http.get(`${BASE}/app/assignments`, () =>
        contractJson("/app/assignments", "get", 200, {
          dueNow: [],
          upcoming: [],
          completed: [],
        }),
      ),
    );
    const match = matchRoutes(routesFor("student"), "/grades")!.at(-1)!;
    expect(match.route.path).toBe("grades");
    expect(match.route.handle).toBeUndefined();
    renderAt("/grades", [
      {
        element: <StudentLayout />,
        children: [{ path: "/grades", element: <GradesPage /> }],
      },
    ]);

    const tabs = within(
      await screen.findByRole("navigation", { name: "Điều hướng chính" }),
    );
    expect(tabs.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Trang chủ",
      "Lớp",
      "Điểm số",
      "Tôi",
    ]);
    expect(tabs.getByRole("link", { name: "Điểm số" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("link", { name: "Trang chủ Quizzivy" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Quay lại" })).toBeNull();
    await screen.findByText("Writing Task 1 Practice");
  });
});

describe("in English", () => {
  it("writes the deck's words", async () => {
    await setLocale("en");
    serve(() => grades());
    show("/grades", ENGLISH);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Grades");
    expect(screen.getByText("Every result, by class.")).toBeInTheDocument();
    const grammar = within(await screen.findByRole("link", { name: /Grammar check/ }));
    expect(grammar.getByText("IELTS Foundation A · Fri 19 Sep")).toBeInTheDocument();
    expect(grammar.getByText("8 / 10")).toBeInTheDocument();
    expect(within(row("Writing Task 1")).getByText("Band 6.0")).toBeInTheDocument();
    expect(within(row("TFNG")).getByText("Being graded")).toBeInTheDocument();
    expect(within(row("Mock test 2")).getByText("Submitted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All classes" })).toBeInTheDocument();
    expect(tiles()[0]).toEqual(["Average", "78%"]);
  });
});
