import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import i18n from "i18next";
import { useAuthStore } from "@/stores/auth";
import { band } from "@/features/gradebook/bands";
import { cellTip } from "@/features/gradebook/cells";
import { gradebookPath } from "@/features/gradebook/paths";
import { teacherUser } from "@tests/support/fixtures";
import { server } from "@tests/support/server";
import { contractJson } from "@tests/support/contractResponse";
import { detailAssignment } from "@tests/support/assignmentDetail";
import { viewport } from "@tests/support/viewport";
import {
  AUTUMN,
  BASE,
  CLASSES,
  COLUMNS,
  TERMS,
  attemptId,
  gradebook,
  serveGradebook,
  studentId,
  type GradebookCell,
} from "./support";
import { renderGradebook } from "./render";
import "@/lib/i18n";

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const t = i18n.t.bind(i18n);

const table = () => screen.findByRole("table", { name: "Điểm của lớp" });

async function rowOf(name: string) {
  const grid = await table();
  const header = within(grid).getByRole("rowheader", { name });
  const row = header.closest("tr");
  if (row === null) throw new Error(`no row for ${name}`);
  return row;
}

const graded = (percent: number, over: Partial<GradebookCell> = {}): GradebookCell => ({
  assignmentId: COLUMNS[0]!.assignmentId,
  state: "graded",
  percent,
  score: 23,
  max: 30,
  attemptId: attemptId(0, 0),
  submittedAt: "2026-09-15T03:00:00Z",
  awaitingGrading: false,
  ...over,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-09-24T13:15:00Z"));
  useAuthStore.getState().setSession("token", teacherUser);
  viewport("desktop");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the gradebook's bands (R9: the web's, not the server's)", () => {
  it.each([
    [59.9, "low"],
    [60, "plain"],
    [79.9, "plain"],
    [80, "good"],
  ] as const)("draws %s as %s", (percent, expected) => {
    expect(band(percent)).toBe(expected);
  });

  it("paints the chips by band, and keeps the value in the text so colour is not the only signal", async () => {
    serveGradebook(() =>
      gradebook({
        columns: COLUMNS.slice(0, 4),
        items: [
          {
            student: { id: studentId(0), name: "Trần Minh Anh" },
            cells: [59.9, 60, 79.9, 80].map((percent, column) =>
              graded(percent, {
                assignmentId: COLUMNS[column]!.assignmentId,
                attemptId: attemptId(0, column),
              }),
            ),
            final: 70,
          },
        ],
        total: 1,
      }),
    );
    renderGradebook();
    const row = await rowOf("Trần Minh Anh");
    const chip = (text: string) => within(row).getByText(text);
    expect(chip("59,9%")).toHaveClass("bg-danger-soft", "text-danger-ink");
    expect(chip("60%")).not.toHaveClass("bg-danger-soft", "bg-success-soft");
    expect(chip("79,9%")).not.toHaveClass("bg-danger-soft", "bg-success-soft");
    expect(chip("80%")).toHaveClass("bg-success-soft", "text-success-ink");
  });
});

describe("the gradebook's tooltips", () => {
  it("say the score, the maximum and the day, and that a later attempt waits", () => {
    expect(cellTip(graded(76.7), t, "vi")).toBe("23 / 30 · nộp 15/09");
    expect(cellTip(graded(76.7, { awaitingGrading: true }), t, "vi")).toBe(
      "23 / 30 · nộp 15/09 · 1 lượt đang chờ chấm",
    );
    expect(cellTip(graded(76.7), i18n.getFixedT("en"), "en")).toBe(
      "23 / 30 · submitted 15 Sep",
    );
  });

  it("say a pending cell waits for grading, and a missing one was not handed in", async () => {
    serveGradebook();
    const { user } = renderGradebook();
    const row = await rowOf("Phạm Thu Hà");
    const missing = within(row).getAllByLabelText("—, Chưa nộp")[0]!;
    expect(missing).toHaveClass("border-dashed");
    await user.hover(missing);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Chưa nộp");

    const nam = await rowOf("Lê Hoàng Nam");
    expect(within(nam).getByRole("link", { name: "Chờ chấm" })).toHaveClass(
      "bg-warning-soft",
    );
    expect(
      within(nam).getByRole("link", { name: "78%, 23,4 / 30 · nộp 15/09" }),
    ).toBeVisible();
  });
});

