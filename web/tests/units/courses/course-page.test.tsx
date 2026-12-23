import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth";
import { serveSharing } from "../sharing/support";
import { refused } from "../vocabulary/support";
import {
  course,
  COURSE_PATH,
  courseClass,
  DUC,
  lesson,
  lessonId,
  openCourses,
  school,
  serveCourses,
  signIn,
  threeUnits,
  unit,
  unitId,
} from "./support";

beforeEach(() => {
  serveCourses();
  serveSharing();
  signIn();
  return () => useAuthStore.setState({ user: null, accessToken: null });
});

type User = ReturnType<typeof openCourses>["user"];

async function opened(width?: number) {
  const view = openCourses(COURSE_PATH, width);
  await screen.findByRole("heading", { level: 1 });
  return view;
}

function unitRegion(title: string) {
  return within(screen.getByRole("region", { name: title }));
}

async function menu(user: User, name: string) {
  await user.click(await screen.findByRole("button", { name }));
  return within(await screen.findByRole("menu"));
}

const items = (open: Awaited<ReturnType<typeof menu>>) =>
  open.getAllByRole("menuitem").map((item) => item.textContent);

function order() {
  const cards = screen
    .getAllByRole("region")
    .filter((region) => region.dataset["unit"] !== undefined);
  return cards.map((region) => [
    within(region).getByRole("heading", { level: 2 }).textContent,
    ...within(region)
      .queryAllByRole("link")
      .map((link) => link.textContent),
  ]);
}

const draftCourse = () =>
  course({
    status: "draft",
    units: [
      unit(1, "One", [
        lesson(1, "Ready one", { status: "draft" }),
        lesson(2, "Ready two", { status: "draft" }),
        lesson(3, "No test", { kind: "test", status: "draft", missing: "test" }),
      ]),
    ],
  });

