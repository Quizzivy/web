import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth";
import { contractJson } from "@tests/support/contractResponse";
import { server } from "@tests/support/server";
import { refused } from "../vocabulary/support";
import {
  BASE,
  course,
  COURSE_PATH,
  DUC,
  lesson,
  lessonId,
  openCourses,
  school,
  schoolList,
  schoolTest,
  serveCourses,
  signIn,
  TEST_ID,
  unit,
  VIDEO,
} from "./support";

const PATH = `${COURSE_PATH}/lessons/${lessonId(1)}`;
const SENT_TO = `/teacher/lessons/${lessonId(1)}`;

type Kind = "reading" | "video" | "listening" | "flashcards" | "test";

const TEXT = {
  format: "semantic_v1" as const,
  blocks: [
    {
      type: "paragraph" as const,
      content: [{ type: "text" as const, text: "Skim first.", marks: [] }],
    },
  ],
};

beforeEach(() => {
  serveCourses();
  signIn();
  const measured = Range.prototype.getClientRects;
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  return () => {
    Range.prototype.getClientRects = measured;
    useAuthStore.setState({ user: null, accessToken: null });
  };
});

function holds(kind: Kind, overrides: Parameters<typeof lesson>[2] = {}) {
  school.course = course({
    units: [
      unit(1, "Skimming and scanning", [
        lesson(2, "What skimming is for"),
        lesson(1, "Scanning for numbers", { kind, ...overrides }),
      ]),
      unit(2, "True or false", [lesson(3, "Practice set A")]),
    ],
  });
}

async function opened(kind: Kind, overrides: Parameters<typeof lesson>[2] = {}) {
  holds(kind, overrides);
  const view = openCourses(PATH);
  await screen.findByRole("heading", { level: 1, name: "Scanning for numbers" });
  return view;
}

async function write(name: string, text: string) {
  const box = await screen.findByRole("textbox", { name });
  act(() => {
    (box as unknown as { editor: Editor }).editor.commands.insertContent(text);
  });
}

function saves() {
  return school.sent.filter((one) => one.path === SENT_TO).map((one) => one.body);
}

const save = () => screen.getByRole("button", { name: "Lưu" });

async function rename(user: ReturnType<typeof openCourses>["user"], title: string) {
  await user.click(screen.getByRole("button", { name: /^Tiêu đề bài học/ }));
  const field = screen.getByRole("textbox", { name: "Tiêu đề bài học" });
  await user.clear(field);
  await user.type(field, `${title}{Enter}`);
}

describe("the fields of a lesson", () => {
  it("are a text and its minutes for a reading", async () => {
    await opened("reading", { minutes: null });

    expect(await screen.findByRole("textbox", { name: "Nội dung" })).toBeVisible();
    expect(screen.getByRole("textbox", { name: "Thời lượng (phút)" })).toHaveValue("");
    expect(screen.queryByText("Ghi chú")).toBeNull();
    expect(screen.queryByRole("button", { name: "Chọn tệp" })).toBeNull();
  });

  it.each([
    ["video", "Thả tệp video vào đây", "MP4 · tối đa 95 MB và 30 phút"],
    ["listening", "Thả tệp âm thanh vào đây", "MP3 hoặc M4A · tối đa 95 MB và 45 phút"],
  ] as const)("are a file and notes for %s", async (kind, drop, limits) => {
    await opened(kind);

    expect(await screen.findByText(drop)).toBeVisible();
    expect(screen.getByText(limits)).toBeVisible();
    expect(await screen.findByRole("textbox", { name: "Ghi chú" })).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Thời lượng (phút)" })).toBeNull();
  });

  it.each([
    ["flashcards", /^Danh sách từ: Chọn danh sách từ$/],
    ["test", /^Đề thi: Chọn đề thi$/],
  ] as const)("are one choice for %s", async (kind, field) => {
    school.wordLists = [schoolList()];
    school.tests = [schoolTest({ status: "published" })];
    await opened(kind);

    expect(await screen.findByRole("button", { name: field })).toBeVisible();
    expect(screen.queryByText("Ghi chú")).toBeNull();
    expect(screen.queryByText("Nội dung")).toBeNull();
  });

  it("say where to go when there is no word list yet", async () => {
    await opened("flashcards");

    expect(await screen.findByRole("link", { name: "Mở Từ vựng" })).toHaveAttribute(
      "href",
      "/teacher/vocabulary",
    );
  });
});

