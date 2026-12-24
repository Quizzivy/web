import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { routesFor } from "@/app/router";
import { useAuthStore } from "@/stores/auth";
import { studentUser, teacherUser } from "@tests/support/fixtures";
import { queryWrapper } from "@tests/support/queryWrapper";
import { server } from "@tests/support/server";
import { viewport } from "@tests/support/viewport";

const ID = "018f0000-0000-7000-8000-0000000000ff";
const NAV = "Điều hướng chính";

/** Every read of the API answers that the thing is not there; this deployment still imports. */
function nothingThere() {
  server.use(
    http.get("http://localhost:8080/teacher/imports/capabilities", () =>
      HttpResponse.json({
        intakeEnabled: true,
        processingEnabled: true,
        retention: { afterCommitDays: 30, afterCancelDays: 7, idleDays: 60 },
      }),
    ),
    http.all("http://localhost:8080/*", () =>
      HttpResponse.json(
        { error: { code: "NOT_FOUND", message: "Không tìm thấy.", requestId: "r" } },
        { status: 404 },
      ),
    ),
  );
}

function open(address: string, user: typeof teacherUser) {
  useAuthStore.setState({ isBootstrapping: false, accessToken: "t", user });
  const router = createMemoryRouter(routesFor("all"), { initialEntries: [address] });
  render(<RouterProvider router={router} />, { wrapper: queryWrapper() });
}

beforeEach(() => {
  viewport("desktop");
  nothingThere();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  useAuthStore.getState().clearSession();
  vi.restoreAllMocks();
});

const TEST = ["Không tìm thấy đề thi này", "Về danh sách đề thi", "/teacher/tests"];
const ASSIGNMENT = [
  "Không tìm thấy bài giao này",
  "Về danh sách bài giao",
  "/teacher/assignments",
];
const IMPORT = ["Không tìm thấy lần nhập này", "Về mục Nhập đề", "/teacher/imports"];
const BANK = ["Về ngân hàng câu hỏi", "/teacher/question-bank"];

describe("an address of something that is not there", () => {
  it.each([
    [
      `/teacher/classes/${ID}`,
      "Không tìm thấy lớp này",
      "Về Lớp học",
      "/teacher/classes",
    ],
    [`/teacher/tests/${ID}`, ...TEST],
    [`/teacher/tests/${ID}/edit`, ...TEST],
    [`/teacher/assignments/${ID}`, ...ASSIGNMENT],
    [`/teacher/assignments/${ID}/edit`, ...ASSIGNMENT],
    [
      `/teacher/attempts/${ID}`,
      "Không tìm thấy bài làm này",
      "Về danh sách bài giao",
      "/teacher/assignments",
    ],
    [`/teacher/imports/${ID}`, ...IMPORT],
    [`/teacher/imports/${ID}/review`, ...IMPORT],
    [`/teacher/imports/${ID}/confirm`, ...IMPORT],
    [`/teacher/question-bank/${ID}`, "Không tìm thấy câu hỏi này", ...BANK],
    [`/teacher/question-bank/groups/${ID}`, "Không tìm thấy bài này", ...BANK],
    [
      `/teacher/question-bank/sets/${ID}`,
      "Không mở được bộ câu hỏi này",
      "Về Được chia sẻ với tôi",
      "/teacher/shared-with-me",
    ],
    [
      `/teacher/courses/${ID}`,
      "Không tìm thấy khoá học này",
      "Về Khoá học",
      "/teacher/courses",
    ],
    [
      `/teacher/courses/${ID}/lessons/${ID}`,
      "Không tìm thấy bài học này",
      "Về Khoá học",
      "/teacher/courses",
    ],
    [
      `/teacher/vocabulary/${ID}`,
      "Không tìm thấy danh sách này",
      "Về Từ vựng",
      "/teacher/vocabulary",
    ],
  ])("%s says so in the teacher's console", async (address, title, back, to) => {
    open(address, teacherUser);
    expect(
      await screen.findByRole("heading", { name: title }, { timeout: 15_000 }),
    ).toBeVisible();
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("link", { name: back })).toHaveAttribute("href", to);
    expect(main.queryByRole("button", { name: "Thử lại" })).toBeNull();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("navigation", { name: NAV })).toBeVisible();
  });

  it.each([
    [`/learn/courses/${ID}`, "Không tìm thấy khoá học này", "Về Học tập", "/learn"],
    [`/learn/lessons/${ID}`, "Không tìm thấy bài học này", "Về Học tập", "/learn"],
    [`/assignments/${ID}`, "Không tìm thấy bài này", "Về trang chủ", "/"],
    [`/attempts/${ID}/result`, "Không tìm thấy kết quả này", "Về trang chủ", "/"],
  ])("%s says so in the student's app", async (address, title, back, to) => {
    open(address, studentUser);
    expect(
      await screen.findByRole("heading", { name: title }, { timeout: 15_000 }),
    ).toBeVisible();
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("link", { name: back })).toHaveAttribute("href", to);
    expect(main.queryByRole("button", { name: "Thử lại" })).toBeNull();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("navigation", { name: NAV })).toBeVisible();
  });

  it.each([
    [`/teacher/messages/class/${ID}`, teacherUser],
    [`/teacher/messages/student/${ID}`, teacherUser],
    [`/messages/class/${ID}`, studentUser],
    [`/messages/teacher/${ID}`, studentUser],
  ])("%s says so in the thread's own pane", async (address, user) => {
    open(address, user);
    const gone = await screen.findByText(
      "Không tìm thấy cuộc trò chuyện này, hoặc nó không mở cho bạn.",
      {},
      { timeout: 15_000 },
    );
    expect(gone).toBeVisible();
    expect(
      within(gone.closest("section")!).queryByRole("button", { name: "Thử lại" }),
    ).toBeNull();
    expect(screen.getByRole("navigation", { name: NAV })).toBeVisible();
  });
});
