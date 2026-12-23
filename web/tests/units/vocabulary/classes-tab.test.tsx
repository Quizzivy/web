import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "@/components/ui/sonner";
import { useAuthStore } from "@/stores/auth";
import { serveSharing } from "../sharing/support";
import {
  DUC,
  LIST_PATH,
  classItem,
  listClass,
  listStudent,
  openVocabulary,
  refused,
  serveVocabulary,
  signIn,
  vocab,
  wordList,
} from "./support";

const CLASSES = `${LIST_PATH}?tab=classes`;
const idOf = (n: number) => `018f0000-0000-7000-8000-0000000000c${n}`;

type User = { click: (at: Element) => Promise<void> };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T03:00:00Z") });
  serveVocabulary();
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

async function act(user: User, klass: string, item: string) {
  const row = await rowOf(klass);
  await user.click(row.getByRole("button", { name: `Thao tác với lớp ${klass}` }));
  await user.click(
    within(await screen.findByRole("menu")).getByRole("menuitem", { name: item }),
  );
  return within(await screen.findByRole("dialog"));
}

async function assigning(user: User) {
  await user.click(await screen.findByRole("button", { name: "Giao cho lớp" }));
  return within(await screen.findByRole("dialog"));
}

describe("the tabs of a word list", () => {
  it("count the words and the teacher's classes, and keep the tab in the address", async () => {
    vocab.classes = [listClass(1, "TOEIC 600"), listClass(2, "TOEIC 750")];
    const { user, router } = openVocabulary(LIST_PATH);

    expect(await screen.findByRole("tab", { name: "Từ 3" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await user.click(await screen.findByRole("tab", { name: "Lớp và tiến độ 2" }));

    expect(await rowOf("TOEIC 600")).toBeDefined();
    expect(router.state.location.search).toBe("?tab=classes");
  });
});

describe("the classes that have the list", () => {
  it("say the average, who has not practised, and the settings, a row each", async () => {
    vocab.classes = [
      listClass(1, "TOEIC 600"),
      listClass(2, "TOEIC 750", {
        practisedThisWeek: 18,
        newWordsPerDay: 5,
        dailyReminder: false,
      }),
    ];
    openVocabulary(CLASSES);

    const first = await rowOf("TOEIC 600");
    expect(first.getByText("18 học viên")).toBeVisible();
    expect(
      first.getByRole("progressbar", { name: "Từ đã thuộc: TOEIC 600" }),
    ).toHaveAttribute("aria-valuenow", "61");
    expect(first.getByText("4 em chưa ôn tuần này")).toHaveClass("text-warning-ink");
    expect(first.getByText("10 từ mới mỗi ngày · nhắc trong app")).toBeVisible();
    const second = await rowOf("TOEIC 750");
    expect(second.getByText("Không em nào cần để ý")).toBeVisible();
    expect(second.getByText("5 từ mới mỗi ngày · không nhắc")).toBeVisible();
  });

  it("puts the figures under the name on a narrow page", async () => {
    vocab.classes = [listClass(1, "TOEIC 600"), listClass(2, "TOEIC 750")];
    openVocabulary(CLASSES, 332);

    const row = await rowOf("TOEIC 600");
    expect(row.getByText("4 em chưa ôn tuần này")).toBeVisible();
    expect(screen.queryByRole("columnheader", { name: "Cần để ý" })).toBeNull();
  });

  it("marks an archived class, which has nothing to edit", async () => {
    vocab.classes = [
      listClass(1, "TOEIC 600"),
      listClass(2, "TOEIC 750", { archived: true }),
    ];
    const { user } = openVocabulary(CLASSES);

    const row = await rowOf("TOEIC 750");
    expect(row.getByText("Đã lưu trữ")).toBeVisible();
    await user.click(row.getByRole("button", { name: "Thao tác với lớp TOEIC 750" }));
    const menu = within(await screen.findByRole("menu"));
    expect(menu.queryByRole("menuitem", { name: "Sửa" })).toBeNull();
    expect(menu.getByRole("menuitem", { name: "Bỏ giao" })).toBeVisible();
  });

  it("stay at the settings for a reader who may not read students", async () => {
    signIn({ less: ["people.students.read"] });
    vocab.classes = [
      listClass(1, "TOEIC 600", {
        students: null,
        practisedThisWeek: null,
        knownPercent: null,
      }),
    ];
    openVocabulary(CLASSES);

    const row = await rowOf("TOEIC 600");
    expect(row.getByText("10 từ mới mỗi ngày · nhắc trong app")).toBeVisible();
    expect(row.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Từ đã thuộc" })).toBeNull();
    expect(vocab.studentsAsked).toEqual([]);
  });

  it("offer nothing to change without the right to assign", async () => {
    signIn({ less: ["teaching.assignments.write"] });
    vocab.classes = [listClass(1, "TOEIC 600"), listClass(2, "TOEIC 750")];
    openVocabulary(CLASSES);

    expect((await rowOf("TOEIC 600")).queryByRole("button")).toBeNull();
    expect(screen.queryByRole("button", { name: "Giao cho lớp" })).toBeNull();
  });

  it("invite the first assignment when no class has the list", async () => {
    const { user } = openVocabulary(CLASSES);

    expect(await screen.findByText("Chưa giao cho lớp nào")).toBeVisible();
    await user.click(
      within(screen.getByRole("tabpanel")).getByRole("button", {
        name: "Giao cho lớp",
      }),
    );
    expect(await screen.findByRole("dialog")).toBeVisible();
  });

  it("can be asked for again when they do not load", async () => {
    vocab.classesStatus = 500;
    const { user } = openVocabulary(CLASSES);
    const failed = within(await screen.findByRole("alert"));
    expect(failed.getByText("Không tải được tiến độ")).toBeVisible();

    vocab.classesStatus = 200;
    vocab.classes = [listClass(1, "TOEIC 600"), listClass(2, "TOEIC 750")];
    await user.click(failed.getByRole("button", { name: "Thử lại" }));

    expect(await rowOf("TOEIC 600")).toBeDefined();
  });
});

describe("one class's students", () => {
  beforeEach(() => {
    vocab.classes = [listClass(1, "TOEIC 600"), listClass(2, "TOEIC 750")];
    vocab.students = [
      listStudent(1, "Trần Minh Anh", null),
      listStudent(2, "Lê Quốc Huy", "2026-12-06"),
      listStudent(3, "Vũ Ngọc Hân", "2026-12-17", {
        practisedThisWeek: true,
        wordsMet: 3,
        wordsKnown: 2,
      }),
    ];
  });

  it("open from the class's name, with the class in the address", async () => {
    const { user, router } = openVocabulary(CLASSES);
    const row = await rowOf("TOEIC 600");
    await user.click(row.getByRole("link"));

    const never = await rowOf("Trần Minh Anh");
    expect(router.state.location.search).toBe(`?tab=classes&class=${idOf(1)}`);
    expect(never.getByText("Chưa ôn lần nào")).toHaveClass("text-warning-ink");
    expect(never.getByText("0 / 3")).toBeVisible();
    expect((await rowOf("Lê Quốc Huy")).getByText("12 ngày trước")).toHaveClass(
      "text-warning-ink",
    );
    const lately = await rowOf("Vũ Ngọc Hân");
    expect(lately.getByText("hôm qua")).not.toHaveClass("text-warning-ink");
    expect(lately.getByText("3 từ")).toBeVisible();
    expect(screen.getByText("14 trên 18")).toBeVisible();

    await user.click(screen.getByRole("link", { name: "Tất cả lớp" }));
    expect(await rowOf("TOEIC 750")).toBeDefined();
  });

  it("narrow to the ones who have not practised this week", async () => {
    const { user, router } = openVocabulary(`${CLASSES}&class=${idOf(1)}`);
    await rowOf("Vũ Ngọc Hân");

    await user.click(screen.getByRole("button", { name: /^Chưa ôn tuần này/ }));

    await waitFor(() => expect(screen.queryByText("Vũ Ngọc Hân")).toBeNull());
    expect(screen.getByText("Trần Minh Anh")).toBeVisible();
    expect(vocab.studentsAsked.at(-1)).toContain("practised=false");
    expect(router.state.location.search).toContain("show=idle");
  });

  it("are searched by name, and say so when none matches", async () => {
    const { user, router } = openVocabulary(`${CLASSES}&class=${idOf(1)}`);
    await rowOf("Vũ Ngọc Hân");

    const search = screen.getByRole("searchbox", { name: "Tìm học viên" });
    await user.type(search, "Huy");
    await waitFor(() => expect(screen.queryByText("Vũ Ngọc Hân")).toBeNull());
    expect(await rowOf("Lê Quốc Huy")).toBeDefined();
    expect(vocab.studentsAsked.at(-1)).toContain("q=Huy");
    expect(router.state.location.search).toContain("q=Huy");

    await user.type(search, "zz");
    expect(await screen.findByText("Không có học viên nào khớp.")).toBeVisible();
  });

  it("show the word most of them forgot last, or a dash when there is none", async () => {
    vocab.stats = {
      studentsAssigned: 18,
      studentsPractising: 14,
      masteredPercent: 61,
      wordCount: 3,
      bands: { mastered: 1, learning: 1, hard: 1, notStarted: 0 },
      hardestWord: { id: idOf(9), term: "round trip", forgottenBy: 7 },
    };
    const { client } = openVocabulary(`${CLASSES}&class=${idOf(1)}`);

    expect(await screen.findByText("round trip")).toBeVisible();
    expect(screen.getByText("7 em vừa quên")).toBeVisible();

    vocab.stats = { ...vocab.stats, hardestWord: null };
    await client.invalidateQueries();
    await waitFor(() => expect(screen.queryByText("round trip")).toBeNull());
    expect(screen.getByText("Từ khó nhất").nextElementSibling).toHaveTextContent("—");
  });

  it("are written to one by one, in Messages", async () => {
    openVocabulary(`${CLASSES}&class=${idOf(1)}`);

    const row = await rowOf("Trần Minh Anh");
    expect(
      row.getByRole("link", { name: "Nhắn tin cho Trần Minh Anh" }),
    ).toHaveAttribute(
      "href",
      expect.stringContaining("018f0000-0000-7000-8000-0000000000d1"),
    );
  });

  it("are what the tab opens on when one class has the list", async () => {
    vocab.classes = [listClass(1, "TOEIC 600")];
    const { user } = openVocabulary(CLASSES);

    expect(await rowOf("Trần Minh Anh")).toBeDefined();
    expect(screen.queryByRole("link", { name: "Tất cả lớp" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Bỏ giao" }));
    expect(await screen.findByText("Bỏ giao cho lớp TOEIC 600?")).toBeVisible();
  });
});

describe("assigning the list", () => {
  beforeEach(() => {
    vocab.classes = [listClass(1, "TOEIC 600", { newWordsPerDay: 20 })];
    vocab.mine = [
      classItem(1, "TOEIC 600"),
      classItem(2, "TOEIC 750"),
      classItem(3, "IELTS Tối"),
      classItem(4, "Giao tiếp"),
    ];
  });

  it("adds the ticked classes and sends nothing about the one that has it", async () => {
    const { user, router } = openVocabulary(LIST_PATH);
    const dialog = await assigning(user);
    expect(dialog.getByText("Giao “Travel · Unit 4” cho lớp")).toBeVisible();
    const has = await dialog.findByRole("checkbox", { name: /TOEIC 600/ });
    expect(has).toBeDisabled();
    expect(dialog.getAllByRole("checkbox").at(-1)).toBe(has);

    await user.click(dialog.getByRole("checkbox", { name: /IELTS Tối/ }));
    await user.click(dialog.getByRole("checkbox", { name: /TOEIC 750/ }));
    expect(dialog.getByText("Đã chọn 2")).toBeVisible();
    await user.click(dialog.getByRole("button", { name: "15" }));
    await user.click(dialog.getByRole("switch", { name: "Nhắc lúc 19:00 hằng ngày" }));
    await user.click(dialog.getByRole("button", { name: "Giao cho 2 lớp" }));

    expect(await screen.findByText("Đã giao cho 2 lớp")).toBeVisible();
    expect(vocab.assigned).toEqual([
      { classIds: [idOf(3), idOf(2)], newWordsPerDay: 15, dailyReminder: false },
    ]);
    expect(vocab.settled).toEqual([]);
    expect(router.state.location.search).toBe("?tab=classes");
    expect(
      (await rowOf("TOEIC 600")).getByText("20 từ mới mỗi ngày · nhắc trong app"),
    ).toBeVisible();
  });

  it("starts at ten words a day with the reminder on, and says how long that takes", async () => {
    vocab.list = wordList({ wordCount: 28 });
    const { user } = openVocabulary(LIST_PATH);
    const dialog = await assigning(user);

    expect(dialog.getByRole("button", { name: "10" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      dialog.getByRole("switch", { name: "Nhắc lúc 19:00 hằng ngày" }),
    ).toBeChecked();
    expect(dialog.getByText(/học hết 28 từ mới trong 3 ngày/)).toBeVisible();
    await user.click(dialog.getByRole("button", { name: "5" }));
    expect(dialog.getByText(/học hết 28 từ mới trong 6 ngày/)).toBeVisible();
  });

  it("finds a class whatever its accents, and lists the ticked ones first after that", async () => {
    const { user } = openVocabulary(LIST_PATH);
    const dialog = await assigning(user);
    const search = dialog.getByRole("searchbox", { name: "Tìm lớp" });
    expect(search).toHaveFocus();
    await dialog.findByRole("checkbox", { name: /IELTS Tối/ });

    await user.type(search, "giao tiep");
    expect(dialog.getAllByRole("checkbox")).toHaveLength(1);
    await user.keyboard("{ArrowDown} ");
    await user.clear(search);

    const boxes = dialog.getAllByRole("checkbox");
    expect(boxes[0]).toBe(dialog.getByRole("checkbox", { name: /Giao tiếp/ }));
    expect(boxes[0]).toBeChecked();
    await user.type(search, "zzz");
    expect(dialog.getByText("Không có lớp nào khớp.")).toBeVisible();
  });

  it("asks for a class when none is ticked, and goes back to the search", async () => {
    const { user } = openVocabulary(LIST_PATH);
    const dialog = await assigning(user);

    await user.click(dialog.getByRole("button", { name: "Giao cho lớp" }));

    expect(dialog.getByRole("alert")).toHaveTextContent("Chọn ít nhất một lớp.");
    expect(dialog.getByRole("searchbox", { name: "Tìm lớp" })).toHaveFocus();
    expect(vocab.assigned).toEqual([]);
  });

  it("keeps the choice when the server refuses it", async () => {
    vocab.assignRefusal = { status: 409, body: refused("CLASS_ARCHIVED") };
    const { user } = openVocabulary(LIST_PATH);
    const dialog = await assigning(user);
    await user.click(await dialog.findByRole("checkbox", { name: /TOEIC 750/ }));
    await user.click(dialog.getByRole("button", { name: "Giao cho 1 lớp" }));

    expect(await dialog.findByRole("alert")).toHaveTextContent(/CLASS_ARCHIVED/);
    expect(dialog.getByRole("checkbox", { name: /TOEIC 750/ })).toBeChecked();
  });

  it("is open to a colleague who can only use the list", async () => {
    vocab.list = wordList({ access: "use", owner: DUC });
    openVocabulary(LIST_PATH);

    expect(await screen.findByRole("button", { name: "Giao cho lớp" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Tạo bản sao" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Thêm từ" })).toBeNull();
  });
});

describe("one class's own settings", () => {
  beforeEach(() => {
    vocab.classes = [listClass(1, "TOEIC 600"), listClass(2, "TOEIC 750")];
  });

  it("change for that class alone", async () => {
    const { user } = openVocabulary(CLASSES);
    const dialog = await act(user, "TOEIC 750", "Sửa");
    expect(dialog.getByText("Cài đặt của lớp TOEIC 750")).toBeVisible();

    await user.click(dialog.getByRole("button", { name: "20" }));
    await user.click(dialog.getByRole("button", { name: "Lưu thay đổi" }));

    const changed = await rowOf("TOEIC 750");
    expect(
      await changed.findByText("20 từ mới mỗi ngày · nhắc trong app"),
    ).toBeVisible();
    expect(vocab.settled).toEqual([
      { classId: idOf(2), body: { newWordsPerDay: 20, dailyReminder: true } },
    ]);
  });

  it("go with the list when it is taken away, once confirmed", async () => {
    const { user } = openVocabulary(CLASSES);
    const dialog = await act(user, "TOEIC 750", "Bỏ giao");
    expect(dialog.getByText(/Học tập của 18 học viên/)).toBeVisible();
    expect(vocab.taken).toEqual([]);

    await user.click(dialog.getByRole("button", { name: "Bỏ giao" }));

    expect(await screen.findByText("Đã bỏ giao cho lớp TOEIC 750")).toBeVisible();
    expect(vocab.taken).toEqual([idOf(2)]);
  });
});
