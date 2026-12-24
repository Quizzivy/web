import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, type HttpResponse } from "msw";
import AssignmentIntroPage from "@/features/assignments/pages/AssignmentIntroPage";
import { setLocale } from "@/lib/i18n";
import { useAuthStore } from "@/stores/auth";
import { contractJson } from "@tests/support/contractResponse";
import { server } from "@tests/support/server";
import { viewport } from "@tests/support/viewport";
import { COURSE, LESSON, refuse, showLearn, uid } from "./learnPages";
import { ASSIGNMENT, ATTEMPT, BASE, detail, renderAt } from "./support";

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/toast", () => ({ notify: toasts }));

const NEXT = { id: uid("e2"), name: "Worked example: urban parks" };
const PICTURE = uid("f1");
const OTHER = uid("f2");
const CLIP = uid("f3");

const text = (words: string) => ({
  type: "paragraph",
  content: [{ type: "text", text: words, marks: [] }],
});
const body = (...blocks: object[]) => ({ format: "semantic_v1", blocks });
const image = (assetId: string, alt: string) => ({ type: "image", assetId, alt });

function lesson(over: Record<string, unknown> = {}) {
  return {
    id: LESSON,
    course: { id: COURSE, name: "IELTS Reading Foundations" },
    unit: { no: 2, title: "True / False / Not Given" },
    lessonNo: 1,
    lessonsInUnit: 4,
    kind: "reading",
    title: "How TFNG questions work",
    minutes: 10,
    body: body(text("The passage decides between them.")),
    media: null,
    wordList: null,
    test: null,
    done: false,
    next: NEXT,
    ...over,
  };
}

const VIDEO = { kind: "video", media: { assetId: CLIP, kind: "video" } };
const WORDS = {
  kind: "flashcards",
  minutes: null,
  body: null,
  wordList: { id: uid("a1"), words: 18 },
};
const test = (
  status: "not_started" | "in_progress" | "submitted" | "graded",
  score: object | null = null,
) => ({
  kind: "test",
  minutes: null,
  body: null,
  test: { assignmentId: ASSIGNMENT, status, score },
  done: status === "submitted" || status === "graded",
});

function serve(answer: () => Record<string, unknown> | Response) {
  const seen = { reads: 0 };
  server.use(
    http.get(`${BASE}/app/lessons/${LESSON}`, () => {
      seen.reads += 1;
      const held = answer();
      return held instanceof Response
        ? (held as HttpResponse<null>)
        : contractJson("/app/lessons/{id}", "get", 200, held);
    }),
  );
  return seen;
}

function serveMedia(answer: (assetId: string, n: number) => string | null) {
  const asked: string[] = [];
  server.use(
    http.get(`${BASE}/app/media/:assetId/url`, ({ params }) => {
      const assetId = String(params["assetId"]);
      asked.push(assetId);
      const url = answer(assetId, asked.length);
      return url === null
        ? refuse(403, "FORBIDDEN")
        : contractJson("/app/media/{assetId}/url", "get", 200, {
            url,
            expiresAt: "2030-01-01T00:00:00Z",
          });
    }),
  );
  return asked;
}

const address = (assetId: string, n = 1) =>
  `https://media.example.com/${assetId}?n=${n}`;
const open = () => showLearn(`/learn/lessons/${LESSON}`);
const main = () => within(screen.getByRole("main"));
const title = (name = "How TFNG questions work") =>
  screen.findByRole("heading", { level: 1, name });

beforeEach(() => {
  viewport("desktop");
  toasts.success.mockClear();
  toasts.error.mockClear();
});
afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  useAuthStore.getState().clearSession();
  await setLocale("vi");
});

describe("a lesson's heading", () => {
  it.each([
    ["reading", {}, "Bài đọc · 10 phút"],
    ["video", VIDEO, "Video · 10 phút"],
    ["flashcards", WORDS, "Thẻ từ · 18 từ"],
    ["test", test("not_started"), "Bài kiểm tra"],
    ["reading with no length", { minutes: null }, "Bài đọc"],
  ])("a %s says its kind and its length", async (_, over, pill) => {
    serveMedia((id) => address(id));
    serve(() => lesson(over));
    open();
    expect(await title()).toBeVisible();
    expect(screen.getByText(pill)).toBeVisible();
    expect(screen.getByText("Chương 2 · bài 1 trên 4")).toBeVisible();
  });

  it("leads back to its course", async () => {
    serve(() => lesson());
    open();
    expect(
      await main().findByRole("link", { name: "IELTS Reading Foundations" }),
    ).toHaveAttribute("href", `/learn/courses/${COURSE}`);
  });

  it("leads back to its course from the phone's bar", async () => {
    viewport("phone");
    serve(() => lesson());
    open();
    await title();
    const bar = within(screen.getByRole("banner"));
    expect(bar.getByText("Bài học")).toBeVisible();
    expect(bar.getByRole("link", { name: "Quay lại" })).toHaveAttribute(
      "href",
      `/learn/courses/${COURSE}`,
    );
  });
});