describe("saving a lesson", () => {
  it("sends the title alone when the title alone changed", async () => {
    const { user } = await opened("reading");
    expect(save()).toBeDisabled();
    expect(screen.getByText("Đã lưu")).toBeVisible();

    await rename(user, "Scanning for dates");
    expect(screen.getByText("Có chỉnh sửa chưa lưu")).toBeVisible();
    await user.click(save());

    await waitFor(() => expect(saves()).toEqual([{ title: "Scanning for dates" }]));
    expect(await screen.findByText("Đã lưu")).toBeVisible();
    expect(save()).toBeDisabled();
  });

  it("sends the text, and the minutes only once they are the teacher's", async () => {
    const { user } = await opened("reading", { minutes: null });
    await write("Nội dung", "one two three");
    const minutes = screen.getByRole("textbox", { name: "Thời lượng (phút)" });
    await waitFor(() => expect(minutes).toHaveValue("1"));
    expect(screen.getByText(/tính 200 từ mỗi phút/)).toBeVisible();

    await user.clear(minutes);
    await user.type(minutes, "12");
    expect(screen.getByRole("button", { name: "Dùng ước tính" })).toBeVisible();
    await user.click(save());

    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0]).toEqual({
      body: {
        format: "semantic_v1",
        blocks: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "one two three", marks: [] }],
          },
        ],
      },
      minutes: 12,
    });
  });

  it("goes back to the estimate", async () => {
    const { user } = await opened("reading", { minutes: null });
    await write("Nội dung", "one two three");
    const minutes = screen.getByRole("textbox", { name: "Thời lượng (phút)" });
    await user.clear(minutes);
    await user.type(minutes, "12");
    await user.click(screen.getByRole("button", { name: "Dùng ước tính" }));

    expect(minutes).toHaveValue("1");
    await user.click(save());
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0]).not.toHaveProperty("minutes");
  });

  it("keeps the changes and says why when the server refuses", async () => {
    const { user } = await opened("reading");
    school.lessonRefusal = { status: 403, body: refused("FORBIDDEN") };
    await rename(user, "Scanning for dates");
    await user.click(save());

    expect(await screen.findByText("The server says FORBIDDEN.")).toBeVisible();
    expect(screen.getByText("Có chỉnh sửa chưa lưu")).toBeVisible();
    expect(
      screen.getByRole("heading", { level: 1, name: "Scanning for dates" }),
    ).toBeInTheDocument();
  });

  it("puts a test that is no longer out under its field", async () => {
    school.tests = [schoolTest({ id: TEST_ID, title: "Mock 1", status: "published" })];
    const { user } = await opened("test");
    school.lessonRefusal = { status: 409, body: refused("TEST_NOT_PUBLISHED") };
    const field = await screen.findByRole("button", { name: /^Đề thi:/ });
    await user.click(field);
    await user.click(await screen.findByRole("option", { name: /Mock 1/ }));
    await user.click(save());

    expect(
      await screen.findByText("The server says TEST_NOT_PUBLISHED."),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: /^Đề thi: Mock 1/ }),
    ).toHaveAccessibleDescription(/TEST_NOT_PUBLISHED/);
  });
});

describe("choosing what a lesson points at", () => {
  it("picks a word list with the keyboard and saves it", async () => {
    school.wordLists = [
      schoolList(),
      schoolList({
        id: "018f0000-0000-7000-8000-0000000007a9",
        name: "Work · Unit 5",
        wordCount: 12,
      }),
    ];
    const { user } = await opened("flashcards");
    const field = await screen.findByRole("button", { name: /^Danh sách từ:/ });
    await user.click(field);
    await screen.findByRole("option", { name: /Work · Unit 5/ });
    expect(screen.getByRole("combobox", { name: "Tìm danh sách từ" })).toHaveFocus();
    await user.keyboard("{ArrowDown}{Enter}");

    expect(
      await screen.findByRole("button", { name: "Danh sách từ: Work · Unit 5" }),
    ).toBeVisible();
    await user.click(save());
    await waitFor(() =>
      expect(saves()).toEqual([{ wordListId: "018f0000-0000-7000-8000-0000000007a9" }]),
    );
  });

  it("asks for published tests only, and searches them", async () => {
    school.tests = [schoolTest({ title: "Mock 1", status: "published" })];
    const { user } = await opened("test");
    await user.click(await screen.findByRole("button", { name: /^Đề thi:/ }));
    await user.type(await screen.findByRole("combobox", { name: "Tìm đề thi" }), "Moc");

    await waitFor(() => expect(school.picked.at(-1)).toContain("q=Moc"));
    expect(school.picked.every((one) => one.includes("status=published"))).toBe(true);
  });

  it("leaves a colleague's test to the owner of the course", async () => {
    holds("test");
    school.course = { ...school.course, access: "edit", owner: DUC };
    openCourses(PATH);

    expect(await screen.findByRole("button", { name: /^Đề thi:/ })).toBeDisabled();
    expect(screen.getByText(/vẫn do Đức quản lý/)).toBeVisible();
    expect(school.picked).toEqual([]);
  });
});

