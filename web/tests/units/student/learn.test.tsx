import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { matchRoutes } from "react-router";
import { routesFor } from "@/app/router";
import LearnPage from "@/features/learn/pages/LearnPage";
import { setLocale } from "@/lib/i18n";
import { useAuthStore } from "@/stores/auth";
import { contractJson } from "@tests/support/contractResponse";
import { server } from "@tests/support/server";
import { viewport } from "@tests/support/viewport";
import { BASE, STUDENT, renderAt } from "./support";

const flags = vi.hoisted(() => ({
  notifications: false,
  messages: false,
  schedule: true,
  grades: true,
  learn: true,
}));
vi.mock("@/app/modules", () => ({ modules: flags }));

/** The page's now: Thursday 25 September 2025, 20:15 in Ho Chi Minh City. */
const NOW = new Date("2025-09-25T13:15:00Z");

const id = (tail: string) => `018f0000-0000-7000-8000-${tail.padStart(12, "0")}`;
const FOUNDATION = { id: id("c1"), name: "IELTS Foundation A" };
const EVENING = { id: id("c2"), name: "IELTS 6.5 Evening" };

const list = (
  n: number,
  name: string,
  known: number,
  words: number,
  due: number,
  cls = FOUNDATION,
) => ({ id: id(`a${n}`), name, class: cls, known, words, due });

const LISTS = [
  list(1, "Environment", 15, 28, 8),
  list(2, "Phrasal verbs with get", 6, 20, 0),
  list(3, "Travel & transport", 32, 32, 0, EVENING),
];

/** week is Monday 22 to Sunday 28 September, its first `days` practised. */
const week = (days: number) =>
  Array.from({ length: 7 }, (_, i) => ({
    date: `2025-09-${22 + i}`,
    practised: i < days,
  }));

const NONE = { total: 0, review: 0, new: 0 };

function home(over: Record<string, unknown> = {}) {
  return {
    dueToday: { total: 12, review: 7, new: 5 },
    minutes: 4,
    nextDue: null,
    lists: LISTS,
    streak: { current: 4, week: week(3) },
    ...over,
  };
}

const course = (n: number, title: string, over: Record<string, unknown> = {}) => ({
  id: id(`b${n}`),
  title,
  class: EVENING,
  level: "b1",
  done: 4,
  total: 19,
  upNext: {
    lessonId: id(`e${n}`),
    lessonTitle: "What TFNG asks",
    unitNo: 2,
    unitTitle: "True / False / Not Given",
    lessonNo: 1,
    lessonsInUnit: 4,
  },
  ...over,
});

const READING = course(1, "IELTS Reading Foundations");
const FINISHED = course(2, "Pronunciation", {
  level: null,
  done: 12,
  total: 12,
  upNext: null,
});

type Answer = Record<string, unknown> | "wait" | "fail";

async function answer(path: "/app/flashcards" | "/app/courses", body: Answer) {
  if (body === "wait") await delay("infinite");
  if (body === "fail")
    return HttpResponse.json(
      { error: { code: "INTERNAL", message: "boom", requestId: "req-1" } },
      { status: 500 },
    );
  return contractJson(path, "get", 200, body);
}

/** serve answers both reads of the page, and counts them. */
function serve(
  flashcards: () => Answer,
  courses: () => Answer = () => ({ items: [READING] }),
) {
  const reads = { flashcards: 0, courses: 0 };
  server.use(
    http.get(`${BASE}/app/flashcards`, () => {
      reads.flashcards += 1;
      return answer("/app/flashcards", flashcards());
    }),
    http.get(`${BASE}/app/courses`, () => {
      reads.courses += 1;
      return answer("/app/courses", courses());
    }),
  );
  return reads;
}

const show = (user: Parameters<typeof renderAt>[3] = STUDENT) =>
  renderAt("/learn", [{ path: "/learn", element: <LearnPage /> }], undefined, user);

const card = (heading: string) =>
  screen.getByRole("heading", { name: heading }).closest("section")!;

beforeEach(() => {
  viewport("desktop");
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(NOW);
});
afterEach(async () => {
  vi.useRealTimers();
  useAuthStore.getState().clearSession();
  await setLocale("vi");
});