describe("marking a lesson as done", () => {
  it("says how far the course is, then leads to the next lesson", async () => {
    let done = false;
    const seen = serve(() => lesson({ done }));
    server.use(
      http.post(`${BASE}/app/lessons/${LESSON}/complete`, () => {
        done = true;
        return contractJson("/app/lessons/{id}/complete", "post", 200, {
          done: 7,
          total: 24,
          next: NEXT,
        });
      }),
    );
    open();
    await userEvent.click(
      await screen.findByRole("button", { name: "Đánh dấu đã học" }),
    );

    const onward = await screen.findByRole("link", {
      name: "Tiếp theo: Worked example: urban parks",
    });
    expect(onward).toHaveAttribute("href", `/learn/lessons/${NEXT.id}`);
    await waitFor(() => expect(onward).toHaveFocus());
    expect(toasts.success).toHaveBeenCalledExactlyOnceWith(
      "Đã học xong bài · 7 trên 24",
    );
    await waitFor(() => expect(seen.reads).toBe(2));
    expect(
      screen.queryByRole("button", { name: "Đánh dấu đã học" }),
    ).not.toBeInTheDocument();
  });

  it("sends one request however often it is pressed", async () => {
    let posts = 0;
    serve(() => lesson());
    server.use(
      http.post(`${BASE}/app/lessons/${LESSON}/complete`, async () => {
        posts += 1;
        await delay("infinite");
      }),
    );
    open();
    const mark = await screen.findByRole("button", { name: "Đánh dấu đã học" });
    await userEvent.click(mark);
    await waitFor(() => expect(mark).toHaveAttribute("aria-busy", "true"));
    await userEvent.click(mark);
    expect(posts).toBe(1);
  });

  it("says so when it could not be saved, and can be pressed again", async () => {
    serve(() => lesson());
    server.use(
      http.post(`${BASE}/app/lessons/${LESSON}/complete`, () =>
        refuse(500, "INTERNAL"),
      ),
    );
    open();
    const mark = await screen.findByRole("button", { name: "Đánh dấu đã học" });
    await userEvent.click(mark);
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledExactlyOnceWith(
        "Chưa đánh dấu được bài này. Hãy thử lại.",
      ),
    );
    expect(mark).toBeVisible();
    expect(mark).not.toHaveAttribute("aria-busy");
  });

  it("leads back to the course after the last lesson", async () => {
    serve(() => lesson({ done: true, next: null }));
    open();
    expect(await screen.findByRole("link", { name: "Về khoá học" })).toHaveAttribute(
      "href",
      `/learn/courses/${COURSE}`,
    );
  });
});

describe("a lesson's pictures", () => {
  const READING = body(
    text("Compare the two."),
    image(PICTURE, "Bảng so sánh"),
    {
      type: "list",
      ordered: false,
      start: 1,
      items: [[text("Three steps."), image(OTHER, "Sơ đồ")]],
    },
    image(PICTURE, "Bảng so sánh"),
  );

  it("open in the viewer, which goes through each of them once", async () => {
    serveMedia((id) => address(id));
    serve(() => lesson({ body: READING }));
    open();

    const pictures = await screen.findAllByAltText("Bảng so sánh");
    fireEvent.load(pictures[0]!);
    const zoom = screen.getByRole("button", { name: "Phóng to ảnh: Bảng so sánh" });
    await userEvent.click(zoom);

    const viewer = await screen.findByRole("dialog", {}, { timeout: 5_000 });
    expect(viewer).toHaveAccessibleName("Bảng so sánh, ảnh 1 trên 2");
    expect(
      within(viewer).queryByRole("button", { name: /Tải xuống/ }),
    ).not.toBeInTheDocument();
    await userEvent.keyboard("{ArrowRight}");
    expect(viewer).toHaveAccessibleName("Sơ đồ, ảnh 2 trên 2");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(zoom).toHaveFocus();
  });

  it("are renewed once without a word, then say they did not load", async () => {
    const asked = serveMedia(address);
    serve(() => lesson({ body: body(image(PICTURE, "Bảng so sánh")) }));
    open();
    const find = () => screen.findByAltText<HTMLImageElement>("Bảng so sánh");
    fireEvent.error(await find());
    await waitFor(async () => expect((await find()).src).toBe(address(PICTURE, 2)));
    fireEvent.error(await find());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không tải được ảnh. Bảng so sánh",
    );
    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect((await find()).src).toBe(address(PICTURE, 3));
    expect(asked).toHaveLength(3);
  });
});