describe("publishing a lesson", () => {
  it.each([
    ["reading", "Viết nội dung trước khi phát hành."],
    ["video", "Thêm video trước khi phát hành."],
    ["listening", "Thêm tệp âm thanh trước khi phát hành."],
    ["flashcards", "Chọn danh sách từ trước khi phát hành."],
    ["test", "Chọn đề thi trước khi phát hành."],
  ] as const)("asks a %s for what it lacks and sends nothing", async (kind, need) => {
    school.wordLists = [schoolList()];
    school.tests = [schoolTest({ status: "published" })];
    const { user } = await opened(kind, { status: "draft" });
    await user.click(screen.getByRole("button", { name: "Phát hành" }));

    expect(await screen.findByText(need)).toBeVisible();
    expect(saves()).toEqual([]);
  });

  it("saves the changes and puts the lesson out in one go", async () => {
    const { user } = await opened("reading", { status: "draft" });
    await write("Nội dung", "one two three");
    await user.click(screen.getByRole("button", { name: "Phát hành" }));

    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0]).toMatchObject({ status: "published", body: expect.anything() });
    expect(
      await screen.findByText("Đã phát hành bài “Scanning for numbers”"),
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Phát hành" })).toBeNull(),
    );
  });

  it("takes a lesson back without sending the changes on the screen", async () => {
    const { user } = await opened("reading");
    await rename(user, "Scanning for dates");
    await user.click(screen.getByRole("button", { name: "Thao tác với bài học" }));
    await user.click(await screen.findByRole("menuitem", { name: "Dừng phát hành" }));

    await waitFor(() => expect(saves()).toEqual([{ status: "draft" }]));
    expect(await screen.findByRole("button", { name: "Phát hành" })).toBeVisible();
    expect(screen.getByText("Có chỉnh sửa chưa lưu")).toBeVisible();
  });
});

