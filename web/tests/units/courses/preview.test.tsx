import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth";
import { serveSharing } from "../sharing/support";
import {
  course,
  COURSE_PATH,
  lesson,
  lessonId,
  openCourses,
  school,
  serveCourses,
  signIn,
  TEST_ID,
  unit,
} from "./support";

const VIDEO = {
  id: "018f0000-0000-7000-8000-0000000005a1",
  kind: "video" as const,
  url: "https://files.test/first.mp4",
  mimeType: "video/mp4" as const,
  bytes: 1_200_000,
  durationMs: 12_000,
  originalFilename: "skim.mp4",
  createdAt: "2026-12-17T03:00:00Z",
};

beforeEach(() => {
  serveCourses();
  serveSharing();
  signIn();
  return () => useAuthStore.setState({ user: null, accessToken: null });
});

async function previewing() {
  const view = openCourses(COURSE_PATH);
  await view.user.click(
    await screen.findByRole("button", { name: "Xem như học viên" }),
  );
  return { ...view, dialog: within(await screen.findByRole("dialog")) };
}

describe("a course seen as a student", () => {
  it("goes through its published lessons in order, and leaves the drafts out", async () => {
    school.lessons[lessonId(1)] = {
      body: {
        format: "semantic_v1",
        blocks: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Skimming is reading fast.", marks: [] }],
          },
        ],
      },
    };
    school.lessons[lessonId(2)] = {
      wordList: { id: lessonId(9), name: "Unit 1", wordCount: 18 },
    };
    school.lessons[lessonId(3)] = {
      test: { id: TEST_ID, title: "Practice set A", questionCount: 14 },
    };
    const { user, dialog } = await previewing();

    expect(await dialog.findByText("Skimming is reading fast.")).toBeVisible();
    expect(dialog.getByText("1 / 3")).toBeVisible();
    expect(
      dialog.getByText("Chương 1 · Skimming and scanning · Bài đọc"),
    ).toBeVisible();
    expect(dialog.getByRole("button", { name: "Bài trước" })).toBeDisabled();

    await user.click(dialog.getByRole("button", { name: "Bài sau" }));
    expect(await dialog.findByText("18 từ cần luyện")).toBeVisible();

    await user.click(dialog.getByRole("button", { name: "Bài sau" }));
    expect(
      await dialog.findByRole("button", { name: "Bắt đầu làm bài" }),
    ).toBeVisible();
    expect(dialog.getByText("14 câu hỏi")).toBeVisible();
    expect(dialog.getByRole("button", { name: "Bài sau" })).toBeDisabled();
    expect(dialog.queryByText("Practice set B")).toBeNull();
  });

  it("plays the video that came with the lesson, and reads the lesson again for a new address", async () => {
    school.course = course({
      units: [unit(1, "One", [lesson(1, "Scanning", { kind: "video" })])],
    });
    school.lessons[lessonId(1)] = { media: VIDEO };
    const { user, dialog } = await previewing();
    const video = await waitFor(() => {
      const found = document.querySelector("video");
      expect(found).toHaveAttribute("src", VIDEO.url);
      return found!;
    });
    expect(school.lessonReads).toBe(1);

    school.lessons[lessonId(1)] = {
      media: { ...VIDEO, url: "https://files.test/second.mp4" },
    };
    fireEvent.error(video);
    await user.click(await dialog.findByRole("button", { name: "Thử lại" }));

    await waitFor(() =>
      expect(document.querySelector("video")).toHaveAttribute(
        "src",
        "https://files.test/second.mp4",
      ),
    );
    expect(school.lessonReads).toBe(2);
  });

  it("says so when no lesson is out", async () => {
    school.course = course({
      units: [unit(1, "One", [lesson(1, "Scanning", { status: "draft" })])],
    });
    const { dialog } = await previewing();

    expect(await dialog.findByText(/Chưa có bài học nào được phát hành/)).toBeVisible();
    expect(dialog.queryByRole("button", { name: "Bài sau" })).toBeNull();
  });

  it("returns to the button it came from", async () => {
    const { user, dialog } = await previewing();
    await user.click(dialog.getAllByRole("button", { name: "Đóng" }).at(-1)!);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Xem như học viên" })).toHaveFocus(),
    );
  });
});