describe("a video and a recording", () => {
  const player = () =>
    screen.findByLabelText<HTMLVideoElement>("How TFNG questions work");

  it("plays the video with its notes under it", async () => {
    serveMedia((id) => address(id));
    serve(() => lesson(VIDEO));
    open();
    const video = await player();
    expect(video.src).toBe(address(CLIP));
    expect(video).toHaveAttribute("controls");
    expect(video).toHaveAttribute("playsinline");
    expect(video).toHaveAttribute("preload", "metadata");
    expect(screen.getByText("The passage decides between them.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Đánh dấu đã học" })).toBeVisible();
  });

  it("says the video did not play, and goes on from there on another try", async () => {
    serveMedia(address);
    serve(() => lesson(VIDEO));
    open();
    const video = await player();
    video.currentTime = 42;
    fireEvent.error(video);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không phát được video. Kiểm tra mạng rồi thử lại.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await waitFor(async () => expect((await player()).src).toBe(address(CLIP, 2)));
    const again = await player();
    fireEvent.loadedMetadata(again);
    expect(again.currentTime).toBe(42);
  });

  it("renews the address of a video that outlasts it, without a word", async () => {
    vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
    serveMedia(address);
    serve(() => lesson(VIDEO));
    open();
    const video = await player();
    video.currentTime = 600;
    vi.setSystemTime(Date.now() + 11 * 60_000);
    fireEvent.error(video);
    await waitFor(async () => expect((await player()).src).toBe(address(CLIP, 2)));
    const again = await player();
    fireEvent.loadedMetadata(again);
    expect(again.currentTime).toBe(600);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says so when the video cannot be had at all", async () => {
    serveMedia((id, n) => (n === 1 ? null : address(id)));
    serve(() => lesson(VIDEO));
    open();
    await userEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
    expect((await player()).src).toBe(address(CLIP));
  });

  it("plays a recording in the player the tests have", async () => {
    serveMedia((id, n) => (n === 1 ? null : address(id)));
    serve(() =>
      lesson({
        kind: "listening",
        media: { assetId: CLIP, kind: "audio" },
        body: null,
      }),
    );
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không phát được bài nghe. Kiểm tra mạng rồi thử lại.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    const recording = await screen.findByRole("group", {
      name: "How TFNG questions work",
    });
    expect(within(recording).getByRole("button", { name: "Phát" })).toBeVisible();
    expect(within(recording).getByRole("slider")).toBeEnabled();
  });
});

describe("a flashcards lesson", () => {
  it("opens the session of its own words", async () => {
    serve(() => lesson(WORDS));
    open();
    expect(await screen.findByText("18 từ cần luyện")).toBeVisible();
    expect(
      screen.getByText("Bạn học xong bài khi đã ôn mỗi từ một lần."),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Luyện 18 từ này" })).toHaveAttribute(
      "href",
      `/learn/flashcards?lesson=${LESSON}`,
    );
    expect(
      screen.queryByRole("button", { name: "Đánh dấu đã học" }),
    ).not.toBeInTheDocument();
  });

  it("leads on once every word has been reviewed", async () => {
    serve(() => lesson({ ...WORDS, done: true }));
    open();
    expect(await screen.findByText("Đã ôn đủ 18 từ")).toBeVisible();
    expect(screen.getByRole("link", { name: /^Tiếp theo: / })).toBeVisible();
    expect(screen.queryByRole("link", { name: /Luyện/ })).not.toBeInTheDocument();
  });
});