describe("leaving a lesson", () => {
  it("asks first while there are changes, and stays or goes as told", async () => {
    const { user, router } = await opened("reading");
    await rename(user, "Scanning for dates");
    const back = screen.getByRole("link", { name: /IELTS Reading Foundations/ });
    await user.click(back);
    const dialog = await screen.findByRole("dialog", {
      name: "Rời trang mà không lưu?",
    });
    await user.click(within(dialog).getByRole("button", { name: "Ở lại" }));
    expect(router.state.location.pathname).toBe(PATH);

    await user.click(back);
    await user.click(await screen.findByRole("button", { name: "Rời trang" }));
    await waitFor(() => expect(router.state.location.pathname).toBe(COURSE_PATH));
    expect(saves()).toEqual([]);
  });

  it("goes at once when nothing changed", async () => {
    const { user, router } = await opened("reading");
    await user.click(screen.getByRole("link", { name: /IELTS Reading Foundations/ }));

    await waitFor(() => expect(router.state.location.pathname).toBe(COURSE_PATH));
  });

  it("deletes the lesson after a question and returns to the course", async () => {
    const { user, router } = await opened("reading");
    await rename(user, "Scanning for dates");
    await user.click(screen.getByRole("button", { name: "Thao tác với bài học" }));
    await user.click(await screen.findByRole("menuitem", { name: "Xoá bài học" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Xoá bài “Scanning for numbers”?",
    });
    await user.click(within(dialog).getByRole("button", { name: "Xoá bài học" }));

    await waitFor(() => expect(router.state.location.pathname).toBe(COURSE_PATH));
    expect(school.deleted).toEqual([lessonId(1)]);
  });
});

describe("a lesson's video", () => {
  beforeEach(() => {
    const audio = HTMLAudioElement.prototype;
    Object.defineProperty(audio, "duration", { configurable: true, get: () => 720 });
    Object.defineProperty(audio, "src", {
      configurable: true,
      set(this: HTMLAudioElement) {
        setTimeout(() => this.onloadedmetadata?.(new Event("loadedmetadata")), 0);
      },
    });
    return () => {
      Reflect.deleteProperty(audio, "duration");
      Reflect.deleteProperty(audio, "src");
    };
  });

  const choose = (file: File) =>
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });

  it("is uploaded, shown, and saved with the lesson", async () => {
    server.use(
      http.post(`${BASE}/teacher/media`, () =>
        contractJson("/teacher/media", "post", 201, VIDEO),
      ),
    );
    const { user } = await opened("video", { minutes: null });
    choose(new File(["video"], "skim.mp4", { type: "video/mp4" }));

    await screen.findByRole("button", { name: "Thay video của bài học" });
    expect(screen.getByText("skim.mp4")).toBeVisible();
    expect(await screen.findByText("12 phút")).toBeVisible();
    await user.click(save());
    await waitFor(() => expect(saves()).toEqual([{ mediaAssetId: VIDEO.id }]));
  });

  it("is refused before it is sent when it is no MP4", async () => {
    const asked = vi.fn();
    server.use(
      http.post(`${BASE}/teacher/media`, () => {
        asked();
        return new HttpResponse(null, { status: 500 });
      }),
    );
    await opened("video");
    choose(new File(["video"], "skim.webm", { type: "video/webm" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("skim.webm");
    expect(asked).not.toHaveBeenCalled();
    expect(save()).toBeDisabled();
  });

  it("is sent again when the server was busy with another one", async () => {
    let calls = 0;
    server.use(
      http.post(`${BASE}/teacher/media`, () => {
        calls += 1;
        return calls === 1
          ? contractJson("/teacher/media", "post", 429, refused("UPLOAD_BUSY"))
          : contractJson("/teacher/media", "post", 201, VIDEO);
      }),
    );
    const { user } = await opened("video");
    choose(new File(["video"], "skim.mp4", { type: "video/mp4" }));
    await user.click(await screen.findByRole("button", { name: "Thử lại" }));

    expect(
      await screen.findByRole("button", { name: "Thay video của bài học" }),
    ).toBeVisible();
    expect(calls).toBe(2);
  });

  it("comes off the lesson", async () => {
    school.lessons[lessonId(1)] = { media: VIDEO };
    const { user } = await opened("video");
    await user.click(
      await screen.findByRole("button", { name: "Gỡ video khỏi bài học" }),
    );
    expect(screen.getByText("Thả tệp video vào đây")).toBeVisible();
    await user.click(save());

    await waitFor(() => expect(saves()).toEqual([{ mediaAssetId: null }]));
  });
});

describe("a lesson as its students see it", () => {
  it("is the lesson on the screen, saved or not", async () => {
    school.lessons[lessonId(1)] = { body: TEXT };
    const { user } = await opened("reading");
    await rename(user, "Scanning for dates");
    await write("Nội dung", "Then read. ");
    await user.click(screen.getByRole("button", { name: "Xem như học viên" }));

    const dialog = within(await screen.findByRole("dialog", {}, { timeout: 5_000 }));
    expect(dialog.getByText("Scanning for dates")).toBeVisible();
    expect(dialog.getByText(/Then read\. Skim first\./)).toBeVisible();
    expect(dialog.getByRole("button", { name: "Đánh dấu đã học" })).toBeDisabled();
    expect(saves()).toEqual([]);
  });
});

describe("the side column", () => {
  it("says where the lesson sits and what it means for students", async () => {
    await opened("reading", { status: "draft", minutes: 12 });
    const summary = within(screen.getByRole("region", { name: "Tóm tắt bài học" }));

    expect(summary.getByText("Chương 1 · bài 2 trên 2")).toBeVisible();
    expect(summary.getByText("12 phút")).toBeVisible();
    expect(summary.getByText(/còn là bản nháp/)).toBeVisible();
    expect(
      summary.getByText("Bài mở sau khi học viên học xong “What skimming is for”."),
    ).toBeVisible();
    const others = within(screen.getByRole("navigation", { name: "Trong chương này" }));
    expect(others.getByRole("link", { name: /Scanning for numbers/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(others.getByRole("link", { name: /What skimming is for/ })).toHaveAttribute(
      "href",
      `${COURSE_PATH}/lessons/${lessonId(2)}`,
    );
  });
});

describe("a lesson that does not open", () => {
  it("sends a reader who may only use the course back to it", async () => {
    holds("reading");
    school.course = { ...school.course, access: "use", owner: DUC };
    const { router } = openCourses(PATH);

    await waitFor(() => expect(router.state.location.pathname).toBe(COURSE_PATH));
  });

  it("says it is gone", async () => {
    holds("reading");
    school.lessonStatus = 404;
    openCourses(PATH);

    expect(await screen.findByText("Không tìm thấy bài học này")).toBeVisible();
    expect(await screen.findByRole("link", { name: "Về khoá học" })).toHaveAttribute(
      "href",
      COURSE_PATH,
    );
  });

  it("can be asked for again", async () => {
    holds("reading");
    school.lessonStatus = 500;
    const { user } = openCourses(PATH);
    expect(await screen.findByText("Không tải được bài học.")).toBeVisible();
    school.lessonStatus = 200;
    await user.click(screen.getByRole("button", { name: "Thử lại" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Scanning for numbers" }),
    ).toBeInTheDocument();
  });
});
