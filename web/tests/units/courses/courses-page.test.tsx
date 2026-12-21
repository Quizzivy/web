import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth";
import { serveSharing } from "../sharing/support";
import {
  COURSE_PATH,
  courseSummary,
  NEW_COURSE_ID,
  openCourses,
  school,
  serveCourses,
  signIn,
} from "./support";

const PATH = "/teacher/courses";

beforeEach(() => {
  serveCourses();
  serveSharing();
  signIn();
  return () => useAuthStore.setState({ user: null, accessToken: null });
});

async function card(name: string) {
  const link = await screen.findByRole("link", { name });
  return within(link.closest("article") as HTMLElement);
}

const draft = courseSummary({
  id: NEW_COURSE_ID,
  title: "Writing Essentials",
  level: null,
  status: "draft",
  unitCount: 0,
  lessonCount: 0,
  classes: [],
  averageCompletion: null,
});

describe("the teacher's courses", () => {
  it("are cards with their status, level, size, class and average completion", async () => {
    openCourses(PATH);

    const reading = await card("IELTS Reading Foundations");
    expect(reading.getByText("Đã phát hành")).toBeVisible();
    expect(reading.getByText("B1")).toBeVisible();
    expect(
      reading.getByText("6 chương · 24 bài học · IELTS 6.5 Evening"),
    ).toBeVisible();
    expect(reading.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "58");
    expect(reading.getByText("58%")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "IELTS Reading Foundations" }),
    ).toHaveAttribute("href", COURSE_PATH);
  });

  it("read a dash for a course with no student to average", async () => {
    school.courses = [draft];
    openCourses(PATH);

    const writing = await card("Writing Essentials");
    expect(
      writing.getByText("0 chương · 0 bài học · Chưa giao cho lớp nào"),
    ).toBeVisible();
    expect(writing.getByText("—")).toBeVisible();
    expect(writing.queryByRole("progressbar")).toBeNull();
  });

  it("are narrowed by the tabs, which keep their counts", async () => {
    school.courses = [courseSummary(), draft];
    const { user } = openCourses(PATH);
    await card("Writing Essentials");

    const tabs = screen.getByRole("group", { name: "Trạng thái khoá học" });
    expect(within(tabs).getByRole("button", { name: /Tất cả/ })).toHaveTextContent("2");
    await user.click(within(tabs).getByRole("button", { name: /Bản nháp/ }));

    await waitFor(() =>
      expect(
        screen.queryByRole("link", { name: "IELTS Reading Foundations" }),
      ).toBeNull(),
    );
    expect(school.asked.at(-1)).toContain("status=draft");
    expect(
      within(tabs).getByRole("button", { name: /Đã phát hành/ }),
    ).toHaveTextContent("1");
  });

  it("are searched by title, and a search with no match leads back to them all", async () => {
    const { user } = openCourses(PATH);
    await card("IELTS Reading Foundations");

    await user.type(screen.getByRole("searchbox", { name: "Tìm khoá học" }), "toán");
    expect(
      await screen.findByText("Không có khoá học nào khớp với “toán”."),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Xoá tìm kiếm" }));
    expect(await card("IELTS Reading Foundations")).toBeDefined();
  });

  it("start with one sentence and one button, and no tabs or search", async () => {
    school.courses = [];
    openCourses(PATH);

    expect(await screen.findByText("Chưa có khoá học nào.")).toBeVisible();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("group", { name: "Trạng thái khoá học" })).toBeNull();
  });

  it("offer a retry when they cannot load", async () => {
    school.listStatus = 500;
    const { user } = openCourses(PATH);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không tải được các khoá học.",
    );
    school.listStatus = 200;
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await card("IELTS Reading Foundations")).toBeDefined();
  });
});

describe("New course", () => {
  it("asks for a name, then makes a draft and opens it", async () => {
    const { user, router } = openCourses(PATH);
    await card("IELTS Reading Foundations");
    await user.click(screen.getByRole("button", { name: "Khoá học mới" }));
    const dialog = within(await screen.findByRole("dialog"));

    await user.click(dialog.getByRole("button", { name: "Tạo khoá học" }));
    expect(dialog.getByText("Nhập tên khoá học")).toBeVisible();
    expect(school.sent).toEqual([]);

    await user.type(
      dialog.getByRole("textbox", { name: "Tên khoá học" }),
      "Writing Essentials",
    );
    await user.click(dialog.getByRole("button", { name: "Tạo khoá học" }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`${PATH}/${NEW_COURSE_ID}`),
    );
    expect(school.sent[0]?.body).toEqual({
      title: "Writing Essentials",
      level: null,
      description: null,
    });
    expect(await screen.findByText("Đã tạo khoá học dưới dạng bản nháp")).toBeVisible();
  });
});
