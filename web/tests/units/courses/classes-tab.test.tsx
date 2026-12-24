import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "@/components/ui/sonner";
import { useAuthStore } from "@/stores/auth";
import { serveSharing } from "../sharing/support";
import {
  classId,
  course,
  COURSE_PATH,
  courseClass,
  courseProgress,
  lessonId,
  courseStudent,
  DUC,
  openCourses,
  school,
  serveCourses,
  signIn,
} from "./support";

const CLASSES = `${COURSE_PATH}?tab=classes`;

type User = ReturnType<typeof openCourses>["user"];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T03:00:00Z") });
  serveCourses();
  serveSharing();
  signIn();
  return () => {
    vi.useRealTimers();
    useAuthStore.setState({ user: null, accessToken: null });
    toast.dismiss();
  };
});

async function rowOf(name: string) {
  return within(await screen.findByRole("row", { name: new RegExp(`^${name}`) }));
}

async function act(user: User, name: string, item: string) {
  const row = await rowOf(name);
  await user.click(row.getByRole("button", { name: `Thao tác với lớp ${name}` }));
  await user.click(
    within(await screen.findByRole("menu")).getByRole("menuitem", { name: item }),
  );
  return within(await screen.findByRole("dialog"));
}

async function assigning(user: User) {
  await user.click(await screen.findByRole("button", { name: "Giao cho lớp" }));
  return within(await screen.findByRole("dialog"));
}

