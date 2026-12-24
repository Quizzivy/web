import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http } from "msw";
import { matchRoutes } from "react-router";
import { routesFor } from "@/app/router";
import { setLocale } from "@/lib/i18n";
import { useAuthStore } from "@/stores/auth";
import { contractJson } from "@tests/support/contractResponse";
import { server } from "@tests/support/server";
import { viewport } from "@tests/support/viewport";
import { COURSE, refuse, showLearn, uid } from "./learnPages";
import { BASE } from "./support";

type Kind = "reading" | "video" | "listening" | "flashcards" | "test";
type State = "done" | "current" | "available" | "locked";

const lesson = (
  n: number,
  title: string,
  kind: Kind,
  long: number | null,
  state: State,
  isNew = false,
) => ({
  id: uid(`e${n}`),
  kind,
  title,
  minutes: kind === "flashcards" || kind === "test" ? null : long,
  words: kind === "flashcards" ? long : null,
  questions: kind === "test" ? long : null,
  state,
  isNew,
});

type Row = ReturnType<typeof lesson>;

const unit = (
  no: number,
  title: string,
  state: "done" | "open" | "locked",
  lessons: Row[],
  over: Record<string, unknown> = {},
) => ({
  id: uid(`d${no}`),
  no,
  title,
  state,
  lockReason: null,
  opensOn: null,
  done: lessons.filter((row) => row.state === "done").length,
  total: lessons.length,
  lessons,
  ...over,
});

const SKIMMING = unit(1, "Skimming and scanning", "done", [
  lesson(1, "What skimming is for", "reading", 8, "done"),
  lesson(2, "Unit 1 word list", "flashcards", 18, "done"),
]);
const TFNG = unit(2, "True / False / Not Given", "open", [
  lesson(3, "How TFNG questions work", "reading", 10, "done"),
  lesson(4, "Worked example", "video", 9, "current"),
  lesson(5, "Practice set A", "test", 14, "locked"),
]);
const HEADINGS = unit(
  3,
  "Matching headings",
  "locked",
  [lesson(6, "Teacher walkthrough", "listening", null, "locked")],
  { lockReason: "after_unit" },
);
const SUMMARY = unit(
  4,
  "Summary completion",
  "locked",
  [lesson(7, "Reading around a gap", "reading", 7, "locked")],
  { lockReason: "on_date", opensOn: "2026-01-05" },
);

function course(units: ReturnType<typeof unit>[], over: Record<string, unknown> = {}) {
  return {
    id: COURSE,
    title: "IELTS Reading Foundations",
    class: { id: uid("c1"), name: "IELTS 6.5 Evening" },
    teacherName: "Giàu Bùi",
    level: "b1",
    done: units.reduce((sum, part) => sum + part.done, 0),
    total: units.reduce((sum, part) => sum + part.total, 0),
    units,
    ...over,
  };
}

const serve = (units = [SKIMMING, TFNG, HEADINGS, SUMMARY]) => {
  server.use(
    http.get(`${BASE}/app/courses/${COURSE}`, () =>
      contractJson("/app/courses/{id}", "get", 200, course(units)),
    ),
  );
};

const open = () => showLearn(`/learn/courses/${COURSE}`);
const heading = (title: string) =>
  screen.findByRole("button", { name: new RegExp(`^${title}`) });
const card = async (title: string) => (await heading(title)).closest("li")!;

beforeEach(() => {
  viewport("desktop");
});
afterEach(async () => {
  useAuthStore.getState().clearSession();
  await setLocale("vi");
});