describe("the gradebook page (T-R9.7)", () => {
  it("draws the deck's heading, table, Final column and legend", async () => {
    const queries = serveGradebook();
    renderGradebook();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Sổ điểm" }),
    ).toBeVisible();
    expect(
      await screen.findByText(
        "Thu 2026 · điểm tổng kết gồm bài kiểm tra 60%, bài tập 40%.",
      ),
    ).toBeVisible();
    const grid = await table();
    expect(
      within(grid)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual([
      "Học viên",
      "Unit 1 QuizBài kiểm tra · 10%",
      "Unit 2 ListeningBài kiểm tra · 10%",
      "Vocab: TravelBài tập · 20%",
      "Reading MockBài kiểm tra · 25%",
      "Writing T1Bài kiểm tra · 15%",
      "Grammar: PPBài tập · 20%",
      "Tổng kết",
    ]);
    expect(within(grid).getByRole("columnheader", { name: "Tổng kết" })).toHaveClass(
      "border-l",
      "font-semibold",
    );
    const finals = within(grid)
      .getAllByRole("row")
      .slice(1)
      .map((row) => row.lastElementChild?.textContent);
    expect(finals).toEqual(["80%", "73%", "77,5%", "59%"]);
    expect(
      within(screen.getByRole("list", { name: "Chú thích" }))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Từ 80% trở lên", "Dưới 60%", "Chờ chấm", "Chưa nộp"]);
    expect(screen.getByText("1–4 trên 4 học viên")).toBeVisible();
    expect(queries[0]?.get("limit")).toBe("25");
    expect(queries[0]?.has("classId")).toBe(false);
    expect(queries[0]?.has("termId")).toBe(false);
  });

  it("lets a long column title wrap, as the deck's does, and keeps its share on one line", async () => {
    serveGradebook();
    renderGradebook();
    const grid = await table();
    const title = within(grid).getByText("Vocab: Travel");
    const share = title.nextElementSibling;
    expect(share).toHaveTextContent("Bài tập · 20%");
    // A title like "Present Perfect vs Past Simple" held on one line pushed
    // the Final column out of the card at 1280 and 1440 (T-R9.13).
    expect(title).not.toHaveClass("whitespace-nowrap");
    expect(share).toHaveClass("whitespace-nowrap");
  });

  it("writes a Final the server leaves null as a dash", async () => {
    serveGradebook(() => {
      const data = gradebook();
      return { ...data, items: data.items.map((row) => ({ ...row, final: null })) };
    });
    renderGradebook();
    const row = await rowOf("Trần Minh Anh");
    expect(row.lastElementChild).toHaveTextContent("—");
  });

  it("opens a graded or pending cell's attempt on the assignment's Students tab, and a missing cell nowhere", async () => {
    serveGradebook();
    const { user, router } = renderGradebook();
    const anh = await rowOf("Trần Minh Anh");
    await user.click(within(anh).getByRole("link", { name: /^92%/ }));
    expect(router.state.location.pathname).toBe(
      `/teacher/assignments/${COLUMNS[0]!.assignmentId}`,
    );
    expect(router.state.location.search).toBe(
      `?tab=students&attempt=${attemptId(0, 0)}`,
    );

    await router.navigate("/teacher/gradebook");
    const ha = await rowOf("Phạm Thu Hà");
    expect(within(ha).getAllByLabelText("—, Chưa nộp")[0]!.tagName).toBe("SPAN");
  });

  it("lists the terms in a menu, newest first with the current one marked, and reads another", async () => {
    const queries = serveGradebook((query) =>
      query.get("termId") === TERMS[2]!.id
        ? gradebook({
            term: { ...TERMS[2]!, startsOn: "2026-05-01", endsOn: "2026-08-31" },
          })
        : gradebook(),
    );
    const { user, router } = renderGradebook();
    const button = await screen.findByRole("button", { name: "Học kỳ: Thu 2026" });
    await user.click(button);
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("Học kỳ")).toBeVisible();
    const items = within(menu).getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent)).toEqual([
      "Xuân 2027",
      "Thu 2026Đang diễn ra",
      "Hè 2026",
      "Tất cả học kỳ",
    ]);
    expect(items[1]).toHaveAttribute("aria-checked", "true");

    await user.click(items[2]!);
    expect(
      await screen.findByRole("button", { name: "Học kỳ: Hè 2026" }),
    ).toBeVisible();
    expect(router.state.location.search).toBe(`?term=${TERMS[2]!.id}`);
    expect(queries.at(-1)?.get("termId")).toBe(TERMS[2]!.id);
  });

  it("offers no term menu and says All terms when the centre has set no term", async () => {
    serveGradebook(() => gradebook({ term: null, terms: [] }));
    renderGradebook();
    expect(
      await screen.findByText(
        "Tất cả học kỳ · điểm tổng kết gồm bài kiểm tra 60%, bài tập 40%.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Học kỳ/ })).toBeNull();
  });

  it("names its one class with nothing to press (Quizzivy/web#208)", async () => {
    serveGradebook(() => gradebook({ classes: [CLASSES[0]!] }));
    renderGradebook();
    await table();
    expect(screen.getByText(CLASSES[0]!.name)).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Lớp: / })).toBeNull();
    expect(screen.queryByRole("group", { name: "Lớp" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Lớp" })).toBeNull();
  });

  it("picks the class from one button with the whole name, and reads the class picked", async () => {
    const queries = serveGradebook((query) =>
      gradebook({
        class: {
          ...(CLASSES.find((klass) => klass.id === query.get("classId")) ??
            CLASSES[0]!),
          archived: false,
        },
      }),
    );
    const { user, router } = renderGradebook();
    const picker = await screen.findByRole("button", {
      name: `Lớp: ${CLASSES[0]!.name}`,
    });
    expect(screen.queryByRole("group", { name: "Lớp" })).toBeNull();
    await user.click(picker);
    const list = screen.getByRole("listbox", { name: "Lớp" });
    expect(within(list).getAllByRole("option")).toHaveLength(CLASSES.length);
    await user.click(within(list).getByRole("option", { name: CLASSES[2]!.name }));
    await waitFor(() => expect(queries.at(-1)?.get("classId")).toBe(CLASSES[2]!.id));
    expect(router.state.location.search).toBe(`?class=${CLASSES[2]!.id}`);
    expect(
      await screen.findByRole("button", { name: `Lớp: ${CLASSES[2]!.name}` }),
    ).toBeVisible();
  });

  it("keeps the same button on a phone", async () => {
    viewport("phone");
    serveGradebook();
    renderGradebook();
    expect(
      await screen.findByRole("button", { name: `Lớp: ${CLASSES[0]!.name}` }),
    ).toBeVisible();
    expect(screen.queryByRole("group", { name: "Lớp" })).toBeNull();
  });

  it("searches the list from eight classes", async () => {
    const more = ["Kids Movers", "IELTS 7.0", "Giao tiếp tối thứ 6", "TOEIC 450"].map(
      (name, index) => ({ id: `018f0000-0000-7000-8000-0000000000d${index}`, name }),
    );
    serveGradebook(() => gradebook({ classes: [...CLASSES, ...more] }));
    const { user } = renderGradebook();
    await user.click(
      await screen.findByRole("button", { name: `Lớp: ${CLASSES[0]!.name}` }),
    );
    const search = screen.getByPlaceholderText("Tìm lớp");
    expect(search).toHaveFocus();
    await user.keyboard("ielts");
    expect(
      within(screen.getByRole("listbox", { name: "Lớp" }))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["IELTS 6.5 Evening", "IELTS Foundation A", "IELTS 7.0"]);
  });

  it("names an archived class opened by its address, and lists it last", async () => {
    const archived = {
      id: "018f0000-0000-7000-8000-0000000000a9",
      name: "IELTS 6.0 Hè 2026",
    };
    serveGradebook(() => gradebook({ class: { ...archived, archived: true } }));
    const { user } = renderGradebook(`?class=${archived.id}`);
    const picker = await screen.findByRole("button", {
      name: `Lớp: ${archived.name}, Đã lưu trữ`,
    });
    await user.click(picker);
    const options = within(screen.getByRole("listbox", { name: "Lớp" })).getAllByRole(
      "option",
    );
    expect(options).toHaveLength(CLASSES.length + 1);
    expect(options.at(-1)).toHaveAccessibleName(`${archived.name}, Đã lưu trữ`);
    expect(options.at(-1)).toHaveAttribute("aria-selected", "true");
  });

  it("opens a column's Gradebook dialog from its header, and reads the gradebook again after the save", async () => {
    const queries = serveGradebook();
    const column = COLUMNS[3]!;
    const assignment = detailAssignment({
      id: column.assignmentId,
      gradebook: { category: "test", weight: 25 },
    });
    const patches: unknown[] = [];
    server.use(
      http.get(`${BASE}/teacher/assignments/${column.assignmentId}`, () =>
        contractJson("/teacher/assignments/{id}", "get", 200, assignment),
      ),
      http.patch(
        `${BASE}/teacher/assignments/${column.assignmentId}`,
        async ({ request }) => {
          const body = (await request.json()) as {
            gradebook: typeof assignment.gradebook;
          };
          patches.push(body.gradebook);
          return contractJson("/teacher/assignments/{id}", "patch", 200, {
            ...assignment,
            gradebook: body.gradebook,
          });
        },
      ),
    );
    const { user } = renderGradebook();
    await table();
    const before = queries.length;
    await user.click(
      screen.getByRole("button", { name: /Sửa cách tính của Reading Mock$/ }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Sửa Sổ điểm" });
    expect(within(dialog).getByText("Reading Mock")).toBeVisible();
    const weight = within(dialog).getByRole("spinbutton", { name: "Trọng số" });
    expect(weight).toHaveAttribute("aria-valuenow", "25");
    await user.click(within(dialog).getByRole("button", { name: "Bài tập" }));
    await user.click(within(dialog).getByRole("button", { name: "Lưu thay đổi" }));

    await waitFor(() =>
      expect(patches).toEqual([{ category: "homework", weight: 25 }]),
    );
    expect(await screen.findByText("Đã lưu Sổ điểm.")).toBeVisible();
    await waitFor(() => expect(queries.length).toBeGreaterThan(before));
  });

  it("makes no header a button for a role that cannot change assignments", async () => {
    useAuthStore.getState().setSession("token", {
      ...teacherUser,
      permissions: teacherUser.permissions.filter(
        (key) => key !== "teaching.assignments.write",
      ),
    });
    serveGradebook();
    renderGradebook();
    await table();
    expect(screen.queryByRole("button", { name: /Sửa cách tính/ })).toBeNull();
  });

  it("tints and scrolls to the row of ?student=, on the page that holds it", async () => {
    const scrolled = vi.fn();
    Object.assign(HTMLElement.prototype, { scrollIntoView: scrolled });
    const queries = serveGradebook((query) => {
      if (query.get("limit") === "100") {
        const data = gradebook();
        const filler = Array.from({ length: 30 }, (_, index) => ({
          ...data.items[0]!,
          student: {
            id: `018f0000-0000-7000-8000-${String(900 + index).padStart(12, "0")}`,
            name: `Học viên ${index}`,
          },
        }));
        return { ...data, items: [...filler, ...data.items], pageSize: 100, total: 34 };
      }
      return gradebook({ page: Number(query.get("page") ?? 1), total: 34 });
    });
    const { router } = renderGradebook(
      `?class=${CLASSES[0]!.id}&student=${studentId(1)}`,
    );
    const row = await rowOf("Lê Hoàng Nam");
    expect(row).toHaveAttribute("aria-current", "true");
    expect(row).toHaveClass("bg-brand-soft");
    expect(router.state.location.search).toContain("page=2");
    expect(
      queries.filter((query) => query.get("limit") === "25").map((q) => q.get("page")),
    ).toEqual(["2"]);
    expect(scrolled).toHaveBeenCalled();
    expect(gradebookPath(CLASSES[0]!.id, studentId(1))).toBe(
      `/teacher/gradebook?class=${CLASSES[0]!.id}&student=${studentId(1)}`,
    );
  });

  it("asks a teacher with no class to create one", async () => {
    serveGradebook(() =>
      gradebook({ classes: [], class: null, columns: [], items: [], total: 0 }),
    );
    renderGradebook();
    expect(await screen.findByText("Tạo lớp để xem điểm.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Lớp mới" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Xuất" })).toBeNull();
  });

  it("says nothing is assigned in the term, offers Assign test for the class, and keeps the class and term controls", async () => {
    serveGradebook(() => gradebook({ columns: [], items: [], total: 0 }));
    const { user, router } = renderGradebook();
    expect(
      await screen.findByText("Chưa giao bài nào cho lớp này trong Thu 2026."),
    ).toBeVisible();
    expect(screen.getByText("Thu 2026", { selector: "p" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Học kỳ: Thu 2026" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: `Lớp: ${CLASSES[0]!.name}` }),
    ).toBeVisible();
    await user.click(screen.getByRole("link", { name: "Giao bài" }));
    expect(router.state.location.pathname).toBe("/teacher/assignments/new");
    expect(router.state.location.search).toBe(`?class=${CLASSES[0]!.id}`);
  });

  it("says when it cannot load, and tries again", async () => {
    let fail = true;
    server.use(
      http.get(`${BASE}/teacher/gradebook`, () =>
        fail
          ? HttpResponse.json(
              { error: { code: "INTERNAL", message: "Lỗi.", requestId: "r-1" } },
              { status: 500 },
            )
          : contractJson("/teacher/gradebook", "get", 200, gradebook()),
      ),
    );
    const { user } = renderGradebook();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không tải được sổ điểm.",
    );
    expect(screen.getByRole("heading", { level: 1, name: "Sổ điểm" })).toBeVisible();
    fail = false;
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await table()).toBeVisible();
  });

  it("draws a skeleton table while it loads", async () => {
    server.use(
      http.get(`${BASE}/teacher/gradebook`, () => new Promise<never>(() => {})),
    );
    renderGradebook();
    const status = await screen.findByRole("status", { name: "Đang tải…" });
    expect(within(status).getAllByRole("row")).toHaveLength(7);
    expect(within(status).getByText("Đang tải…")).toBeVisible();
  });

  it("asks for nothing on a timer", async () => {
    const queries = serveGradebook();
    renderGradebook();
    await table();
    const count = queries.length;
    vi.setSystemTime(new Date("2026-09-24T14:15:00Z"));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(queries).toHaveLength(count);
  });
});

describe("the gradebook's Export dialog", () => {
  /** served answers every export, under `filename` unless it is null. */
  function served(filename: string | null = "gradebook-all-thu-2026.xlsx") {
    const requests: { query: URLSearchParams; auth: string | null }[] = [];
    server.use(
      http.get(`${BASE}/teacher/gradebook/export`, ({ request }) => {
        requests.push({
          query: new URL(request.url).searchParams,
          auth: request.headers.get("Authorization"),
        });
        const headers: Record<string, string> = {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        };
        if (filename !== null)
          headers["Content-Disposition"] = `attachment; filename="${filename}"`;
        return new HttpResponse("x", { headers });
      }),
    );
    return requests;
  }

  it("downloads through the API client with the bearer token, and the toast names the file saved", async () => {
    serveGradebook();
    const requests = served();
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:gb"),
      revokeObjectURL: vi.fn(),
    });
    const clicked = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const { user } = renderGradebook();
    await table();
    await user.click(screen.getByRole("button", { name: "Xuất" }));
    const dialog = await screen.findByRole("dialog", { name: "Xuất sổ điểm" });
    const comments = within(dialog).getByRole("switch", {
      name: "Kèm nhận xét của giáo viên",
    });
    expect(comments).not.toBeChecked();
    await user.click(within(dialog).getByRole("button", { name: "Excel" }));
    await user.click(within(dialog).getByRole("button", { name: "Tất cả lớp" }));
    await user.click(comments);
    await user.click(within(dialog).getByRole("button", { name: "Xuất" }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]!.auth).toBe("Bearer token");
    expect(Object.fromEntries(requests[0]!.query)).toEqual({
      format: "xlsx",
      scope: "all",
      termId: AUTUMN.id,
      comments: "true",
    });
    expect(
      await screen.findByText("Đã xuất gradebook-all-thu-2026.xlsx"),
    ).toBeVisible();
    expect((clicked.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      "gradebook-all-thu-2026.xlsx",
    );
    expect((clicked.mock.contexts[0] as HTMLAnchorElement).href).not.toContain("token");
    clicked.mockRestore();
  });

  it("exports this class as CSV by default, named gradebook.csv when the server gives no name", async () => {
    serveGradebook();
    const requests = served(null);
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:gb"),
      revokeObjectURL: vi.fn(),
    });
    const clicked = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const { user } = renderGradebook();
    await table();
    await user.click(screen.getByRole("button", { name: "Xuất" }));
    const dialog = await screen.findByRole("dialog", { name: "Xuất sổ điểm" });
    await user.click(within(dialog).getByRole("button", { name: "Xuất" }));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(Object.fromEntries(requests[0]!.query)).toEqual({
      format: "csv",
      scope: "class",
      classId: CLASSES[0]!.id,
      termId: AUTUMN.id,
    });
    expect(await screen.findByText("Đã xuất gradebook.csv")).toBeVisible();
    expect((clicked.mock.contexts[0] as HTMLAnchorElement).download).toBe(
      "gradebook.csv",
    );
    clicked.mockRestore();
  });

  it("reads every term at once from All terms, and exports them the same way", async () => {
    const queries = serveGradebook((query) =>
      query.get("allTerms") === "true" ? gradebook({ term: null }) : gradebook(),
    );
    const requests = served();
    Object.assign(URL, {
      createObjectURL: vi.fn(() => "blob:gb"),
      revokeObjectURL: vi.fn(),
    });
    const clicked = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    const { user, router } = renderGradebook();
    await user.click(await screen.findByRole("button", { name: "Học kỳ: Thu 2026" }));
    const menu = await screen.findByRole("menu");
    await user.click(
      within(menu).getByRole("menuitemradio", { name: "Tất cả học kỳ" }),
    );

    expect(
      await screen.findByRole("button", { name: "Học kỳ: Tất cả học kỳ" }),
    ).toBeVisible();
    expect(router.state.location.search).toBe("?term=all");
    expect(queries.at(-1)?.get("allTerms")).toBe("true");
    expect(queries.at(-1)?.has("termId")).toBe(false);

    await table();
    await user.click(screen.getByRole("button", { name: "Xuất" }));
    const dialog = await screen.findByRole("dialog", { name: "Xuất sổ điểm" });
    await user.click(within(dialog).getByRole("button", { name: "Xuất" }));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(Object.fromEntries(requests[0]!.query)).toEqual({
      format: "csv",
      scope: "class",
      classId: CLASSES[0]!.id,
      allTerms: "true",
    });
    clicked.mockRestore();
  });

  it("shows a 422's message and stays open", async () => {
    serveGradebook();
    server.use(
      http.get(`${BASE}/teacher/gradebook/export`, () =>
        HttpResponse.json(
          {
            error: {
              code: "EXPORT_TOO_LARGE",
              message: "Sổ điểm quá lớn để xuất một lần. Hãy xuất từng lớp.",
              requestId: "018f0000-0000-7000-8000-0000000000e0",
            },
          },
          { status: 422 },
        ),
      ),
    );
    const { user } = renderGradebook();
    await table();
    await user.click(screen.getByRole("button", { name: "Xuất" }));
    const dialog = await screen.findByRole("dialog", { name: "Xuất sổ điểm" });
    await user.click(within(dialog).getByRole("button", { name: "Xuất" }));
    expect(
      await within(dialog).findByText(
        "Sổ điểm quá lớn để xuất một lần. Hãy xuất từng lớp.",
      ),
    ).toBeVisible();
    expect(screen.getByRole("dialog", { name: "Xuất sổ điểm" })).toBeVisible();
  });
});