describe("the tabs of a course", () => {
  it("count the units and the teacher's classes, and keep the tab in the address", async () => {
    school.classes = [courseClass(1, "TOEIC 600"), courseClass(2, "TOEIC 750")];
    const { user, router } = openCourses(COURSE_PATH);

    expect(await screen.findByRole("tab", { name: "Chương 3" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await user.click(await screen.findByRole("tab", { name: "Lớp và tiến độ 2" }));

    expect(router.state.location.search).toBe("?tab=classes");
    expect(await screen.findByRole("table", { name: "Lớp và tiến độ" })).toBeVisible();
  });

  it("stay away until the course has a unit or a class", async () => {
    school.course = course({ units: [] });
    openCourses(COURSE_PATH);

    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("tab")).toBeNull();
  });
});

describe("the classes that have a course", () => {
  it("show their progress, who needs a look, and their start and pace", async () => {
    school.classes = [
      courseClass(1, "TOEIC 600"),
      courseClass(2, "TOEIC 750", { pace: "unit_per_week", needAttention: 0 }),
    ];
    openCourses(CLASSES);

    const first = await rowOf("TOEIC 600");
    expect(first.getByText("21%")).toBeVisible();
    expect(first.getByText("5 em cần để ý")).toBeVisible();
    expect(first.getByText("Bắt đầu 21/09/2026 · tự học theo sức")).toBeVisible();
    const second = await rowOf("TOEIC 750");
    expect(second.getByText("Bắt đầu 21/09/2026 · mỗi tuần một chương")).toBeVisible();
    expect(second.queryByText(/cần để ý$/)).not.toHaveTextContent(/^\d/);
  });

  it("stop at the settings for a reader who may not see students", async () => {
    signIn({ less: ["people.students.read"] });
    school.classes = [
      courseClass(1, "TOEIC 600", {
        students: null,
        averageCompletion: null,
        needAttention: null,
      }),
    ];
    openCourses(CLASSES);

    const row = await rowOf("TOEIC 600");
    expect(row.queryByRole("link")).toBeNull();
    expect(row.getByText("Bắt đầu 21/09/2026 · tự học theo sức")).toBeVisible();
    expect(school.studentsAsked).toEqual([]);
  });

  it("say what assigning brings while there are none", async () => {
    const { user } = openCourses(CLASSES);
    expect(await screen.findByText(/Tiến độ của từng em sẽ hiện ở đây/)).toBeVisible();

    const [, inTab] = screen.getAllByRole("button", { name: "Giao cho lớp" });
    await user.click(inTab!);
    expect(await screen.findByRole("dialog")).toBeVisible();
  });

  it("wait for a draft course to be published", async () => {
    school.course = course({ status: "draft" });
    openCourses(CLASSES);

    expect(await screen.findByText("Phát hành khoá học trước khi giao.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Giao cho lớp" })).toBeDisabled();
  });

  it("can be asked for again when they do not load", async () => {
    school.classesStatus = 500;
    const { user } = openCourses(CLASSES);
    const retry = await screen.findByRole("button", { name: "Thử lại" });

    school.classesStatus = 200;
    school.classes = [courseClass(1, "TOEIC 600"), courseClass(2, "TOEIC 750")];
    await user.click(retry);
    expect((await rowOf("TOEIC 600")).getByText("21%")).toBeVisible();
  });
});

describe("one class's students", () => {
  beforeEach(() => {
    school.classes = [courseClass(1, "TOEIC 600")];
    school.students = [
      courseStudent(1, "Lê Minh", {
        done: 0,
        reason: "not_started",
      }),
      courseStudent(2, "Trần Anh", { reason: "stuck", days: 9 }),
      courseStudent(3, "Phạm Thu", { reason: "behind_pace", unitsBehind: 2 }),
      courseStudent(4, "Đỗ Hà"),
      courseStudent(5, "Vũ Nam", { done: 4, lesson: null }),
    ];
  });

  it("head with three figures, then say where each one is and why they need a look", async () => {
    openCourses(CLASSES);

    expect(await screen.findByText("1 trên 3")).toBeVisible();
    expect(await screen.findByText("True / False / Not Given")).toBeVisible();
    expect(screen.getByText("trên 24 học viên")).toBeVisible();
    const stuck = await rowOf("Trần Anh");
    expect(stuck.getByText("3 / 4")).toBeVisible();
    expect(stuck.getByText("Practice set A")).toBeVisible();
    expect(stuck.getByText("Dừng ở bài này 9 ngày")).toBeVisible();
    expect((await rowOf("Lê Minh")).getByText("Chưa bắt đầu")).toBeVisible();
    expect(
      (await rowOf("Phạm Thu")).getByText("Chậm 2 chương so với lịch"),
    ).toBeVisible();
    expect((await rowOf("Đỗ Hà")).getByText("Đúng tiến độ")).toBeVisible();
    expect((await rowOf("Vũ Nam")).getByText("—")).toBeVisible();
  });

  it("put the status and the lesson on two lines of a narrow page", async () => {
    openCourses(CLASSES, 330);

    const stuck = await rowOf("Trần Anh");
    expect(stuck.getByText("Dừng ở bài này 9 ngày")).toBeVisible();
    expect(stuck.getByText("Đang học: Practice set A")).toBeVisible();
    expect((await rowOf("Vũ Nam")).queryByText(/Đang học/)).toBeNull();
  });

  it("narrow to the ones who need a look, and by name", async () => {
    const { user, router } = openCourses(CLASSES);
    await rowOf("Đỗ Hà");

    await user.click(screen.getByRole("button", { name: /^Cần để ý/ }));
    await waitFor(() => expect(screen.queryByText("Đỗ Hà")).toBeNull());
    expect(router.state.location.search).toContain("show=attention");
    await user.type(screen.getByRole("searchbox", { name: "Tìm học viên" }), "Trần");
    await waitFor(() => expect(screen.queryByText("Lê Minh")).toBeNull());
    const asked = new URLSearchParams(school.studentsAsked.at(-1));
    expect([asked.get("attention"), asked.get("q")]).toEqual(["true", "Trần"]);
  });

  it("wait for a start date still to come", async () => {
    school.classes = [courseClass(1, "TOEIC 600", { startsOn: "2026-12-19" })];
    openCourses(CLASSES);

    expect(await screen.findByText(/Khoá học bắt đầu ngày 19\/12\/2026/)).toBeVisible();
    expect(screen.queryByRole("table")).toBeNull();
    expect(school.studentsAsked).toEqual([]);
  });

  it("keep the filter when reached from the column beside the units", async () => {
    school.classes = [courseClass(1, "TOEIC 600"), courseClass(2, "TOEIC 750")];
    const { user, router } = openCourses(COURSE_PATH);

    await user.click(await screen.findByRole("link", { name: "Xem từng em" }));
    await user.click((await rowOf("TOEIC 750")).getByRole("link"));

    const at = new URLSearchParams(router.state.location.search);
    expect([at.get("class"), at.get("show")]).toEqual([classId(2), "attention"]);
    await waitFor(() =>
      expect(school.studentsAsked.at(-1)).toContain("attention=true"),
    );
  });
});

describe("the column beside the units", () => {
  it("sums the classes up", async () => {
    openCourses(COURSE_PATH);

    const box = within(await screen.findByRole("region", { name: "Tiến độ" }));
    expect(await box.findByText("24")).toBeVisible();
    expect(box.getByText("21%")).toBeVisible();
    expect(box.getByText("Chương 2")).toBeVisible();
    expect(box.getByText("12 phút trước")).toBeVisible();
    expect(screen.getByRole("region", { name: "5 em cần để ý" })).toBeVisible();
  });

  it("has dashes and no one to look at before anyone starts", async () => {
    school.progress = courseProgress({
      students: 0,
      averageCompletion: null,
      currentUnitForMost: null,
      lastActivityAt: null,
      needAttention: 0,
    });
    openCourses(COURSE_PATH);

    const box = within(await screen.findByRole("region", { name: "Tiến độ" }));
    expect(await box.findAllByText("—")).toHaveLength(3);
    expect(screen.queryByRole("link", { name: "Xem từng em" })).toBeNull();
  });

  it("offers a retry of its own and leaves the units alone", async () => {
    school.progressStatus = 500;
    const { user } = openCourses(COURSE_PATH);
    const box = within(await screen.findByRole("region", { name: "Tiến độ" }));
    const retry = await box.findByRole("button", { name: "Thử lại" });
    expect(screen.getByRole("region", { name: "Skimming and scanning" })).toBeVisible();

    school.progressStatus = 200;
    await user.click(retry);
    expect(await box.findByText("21%")).toBeVisible();
  });

  it("stays away from a reader who may not see students", async () => {
    signIn({ less: ["people.students.read"] });
    openCourses(COURSE_PATH);

    await screen.findByRole("region", { name: "Skimming and scanning" });
    expect(screen.queryByRole("region", { name: "Tiến độ" })).toBeNull();
  });
});

describe("the bar of who finished a lesson", () => {
  const bars = () => screen.queryAllByRole("progressbar", { name: /đã học xong/ });

  beforeEach(() => {
    school.progress = courseProgress({
      lessons: [
        { id: lessonId(1), done: 24 },
        { id: lessonId(2), done: 0 },
        { id: lessonId(3), done: 18 },
      ],
    });
  });

  it("is on each published lesson, out of every student of the course", async () => {
    openCourses(COURSE_PATH);

    const set = await screen.findByRole("progressbar", {
      name: "18/24 học viên đã học xong Practice set A",
    });
    expect(set).toHaveAttribute("aria-valuenow", "75");
    expect(screen.getByText("18/24")).toBeVisible();
    expect(screen.getByText("0/24")).toBeVisible();
    expect(bars()).toHaveLength(3);
    const draft = screen.getByRole("link", { name: "Practice set B" });
    expect(
      within(draft.closest("li")!).queryByRole("progressbar"),
    ).not.toBeInTheDocument();
  });

  it("stays away while no student has the course", async () => {
    school.progress = courseProgress({
      students: 0,
      lessons: [{ id: lessonId(1), done: 0 }],
    });
    openCourses(COURSE_PATH);

    const box = within(await screen.findByRole("region", { name: "Tiến độ" }));
    expect(await box.findByText("0")).toBeVisible();
    expect(bars()).toHaveLength(0);
  });

  it("stays away from a reader who may not see students", async () => {
    signIn({ less: ["people.students.read"] });
    openCourses(COURSE_PATH);

    await screen.findByRole("region", { name: "Skimming and scanning" });
    expect(bars()).toHaveLength(0);
  });
});

describe("assigning a course", () => {
  it("gives it to the ticked classes from a day, at a pace, and shows them", async () => {
    const { user, router } = openCourses(COURSE_PATH);
    const dialog = await assigning(user);
    await user.click(await dialog.findByRole("checkbox", { name: /TOEIC 600/ }));
    await user.click(dialog.getByRole("button", { name: "Mỗi tuần một chương" }));

    expect(dialog.getByText(/Chương 2 mở từ 25\/12\/2026/)).toBeVisible();
    await user.click(dialog.getByRole("button", { name: "Giao cho 1 lớp" }));

    expect(await screen.findByText("Đã giao cho 1 lớp")).toBeVisible();
    expect(school.sent.at(-1)?.body).toEqual({
      classIds: [classId(1)],
      startsOn: "2026-12-18",
      pace: "unit_per_week",
    });
    expect(router.state.location.search).toBe("?tab=classes");
  });

  it("is open to a colleague who can only use the course", async () => {
    school.course = course({ access: "use", owner: DUC });
    const { user } = openCourses(COURSE_PATH);
    expect((await assigning(user)).getByText("Giao khoá học cho lớp")).toBeVisible();
  });

  it("is not offered without the permission", async () => {
    signIn({ less: ["teaching.assignments.write"] });
    openCourses(COURSE_PATH);
    await screen.findByRole("button", { name: "Xem như học viên" });
    expect(screen.queryByRole("button", { name: "Giao cho lớp" })).toBeNull();
  });
});

describe("one class's own settings", () => {
  beforeEach(() => {
    school.classes = [courseClass(1, "TOEIC 600"), courseClass(2, "TOEIC 750")];
  });

  it("change for that class alone", async () => {
    const { user } = openCourses(CLASSES);
    const dialog = await act(user, "TOEIC 750", "Sửa");
    expect(dialog.getByText(/Chương nào học viên đã mở thì vẫn mở/)).toBeVisible();

    await user.click(dialog.getByRole("button", { name: "Mỗi tuần một chương" }));
    await user.click(dialog.getByRole("button", { name: "Lưu thay đổi" }));

    const changed = await rowOf("TOEIC 750");
    expect(await changed.findByText(/mỗi tuần một chương/)).toBeVisible();
    expect(school.sent.at(-1)).toEqual({
      path: `/teacher/courses/${school.course.id}/classes/${classId(2)}`,
      body: { startsOn: "2026-09-21", pace: "unit_per_week" },
    });
  });

  it("go with the course when it is taken away, once confirmed", async () => {
    const { user } = openCourses(CLASSES);
    const dialog = await act(user, "TOEIC 750", "Bỏ giao");
    expect(dialog.getByText(/Học tập của 24 học viên/)).toBeVisible();
    expect(school.deleted).toEqual([]);

    await user.click(dialog.getByRole("button", { name: "Bỏ giao" }));

    expect(await screen.findByText("Đã bỏ giao cho lớp TOEIC 750")).toBeVisible();
    expect(school.deleted).toEqual([classId(2)]);
  });
});