describe("a student's course", () => {
  it("says whose it is, how much is done, and leads to the lesson up next", async () => {
    serve();
    open();

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "IELTS Reading Foundations",
      }),
    ).toBeVisible();
    expect(screen.getByText("IELTS 6.5 Evening · Giàu Bùi")).toBeVisible();
    expect(screen.getByText("3 trên 7 bài")).toBeVisible();
    expect(screen.getByRole("link", { name: "Học tiếp" })).toHaveAttribute(
      "href",
      `/learn/lessons/${uid("e4")}`,
    );
    expect(
      within(screen.getByRole("main")).getByRole("link", { name: "Học tập" }),
    ).toHaveAttribute("href", "/learn");
  });

  it("says Start before the first lesson is done", async () => {
    serve([unit(1, "Skimming", "open", [lesson(1, "First", "reading", 8, "current")])]);
    open();
    expect(await screen.findByRole("link", { name: "Bắt đầu học" })).toHaveAttribute(
      "href",
      `/learn/lessons/${uid("e1")}`,
    );
  });

  it("folds the finished and the closed units, and says what each waits for", async () => {
    serve();
    open();

    expect(await heading("Skimming and scanning")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(await card("Skimming and scanning")).toHaveTextContent(
      "Chương 1 · đã học xong 2 bài",
    );
    expect(await heading("True / False / Not Given")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(await card("True / False / Not Given")).toHaveTextContent(
      "Chương 2 · đã học 1 trên 3 bài",
    );
    expect(await heading("Matching headings")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(await card("Matching headings")).toHaveTextContent(
      "Chương 3 · mở khi học xong chương 2",
    );
    expect(await card("Summary completion")).toHaveTextContent(
      "Chương 4 · mở Th 2, 5 thg 1",
    );
  });

  it("shows each lesson's kind, its length and where it stands", async () => {
    serve();
    open();
    const rows = within(await card("True / False / Not Given")).getAllByRole(
      "listitem",
    );

    expect(rows[0]).toHaveTextContent(
      /Đã học xong How TFNG questions work Bài đọc · 10 phút/,
    );
    expect(within(rows[0]!).getByRole("link")).toBeVisible();
    expect(rows[1]).toHaveTextContent(/Worked example Video · 9 phút Tiếp theo/);
    expect(rows[2]).toHaveTextContent(
      /Chưa mở Practice set A Bài kiểm tra · 14 câu· mở khi học xong bài trước/,
    );
    expect(within(rows[2]!).queryByRole("link")).not.toBeInTheDocument();
    expect(within(rows[2]!).queryByRole("button")).not.toBeInTheDocument();
  });

  it("unfolds a closed unit to its lessons, all closed and with no reason of their own", async () => {
    serve();
    open();
    await userEvent.click(await heading("Matching headings"));

    const row = within(await card("Matching headings")).getByRole("listitem");
    expect(row).toHaveTextContent(/^Chưa mở Teacher walkthrough Bài nghe$/);
    expect(within(row).queryByRole("link")).not.toBeInTheDocument();
  });

  it("marks a lesson added to a unit the student had finished", async () => {
    serve([
      unit(1, "Skimming and scanning", "open", [
        lesson(1, "What skimming is for", "reading", 8, "done"),
        lesson(8, "Skimming a graph", "video", 5, "available", true),
      ]),
      TFNG,
    ]);
    open();

    const added = await card("Skimming and scanning");
    expect(added).toHaveTextContent("Chương 1 · đã học 1 trên 2 bài, có 1 bài mới");
    expect(
      within(added).getByRole("link", { name: /Skimming a graph .*Mới$/ }),
    ).toHaveAttribute("href", `/learn/lessons/${uid("e8")}`);
    expect(screen.getByRole("link", { name: "Học tiếp" })).toHaveAttribute(
      "href",
      `/learn/lessons/${uid("e4")}`,
    );
  });

  it("says a finished course stays open, and has no button to go on", async () => {
    serve([SKIMMING]);
    open();
    expect(
      await screen.findByText(
        "Bạn đã học xong khoá học này. Mọi bài vẫn mở để xem lại.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: "Học tiếp" })).not.toBeInTheDocument();
  });

  it("has no button while what is left waits for its day", async () => {
    serve([SKIMMING, SUMMARY]);
    open();
    await heading("Summary completion");
    expect(screen.queryByRole("link", { name: "Học tiếp" })).not.toBeInTheDocument();
    expect(screen.queryByText(/học xong khoá học này/)).not.toBeInTheDocument();
  });

  it("goes back to Learn from the phone's bar", async () => {
    viewport("phone");
    serve();
    open();
    await screen.findByRole("heading", { level: 1 });
    const bar = screen.getByRole("banner");
    expect(within(bar).getByText("Khoá học")).toBeVisible();
    expect(within(bar).getByRole("link", { name: "Quay lại" })).toHaveAttribute(
      "href",
      "/learn",
    );
    expect(
      within(screen.getByRole("main")).queryByRole("link", { name: "Học tập" }),
    ).not.toBeInTheDocument();
  });

  it("says it is loading", () => {
    server.use(
      http.get(`${BASE}/app/courses/${COURSE}`, async () => {
        await delay("infinite");
      }),
    );
    open();
    expect(screen.getByRole("status", { name: "Đang tải…" })).toBeVisible();
  });

  it("offers another try when it does not load", async () => {
    let failing = true;
    server.use(
      http.get(`${BASE}/app/courses/${COURSE}`, () =>
        failing
          ? refuse(500, "INTERNAL")
          : contractJson("/app/courses/{id}", "get", 200, course([SKIMMING])),
      ),
    );
    open();
    expect(await screen.findByText("Không tải được khoá học")).toBeVisible();
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await heading("Skimming and scanning")).toBeVisible();
  });

  it("says it was not found when the course is not the student's", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.get(`${BASE}/app/courses/${COURSE}`, () => refuse(404, "NOT_FOUND")),
    );
    open();
    expect(
      await screen.findByRole("heading", { name: "Không tìm thấy khoá học này" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Về Học tập" })).toHaveAttribute(
      "href",
      "/learn",
    );
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull();
  });

  it("reads the same in English", async () => {
    serve();
    open();
    await heading("Skimming and scanning");
    await act(() => setLocale("en"));
    expect(await card("Skimming and scanning")).toHaveTextContent(
      "Unit 1 · all 2 lessons done",
    );
    expect(await card("Summary completion")).toHaveTextContent(
      "Unit 4 · opens Mon 5 Jan",
    );
  });
});

describe("the course's and the lesson's addresses", () => {
  it.each([
    [`/learn/courses/${COURSE}`, "student.course.title"],
    [`/learn/lessons/${uid("e1")}`, "student.lesson.title"],
  ])("%s is a detail page of Learn", (path, titleKey) => {
    const match = matchRoutes(routesFor("student"), path)!.at(-1)!;
    expect(match.route.handle).toEqual({ detail: { titleKey, back: "/learn" } });
  });
});