describe("Learn", () => {
  it("shows today's words, then the courses, then the word lists", async () => {
    serve(() => home());
    show();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Học tập");
    await screen.findByText("12 từ cần ôn hôm nay");
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent),
    ).toEqual(["12 từ cần ôn hôm nay", "Khoá học", "Danh sách từ"]);
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it.each([
    [{ total: 12, review: 7, new: 5 }, "7 từ ôn lại · 5 từ mới · khoảng 4 phút"],
    [{ total: 5, review: 0, new: 5 }, "5 từ mới · khoảng 4 phút"],
    [{ total: 7, review: 7, new: 0 }, "7 từ ôn lại · khoảng 4 phút"],
  ])("says what today's words are made of, %o", async (dueToday, line) => {
    serve(() => home({ dueToday }));
    show();

    expect(await screen.findByText(line)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bắt đầu ôn" })).toHaveAttribute(
      "href",
      "/learn/flashcards",
    );
  });

  it.each([
    ["2025-09-26", "Lần ôn tới: ngày mai, 9 từ."],
    ["2025-09-28", "Lần ôn tới: Chủ nhật, 9 từ."],
    ["2025-10-09", "Lần ôn tới: 9 thg 10, 9 từ."],
  ])("says when the next words come once today's are done, %s", async (on, line) => {
    serve(() => home({ dueToday: NONE, minutes: 0, nextDue: { on, count: 9 } }));
    show();

    expect(
      await screen.findByRole("heading", { name: "Hôm nay bạn đã ôn xong" }),
    ).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^${line}$`, "i"))).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Bắt đầu ôn" })).not.toBeInTheDocument();
  });

  it("names the week by its days practised, and outlines today until then", async () => {
    serve(() => home());
    show();

    const strip = await screen.findByRole("img", { name: "Tuần này bạn đã ôn 3 ngày" });
    expect(strip).toHaveTextContent("T2T3T4T5T6T7CN");
    expect(strip.querySelectorAll("[data-practised]")).toHaveLength(3);
    expect(strip.querySelector("[data-today]")).toHaveTextContent("T5");
    expect(strip.querySelector("[data-today]")).not.toHaveAttribute("data-practised");
    expect(screen.getByText("Bạn đã ôn 4 ngày liền.")).toBeInTheDocument();
  });

  it("says one word makes a day when there is no streak", async () => {
    serve(() => home({ streak: { current: 0, week: week(0) } }));
    show();

    expect(await screen.findByText("Ôn một từ là tính một ngày.")).toBeInTheDocument();
  });

  it("sends Continue to the lesson up next, and the title to the course", async () => {
    serve(() => home());
    show();

    const courses = within(await screen.findByRole("region", { name: "Khoá học" }));
    expect(courses.getByText("IELTS 6.5 Evening · B1")).toBeInTheDocument();
    expect(
      courses.getByText("Chương 2 · True / False / Not Given · bài 1 trên 4"),
    ).toBeInTheDocument();
    expect(courses.getByText("4 trên 19 bài")).toBeInTheDocument();
    expect(courses.getByRole("link", { name: "Học tiếp" })).toHaveAttribute(
      "href",
      `/learn/lessons/${id("e1")}`,
    );
    expect(
      courses.getByRole("link", { name: "IELTS Reading Foundations" }),
    ).toHaveAttribute("href", `/learn/courses/${READING.id}`);
  });

  it("sends Continue to the course when no lesson is open yet", async () => {
    serve(
      () => home(),
      () => ({ items: [course(1, "Waiting", { upNext: null })] }),
    );
    show();

    expect(await screen.findByRole("link", { name: "Học tiếp" })).toHaveAttribute(
      "href",
      `/learn/courses/${READING.id}`,
    );
  });

  it("folds the finished courses into one row", async () => {
    serve(
      () => home(),
      () => ({ items: [FINISHED, READING] }),
    );
    show();

    const row = await screen.findByRole("button", { name: "Đã học xong · 1 khoá học" });
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("link", { name: /Pronunciation/ }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Học tiếp" })).toHaveLength(1);

    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(row);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: /Pronunciation/ })).toHaveAttribute(
      "href",
      `/learn/courses/${FINISHED.id}`,
    );
  });

  it("starts a session from a list with words due, and only from one", async () => {
    serve(() => home());
    show();

    const lists = within(await screen.findByRole("region", { name: "Danh sách từ" }));
    const rows = lists.getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Environment IELTS Foundation A 15 trên 28 từ đã thuộc 8 từ",
      "Phrasal verbs with get IELTS Foundation A 6 trên 20 từ đã thuộc Chưa đến hạn",
      "Travel & transport IELTS 6.5 Evening 32 trên 32 từ đã thuộc Đã thuộc hết",
    ]);
    expect(lists.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(
      [`/learn/flashcards?list=${LISTS[0]!.id}`],
    );
  });

  it("leaves out a part the student has nothing in", async () => {
    serve(() => home({ lists: [], dueToday: NONE, minutes: 0 }));
    show();

    await screen.findByRole("region", { name: "Khoá học" });
    expect(
      screen.queryByRole("region", { name: "Danh sách từ" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Hôm nay bạn đã ôn xong")).not.toBeInTheDocument();
  });

  it("says who adds courses and lists when there are neither", async () => {
    serve(
      () => home({ lists: [], dueToday: NONE, minutes: 0 }),
      () => ({ items: [] }),
    );
    show();

    expect(await screen.findByText("Chưa có gì để học")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Khoá học và danh sách từ sẽ hiện ở đây khi giáo viên giao cho lớp của bạn.",
      ),
    ).toBeInTheDocument();
  });

  it("waits with the heading in place", async () => {
    serve(() => "wait");
    show();

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("reads again only what failed", async () => {
    let down = true;
    const reads = serve(() => (down ? "fail" : home()));
    show();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Không tải được trang Học tập");
    down = false;
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(within(alert).getByRole("button", { name: "Thử lại" }));

    expect(await screen.findByText("12 từ cần ôn hôm nay")).toBeInTheDocument();
    expect(reads).toEqual({ flashcards: 2, courses: 1 });
  });

  it("reads both again when the window regains focus", async () => {
    const reads = serve(() => home());
    show();
    await screen.findByText("12 từ cần ôn hôm nay");

    window.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(reads).toEqual({ flashcards: 2, courses: 2 }));
  });

  it("speaks English", async () => {
    await setLocale("en");
    serve(() =>
      home({
        dueToday: { total: 1, review: 1, new: 0 },
        minutes: 1,
        streak: { current: 1, week: week(1) },
      }),
    );
    show({ ...STUDENT, locale: "en" as const });

    const today = await waitFor(() => card("1 word to review today"));
    expect(today).toHaveTextContent("1 to review · about 1 min");
    expect(today).toHaveTextContent("You have practised 1 day in a row.");
    expect(
      screen.getByText("Unit 2 · True / False / Not Given · lesson 1 of 4"),
    ).toBeInTheDocument();
  });

  it("is a page of the student's host, and of no other", () => {
    const at = (surface: Parameters<typeof routesFor>[0]) =>
      matchRoutes(routesFor(surface), "/learn")?.at(-1)?.route.path;
    expect(at("student")).toBe("learn");
    expect(at("staff")).not.toBe("learn");
  });
});