describe("a course's page", () => {
  it("heads its units with the status, the level and the classes", async () => {
    school.classes = [courseClass(1, "IELTS 6.5 Evening")];
    await opened();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "IELTS Reading Foundations",
    );
    expect(screen.getByText("Đã phát hành")).toBeVisible();
    expect(await screen.findByText("B1 · IELTS 6.5 Evening")).toBeVisible();
    const first = unitRegion("Skimming and scanning");
    expect(first.getByText("2 bài học")).toBeVisible();
    expect(first.getByText("Bài đọc · 8 phút")).toBeVisible();
    expect(first.getByText("Thẻ từ · 18 từ")).toBeVisible();
    const second = unitRegion("True / False / Not Given");
    expect(second.getAllByText("Sau Chương 1")).not.toHaveLength(0);
    expect(second.getByText("Bài kiểm tra · chưa chọn đề")).toBeVisible();
    expect(second.getByText("Bản nháp")).toBeVisible();
  });

  it("opens its first two units, and the others when pressed", async () => {
    const { user } = await opened();
    const third = screen.getByRole("button", { name: "Summary completion" });

    expect(
      screen.getByRole("button", { name: "Skimming and scanning" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(third).toHaveAttribute("aria-expanded", "false");
    await user.click(third);
    expect(third).toHaveAttribute("aria-expanded", "true");
    expect(
      unitRegion("Summary completion").getByText("Chương này chưa có bài học nào."),
    ).toBeVisible();
  });

  it("leads back to Courses when it is gone, and retries when it cannot load", async () => {
    school.courseStatus = 404;
    openCourses(COURSE_PATH);
    expect(await screen.findByText("Không tìm thấy khoá học này")).toBeVisible();
    expect(screen.getByRole("link", { name: "Về Khoá học" })).toHaveAttribute(
      "href",
      "/teacher/courses",
    );
  });

  it("offers a retry when it cannot load", async () => {
    school.courseStatus = 500;
    const { user } = openCourses(COURSE_PATH);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không tải được khoá học.",
    );
    school.courseStatus = 200;
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByRole("heading", { level: 1 })).toBeVisible();
  });

  it("starts with one sentence and Add unit", async () => {
    school.course = course({ status: "draft", units: [] });
    const { user } = await opened();

    expect(screen.getByText("Thêm một chương để bắt đầu.")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Thêm chương" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByRole("textbox", { name: "Tên chương" }), "Skimming");
    await user.click(dialog.getByRole("button", { name: "Thêm chương" }));

    await screen.findByRole("region", { name: "Skimming" });
    expect(school.sent[0]?.body).toEqual({
      title: "Skimming",
      releaseRule: "after_previous",
    });
  });
});

describe("publishing a course", () => {
  it("publishes the finished drafts with it and names the ones left", async () => {
    school.course = draftCourse();
    const { user } = await opened();
    await user.click(screen.getByRole("button", { name: "Phát hành" }));
    const dialog = within(await screen.findByRole("dialog"));

    expect(
      dialog.getByRole("switch", { name: "Phát hành cùng 2 bài nháp đã đủ nội dung" }),
    ).toBeChecked();
    expect(
      within(
        dialog.getByRole("list", {
          name: "1 bài còn thiếu nội dung nên vẫn là bản nháp:",
        }),
      ).getByRole("listitem"),
    ).toHaveTextContent("No testchưa chọn đề");
    await user.click(dialog.getByRole("button", { name: "Phát hành" }));

    expect(await screen.findByText("Đã phát hành khoá học và 2 bài học")).toBeVisible();
    expect(school.sent[0]?.body).toEqual({ withFinishedDrafts: true });
    expect(screen.queryByRole("button", { name: "Phát hành" })).toBeNull();
  });

  it("needs one lesson to go out with it", async () => {
    school.course = draftCourse();
    const { user } = await opened();
    await user.click(screen.getByRole("button", { name: "Phát hành" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("switch"));
    await user.click(dialog.getByRole("button", { name: "Phát hành" }));

    expect(
      dialog.getByText("Cần ít nhất một bài học được phát hành cùng khoá học."),
    ).toBeVisible();
    expect(school.sent).toEqual([]);
  });

  it("rests, with the reason, while no lesson is finished", async () => {
    school.course = course({ status: "draft", units: [unit(1, "One", [])] });
    await opened();

    const publish = screen.getByRole("button", { name: "Phát hành" });
    expect(publish).toBeDisabled();
    expect(publish).toHaveAccessibleDescription("Cần ít nhất một bài học đủ nội dung");
  });
});

describe("the course's menu follows the reader's access", () => {
  it("lets the owner share, edit and delete", async () => {
    const { user } = await opened();
    expect(items(await menu(user, "Thao tác với khoá học"))).toEqual([
      "Xem như học viên",
      "Chia sẻ",
      "Sửa thông tin",
      "Xoá khoá học",
    ]);
  });

  it("lets Can edit copy and edit, and says whose course changes", async () => {
    school.course = course({ access: "edit", owner: DUC, status: "draft" });
    const { user } = await opened();

    expect(
      screen.getByText("Thay đổi của bạn được lưu vào khoá học của Đức."),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Phát hành" })).toBeEnabled();
    expect(items(await menu(user, "Thao tác với khoá học"))).toEqual([
      "Xem như học viên",
      "Tạo bản sao",
      "Sửa thông tin",
    ]);
  });

  it("lets Can use copy, and shows no grip, menu or button on the units", async () => {
    school.course = course({ access: "use", owner: DUC });
    const { user } = await opened();

    expect(
      screen.getByText("Bạn xem được khoá học này nhưng không sửa được."),
    ).toBeVisible();
    const first = screen.getByRole("region", { name: "Skimming and scanning" });
    expect(within(first).getAllByRole("button")).toHaveLength(1);
    expect(within(first).queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button", { name: "Thêm chương" })).toBeNull();

    const open = await menu(user, "Thao tác với khoá học");
    expect(items(open)).toEqual(["Xem như học viên", "Tạo bản sao"]);
    await user.click(open.getByRole("menuitem", { name: "Tạo bản sao" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Tạo bản sao" }));
    expect(
      await screen.findByText("Đã tạo bản sao trong Khoá học của bạn"),
    ).toBeVisible();
    expect(school.copied).toBe(1);
  });

  it("refuses to delete a course a class has, with the class and where to take it away", async () => {
    school.deleteRefusal = {
      status: 409,
      body: refused("COURSE_ASSIGNED", {
        classes: [
          { id: "018f0000-0000-7000-8000-0000000000c1", name: "IELTS 6.5 Evening" },
        ],
        others: 0,
      }),
    };
    const { user, router } = await opened();
    const open = await menu(user, "Thao tác với khoá học");
    await user.click(open.getByRole("menuitem", { name: "Xoá khoá học" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Xoá khoá học" }));

    expect(
      await dialog.findByText(
        "Chưa xoá được: khoá học đang được giao cho IELTS 6.5 Evening. Bỏ giao trong tab “Lớp và tiến độ” rồi xoá lại.",
      ),
    ).toBeVisible();
    expect(router.state.location.pathname).toBe(COURSE_PATH);
  });
});

describe("a unit", () => {
  it("is edited: a date goes with “on a date”, and leaving it clears the date", async () => {
    const { user } = await opened();
    const open = await menu(user, "Thao tác với Chương 3");
    await user.click(open.getByRole("menuitem", { name: "Sửa chương" }));
    const dialog = within(await screen.findByRole("dialog"));

    expect(dialog.getByRole("textbox", { name: "Tên chương" })).toHaveValue(
      "Summary completion",
    );
    expect(dialog.getByRole("button", { name: "Vào một ngày" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(dialog.getByRole("button", { name: "Mở ngay" }));
    await user.click(dialog.getByRole("button", { name: "Lưu" }));

    await screen.findByText("Đã lưu chương");
    expect(school.sent).toEqual([
      {
        path: `/teacher/units/${unitId(3)}`,
        body: { title: "Summary completion", releaseRule: "open" },
      },
    ]);
  });

  it("is deleted with its lessons, after saying so", async () => {
    const { user } = await opened();
    const open = await menu(user, "Thao tác với Chương 2");
    await user.click(open.getByRole("menuitem", { name: "Xoá chương" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText(/2 bài học của chương cũng bị xoá/)).toBeVisible();
    await user.click(dialog.getByRole("button", { name: "Xoá chương" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("region", { name: "True / False / Not Given" }),
      ).toBeNull(),
    );
    expect(school.deleted).toEqual([unitId(2)]);
  });

  it("gets a draft lesson, whose editor opens", async () => {
    const { user, router } = await opened();
    await user.click(
      unitRegion("Skimming and scanning").getByRole("button", { name: "Thêm bài học" }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Video" }));
    await user.type(dialog.getByRole("textbox", { name: "Tiêu đề" }), "Scanning");
    await user.click(dialog.getByRole("button", { name: "Thêm bài học" }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `${COURSE_PATH}/lessons/${lessonId(9)}`,
      ),
    );
    expect(school.sent).toEqual([
      {
        path: `/teacher/units/${unitId(1)}/lessons`,
        body: { kind: "video", title: "Scanning" },
      },
    ]);
  });
});

describe("a lesson's menu", () => {
  it("does not publish a lesson that lacks its content, and says what", async () => {
    const { user } = await opened();
    const open = await menu(user, "Thao tác với bài “Practice set B”");
    expect(items(open)).toEqual([
      "Phát hành",
      "Chuyển sang chương khác",
      "Xoá bài học",
    ]);
    await user.click(open.getByRole("menuitem", { name: "Phát hành" }));

    expect(
      await screen.findByText("Chưa phát hành được “Practice set B”: chưa chọn đề."),
    ).toBeVisible();
    expect(school.sent).toEqual([]);
  });

  it("publishes a finished draft", async () => {
    school.course = draftCourse();
    const { user } = await opened();
    const open = await menu(user, "Thao tác với bài “Ready one”");
    await user.click(open.getByRole("menuitem", { name: "Phát hành" }));

    expect(await screen.findByText("Đã phát hành bài “Ready one”")).toBeVisible();
    expect(school.sent).toEqual([
      { path: `/teacher/lessons/${lessonId(1)}`, body: { status: "published" } },
    ]);
  });

  it("moves a lesson to the end of another unit", async () => {
    const { user } = await opened();
    const open = await menu(user, "Thao tác với bài “What skimming is for”");
    await user.click(open.getByRole("menuitem", { name: "Chuyển sang chương khác" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("combobox", { name: "Chương" })).toHaveTextContent(
      "2. True / False / Not Given",
    );
    await user.click(dialog.getByRole("button", { name: "Chuyển" }));

    await waitFor(() =>
      expect(order()[1]).toEqual([
        "True / False / Not Given",
        "Practice set A",
        "Practice set B",
        "What skimming is for",
      ]),
    );
    expect(school.sent[0]?.body).toEqual({ unitId: unitId(2) });
  });

  it("deletes a test lesson after saying what closes and what stays", async () => {
    const { user } = await opened();
    const open = await menu(user, "Thao tác với bài “Practice set A”");
    await user.click(open.getByRole("menuitem", { name: "Xoá bài học" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText(/Bài giao của đề sẽ đóng lại/)).toBeVisible();
    await user.click(dialog.getByRole("button", { name: "Xoá bài học" }));
    await waitFor(() => expect(school.deleted).toEqual([lessonId(3)]));
  });
});

describe("moving from the keyboard", () => {
  const grip = (title: string) =>
    screen.findByRole("button", { name: `Sắp xếp lại bài “${title}”` });

  async function settled() {
    await waitFor(() =>
      expect(document.querySelector("[data-grip-ready]")).not.toBeNull(),
    );
  }

  it("lifts a lesson, crosses into the next unit, sets it down and keeps focus on it", async () => {
    const { user } = await opened();
    await settled();
    (await grip("Unit 1 word list")).focus();
    await user.keyboard(" ");
    expect(screen.getByText("Đã nhấc “Unit 1 word list”.")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByText("Chương 2, bài 2.")).toBeInTheDocument();
    expect(document.querySelectorAll("[data-landing]")).toHaveLength(1);
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(school.sent).toEqual([
        {
          path: `/teacher/courses/${school.course.id}/outline`,
          body: {
            units: [
              { id: unitId(1), lessonIds: [lessonId(1)] },
              { id: unitId(2), lessonIds: [lessonId(3), lessonId(2), lessonId(4)] },
              { id: unitId(3), lessonIds: [] },
            ],
          },
        },
      ]),
    );
    expect(order()[1]).toEqual([
      "True / False / Not Given",
      "Practice set A",
      "Unit 1 word list",
      "Practice set B",
    ]);
    expect(await grip("Unit 1 word list")).toHaveFocus();
  });

  it("puts a lesson back on Escape, and sends nothing", async () => {
    const { user } = await opened();
    await settled();
    (await grip("What skimming is for")).focus();
    await user.keyboard("{Enter}{ArrowDown}{Escape}");

    expect(document.querySelector("[data-landing]")).toBeNull();
    expect(order()[0]).toEqual([
      "Skimming and scanning",
      "What skimming is for",
      "Unit 1 word list",
    ]);
    expect(school.sent).toEqual([]);
  });

  it("moves a unit with its lessons", async () => {
    const { user } = await opened();
    await settled();
    screen
      .getByRole("button", { name: /Sắp xếp lại chương “Skimming and scanning”$/ })
      .focus();
    await user.keyboard(" {ArrowDown}");
    expect(screen.getByText("Vị trí 2 trên 3.")).toBeInTheDocument();
    await user.keyboard(" ");

    await waitFor(() => expect(school.sent).toHaveLength(1));
    expect(order().map((one) => one[0])).toEqual([
      "True / False / Not Given",
      "Skimming and scanning",
      "Summary completion",
    ]);
  });

  it("goes back to the order it had, with a toast, when the new one is not saved", async () => {
    school.outlineRefusal = { status: 422, body: refused("OUTLINE_MISMATCH") };
    const { user } = await opened();
    await settled();
    (await grip("What skimming is for")).focus();
    await user.keyboard(" {ArrowDown} ");

    expect(
      await screen.findByText("Chưa lưu được thứ tự mới. Các bài đã trở về chỗ cũ."),
    ).toBeVisible();
    expect(order().slice(0, 2)).toEqual([
      ["Skimming and scanning", "What skimming is for", "Unit 1 word list"],
      ["True / False / Not Given", "Practice set A", "Practice set B"],
    ]);
    expect(school.course.units).toEqual(threeUnits());
  });
});