describe("a test lesson", () => {
  const serveAssignment = () =>
    server.use(
      http.get(`${BASE}/app/assignments/${ASSIGNMENT}`, () =>
        contractJson(
          "/app/assignments/{id}",
          "get",
          200,
          detail({
            attemptsUsed: 1,
            lastAttemptId: ATTEMPT,
            courseLesson: { courseId: COURSE, lessonId: LESSON },
          }),
        ),
      ),
    );

  it.each([
    ["not_started", "Chưa làm", "Bắt đầu làm bài"],
    ["in_progress", "Đang làm", "Tiếp tục làm bài"],
  ] as const)("%s opens the test on its own page", async (status, badge, action) => {
    serve(() => lesson(test(status)));
    open();
    expect(await screen.findByRole("link", { name: action })).toHaveAttribute(
      "href",
      `/assignments/${ASSIGNMENT}`,
    );
    expect(screen.getByText(badge)).toBeVisible();
    expect(screen.queryByRole("link", { name: "Xem kết quả" })).not.toBeInTheDocument();
  });

  it("waits for the score once it is handed in", async () => {
    serveAssignment();
    serve(() => lesson(test("submitted")));
    open();
    expect(await screen.findByText("Đã nộp")).toBeVisible();
    expect(screen.getByText("Điểm sẽ hiện ở đây khi có.")).toBeVisible();
    expect(await screen.findByRole("link", { name: "Xem kết quả" })).toHaveAttribute(
      "href",
      `/attempts/${ATTEMPT}/result`,
    );
    expect(screen.getByRole("link", { name: /^Tiếp theo: / })).toBeVisible();
  });

  it("shows the score once it is released", async () => {
    serveAssignment();
    serve(() => lesson(test("graded", { earned: 12.5, total: 14, pendingManual: 0 })));
    open();
    expect(await screen.findByText("12,5 / 14")).toBeVisible();
    expect(screen.getByText("Xem từng câu trong trang kết quả.")).toBeVisible();
  });

  it("is where the test's own page leads back to", async () => {
    serveAssignment();
    renderAt(`/assignments/${ASSIGNMENT}`, [
      { path: "/assignments/:id", element: <AssignmentIntroPage /> },
    ]);
    expect(await screen.findByRole("link", { name: "Bài học" })).toHaveAttribute(
      "href",
      `/learn/lessons/${LESSON}`,
    );
  });
});

describe("a lesson opened before its time", () => {
  const locked = (over: Record<string, unknown>) =>
    refuse(409, "LESSON_LOCKED", {
      courseId: COURSE,
      reason: "after_lesson",
      unitNo: 3,
      lesson: null,
      afterUnitNo: null,
      opensOn: null,
      ...over,
    });

  it("names the lesson to finish first, and leads to it", async () => {
    viewport("phone");
    serve(() => locked({ lesson: { id: uid("e9"), name: "Topic sentences" } }));
    open();
    expect(await title("Bài này chưa mở")).toBeVisible();
    expect(
      screen.getByText("Bài này mở khi bạn học xong “Topic sentences”."),
    ).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Đến bài “Topic sentences”" }),
    ).toHaveAttribute("href", `/learn/lessons/${uid("e9")}`);
    expect(screen.getByRole("link", { name: "Quay lại" })).toHaveAttribute(
      "href",
      `/learn/courses/${COURSE}`,
    );
  });

  it.each([
    [
      { reason: "after_unit", afterUnitNo: 2 },
      "Chương 3 mở khi bạn học xong Chương 2.",
    ],
    [{ reason: "on_date", opensOn: "2026-01-05" }, "Chương 3 mở Th 2, 5 thg 1."],
    [{ reason: "pace", opensOn: "2026-01-05" }, "Chương 3 mở Th 2, 5 thg 1."],
  ])("says what the unit waits for: %o", async (over, reason) => {
    serve(() => locked(over));
    open();
    expect(await screen.findByText(reason)).toBeVisible();
    expect(screen.getByRole("link", { name: "Về khoá học" })).toHaveAttribute(
      "href",
      `/learn/courses/${COURSE}`,
    );
  });
});

describe("a lesson's other states", () => {
  it("offers another try when it does not load", async () => {
    let failing = true;
    serve(() => (failing ? refuse(500, "INTERNAL") : lesson()));
    open();
    expect(await screen.findByText("Không tải được bài học.")).toBeVisible();
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await title()).toBeVisible();
  });

  it("says it was not found when it is not the student's", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    serve(() => refuse(404, "NOT_FOUND"));
    open();
    expect(
      await screen.findByRole("heading", { name: "Không tìm thấy bài học này" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Về Học tập" })).toHaveAttribute(
      "href",
      "/learn",
    );
  });

  it("reads the same in English", async () => {
    serve(() => lesson(WORDS));
    open();
    await title();
    await act(() => setLocale("en"));
    expect(screen.getByText("Flashcards · 18 words")).toBeVisible();
    expect(screen.getByText("Unit 2 · lesson 1 of 4")).toBeVisible();
    expect(screen.getByRole("link", { name: "Practise these 18 words" })).toBeVisible();
  });
});
