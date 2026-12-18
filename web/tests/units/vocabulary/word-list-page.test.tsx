import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "@/components/ui/sonner";
import { useAuthStore } from "@/stores/auth";
import { serveSharing } from "../sharing/support";
import {
  DUC,
  LIST_PATH,
  OTHER_LIST_ID,
  listClass,
  listSummary,
  openVocabulary,
  refused,
  serveVocabulary,
  signIn,
  vocab,
  wordList,
  wordRow,
} from "./support";

const RECORDING = {
  id: "018f0000-0000-7000-8000-0000000000f1",
  kind: "audio",
  url: "https://media.test/fare.mp3",
  mimeType: "audio/mpeg",
  bytes: 20_480,
  durationMs: 1200,
  originalFilename: "fare.mp3",
  createdAt: "2026-12-10T03:00:00Z",
} as const;

beforeEach(() => {
  serveVocabulary();
  serveSharing();
  signIn();
  return () => {
    useAuthStore.setState({ user: null, accessToken: null });
    vi.unstubAllGlobals();
    toast.dismiss();
  };
});

async function row(term: string) {
  const word = await screen.findByText(term);
  return within(word.closest("[role=row], tr") as HTMLElement);
}

async function menu(user: { click: (at: Element) => Promise<void> }, name: string) {
  await user.click(await screen.findByRole("button", { name }));
  return within(await screen.findByRole("menu"));
}

function speaks() {
  const said: string[] = [];
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      lang = "";
      readonly text: string;
      constructor(text: string) {
        this.text = text;
      }
    },
  );
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => [],
    cancel: () => undefined,
    speak: (one: { text: string }) => said.push(one.text),
  });
  return said;
}

function given() {
  vocab.classes = [listClass(1, "TOEIC 600"), listClass(2, "TOEIC 750")];
  vocab.words = [
    wordRow(1, "departure", { knownPercent: 80, band: "mastered" }),
    wordRow(2, "fare", { knownPercent: 20, band: "hard" }),
    wordRow(3, "get on", { knownPercent: 0, band: "not_started" }),
  ];
}

describe("a list's words", () => {
  it.each([
    [880, ["Từ", "Nghĩa", "Ví dụ", "Học viên đã thuộc"]],
    [879, ["Từ", "Nghĩa", "Học viên đã thuộc"]],
    [599, ["Từ", "Nghĩa"]],
  ])("have their columns at %ipx of content", async (width, columns) => {
    given();
    openVocabulary(LIST_PATH, width);
    await row("fare");

    const headers = screen
      .getAllByRole("columnheader")
      .map((one) => one.textContent)
      .filter((name) => name !== "");
    expect(headers).toEqual(expect.arrayContaining(columns));
    for (const gone of ["Ví dụ", "Học viên đã thuộc"])
      expect(headers.includes(gone)).toBe(columns.includes(gone));
  });

  it("put the example and the progress under the meaning where they have no column", async () => {
    given();
    openVocabulary(LIST_PATH, 599);

    const fare = await row("fare");
    expect(fare.getByText("Example 2.")).toBeVisible();
    expect(fare.getByText(/20% đã thuộc/)).toBeVisible();
    expect(fare.getByText("Khó")).toBeVisible();
    expect(fare.queryByRole("progressbar")).toBeNull();
  });

  it("show who knows them as bars, and say hard and not started in words", async () => {
    given();
    openVocabulary(LIST_PATH);

    const bar = (await row("departure")).getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "80");
    const fare = await row("fare");
    expect(fare.getByRole("progressbar").innerHTML).toBe(
      bar.innerHTML.replace("80%", "20%"),
    );
    expect(fare.getByText("Khó")).toBeVisible();
    const fresh = await row("get on");
    expect(fresh.getByText("Chưa học")).toBeVisible();
    expect(fresh.queryByRole("progressbar")).toBeNull();
  });

  it("read a dash while no class has the list, with no progress card", async () => {
    vocab.words = [wordRow(1, "departure", { knownPercent: null, band: null })];
    openVocabulary(LIST_PATH);

    expect((await row("departure")).getByText("—")).toBeVisible();
    expect(screen.getByText("3 từ · A2 · Chưa giao cho lớp nào")).toBeVisible();
    expect(screen.queryByRole("group", { name: "Lọc theo tiến độ" })).toBeNull();
  });

  it("can be heard from their row", async () => {
    const said = speaks();
    const { user } = openVocabulary(LIST_PATH);

    await user.click(
      await screen.findByRole("button", { name: "Nghe phát âm “fare”" }),
    );
    expect(said).toEqual(["fare"]);

    const actions = await menu(user, "Thao tác với từ “get on”");
    await user.click(actions.getByRole("menuitem", { name: "Nghe phát âm" }));
    expect(said).toEqual(["fare", "get on"]);
  });

  it("play their own recording when they have one, also in the dialog that edits them", async () => {
    const said = speaks();
    const played: string[] = [];
    vi.stubGlobal(
      "Audio",
      class extends EventTarget {
        readonly src: string;
        constructor(src: string) {
          super();
          this.src = src;
        }
        play() {
          played.push(this.src);
          return Promise.resolve();
        }
      },
    );
    vocab.words = [
      wordRow(2, "fare", { audioAssetId: RECORDING.id, audio: RECORDING }),
    ];
    const { user } = openVocabulary(LIST_PATH);

    await user.click(
      await screen.findByRole("button", { name: "Nghe phát âm “fare”" }),
    );
    expect(played).toEqual([RECORDING.url]);
    expect(said).toEqual([]);

    const actions = await menu(user, "Thao tác với từ “fare”");
    await user.click(actions.getByRole("menuitem", { name: "Sửa từ" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("fare.mp3")).toBeVisible();
    expect(dialog.getByRole("button", { name: "Gỡ tệp âm thanh" })).toBeVisible();
  });

  it("have no way to be heard in a browser without a voice", async () => {
    vi.stubGlobal("SpeechSynthesisUtterance", undefined);
    const { user } = openVocabulary(LIST_PATH);

    const actions = await menu(user, "Thao tác với từ “fare”");
    expect(actions.getAllByRole("menuitem").map((one) => one.textContent)).toEqual([
      "Sửa từ",
      "Xoá từ",
    ]);
    expect(screen.queryByRole("button", { name: /Nghe phát âm/ })).toBeNull();
  });

  it("say there are none yet, with the button that adds one", async () => {
    vocab.list = wordList({ wordCount: 0 });
    const { user } = openVocabulary(LIST_PATH);

    const none = await screen.findByText("Chưa có từ nào trong danh sách này.");
    await user.click(
      within(none.parentElement!).getByRole("button", { name: "Thêm từ" }),
    );
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "Thêm từ vào “Travel · Unit 4”",
    );
  });

  it("can be asked for again when they could not load", async () => {
    vocab.wordsStatus = 500;
    const { user } = openVocabulary(LIST_PATH);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không tải được các từ.",
    );
    vocab.wordsStatus = 200;
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("fare")).toBeVisible();
  });
});

describe("a list's progress", () => {
  it("gives the average and four counts that add up to the list, the empty end of the bar being the words not started", async () => {
    given();
    openVocabulary(LIST_PATH);

    expect(await screen.findByText("Trung bình đã thuộc 58%")).toBeVisible();
    const legend = within(screen.getByRole("group", { name: "Lọc theo tiến độ" }));
    expect(legend.getAllByRole("button").map((one) => one.textContent)).toEqual([
      "Đã thuộc16",
      "Đang học10",
      "Khó2",
      "Chưa học4",
    ]);
    const bar = screen.getByRole("img", {
      name: "Đã thuộc 16, Đang học 10, Khó 2, Chưa học 4",
    });
    expect([...bar.children].map((one) => (one as HTMLElement).style.width)).toEqual([
      "50%",
      "31.25%",
      "6.25%",
    ]);
  });

  it("filters the table through the address, from its first page, and lets go when pressed again", async () => {
    given();
    const { user, router } = openVocabulary(`${LIST_PATH}?page=2`);
    const hard = await screen.findByRole("button", { name: /^Khó/ });

    await user.click(hard);

    await waitFor(() => expect(screen.queryByText("departure")).toBeNull());
    expect(hard).toHaveAttribute("aria-pressed", "true");
    expect(router.state.location.search).toBe("?band=hard");
    expect(new URLSearchParams(vocab.asked.at(-1)).get("page")).toBe("1");

    await user.click(hard);
    expect(await screen.findByText("departure")).toBeVisible();
    expect(hard).toHaveAttribute("aria-pressed", "false");
  });

  it("is neither asked for nor filtered by for a reader who may not see students", async () => {
    given();
    signIn({ less: ["people.students.read"] });
    openVocabulary(`${LIST_PATH}?band=hard`);

    expect(await screen.findByText("3 từ · A2 · 2 lớp")).toBeVisible();
    expect(await screen.findByText("departure")).toBeVisible();
    expect(vocab.statsAsked).toBe(0);
    expect(vocab.asked.every((search) => !search.includes("band"))).toBe(true);
  });
});

describe("acting on words", () => {
  it("moves the selected ones to another of the teacher's lists", async () => {
    vocab.lists = [
      listSummary(),
      listSummary({ id: OTHER_LIST_ID, name: "Travel · Unit 5" }),
    ];
    const { user } = openVocabulary(LIST_PATH);
    await user.click((await row("fare")).getByRole("checkbox"));
    await user.click((await row("get on")).getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Chuyển sang danh sách" }));

    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Chuyển 2 từ")).toBeVisible();
    await user.click(await dialog.findByRole("combobox"));
    expect(screen.getAllByRole("option").map((one) => one.textContent)).toEqual([
      "Travel · Unit 5",
    ]);
    await user.click(screen.getByRole("option", { name: "Travel · Unit 5" }));
    await user.click(dialog.getByRole("button", { name: "Chuyển" }));

    expect(
      await screen.findByText("Đã chuyển 2 từ sang “Travel · Unit 5”"),
    ).toBeVisible();
    expect(vocab.bulk).toEqual([
      {
        action: "move",
        wordIds: [wordRow(2, "").id, wordRow(3, "").id],
        targetListId: OTHER_LIST_ID,
      },
    ]);
  });

  it.each([
    [
      "Đặt lại tiến độ",
      "Đặt lại tiến độ của 1 từ?",
      "Học viên học lại những từ này từ đầu.",
      "reset_progress",
    ],
    ["Xoá", "Xoá 1 từ?", "Học viên mất tiến độ của những từ này.", "delete"],
  ])(
    "asks before “%s”, saying what students lose",
    async (name, title, body, action) => {
      const { user } = openVocabulary(LIST_PATH);
      await user.click((await row("fare")).getByRole("checkbox"));
      await user.click(screen.getByRole("button", { name }));

      const dialog = within(await screen.findByRole("dialog"));
      expect(dialog.getByText(title)).toBeVisible();
      expect(dialog.getByText(body)).toBeVisible();
      expect(vocab.bulk).toEqual([]);
      await user.click(dialog.getByRole("button", { name }));

      await waitFor(() =>
        expect(vocab.bulk).toEqual([{ action, wordIds: [wordRow(2, "").id] }]),
      );
    },
  );

  it("keeps the words it did not reach selected, and says why", async () => {
    vocab.bulkFailed = [{ wordId: wordRow(3, "").id, reason: "not_in_list" }];
    const { user } = openVocabulary(LIST_PATH);
    await user.click((await row("fare")).getByRole("checkbox"));
    await user.click((await row("get on")).getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Xoá" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Xoá" }),
    );

    expect(await screen.findByText("Đã xoá 1 từ")).toBeVisible();
    expect(screen.getByText("1 từ không còn trong danh sách")).toBeVisible();
    expect((await row("fare")).getByRole("checkbox")).not.toBeChecked();
    expect((await row("get on")).getByRole("checkbox")).toBeChecked();
  });

  it("deletes one from its row after asking, by its name", async () => {
    const { user } = openVocabulary(LIST_PATH);
    const actions = await menu(user, "Thao tác với từ “fare”");
    await user.click(actions.getByRole("menuitem", { name: "Xoá từ" }));

    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Xoá “fare”?")).toBeVisible();
    expect(dialog.getByText("Học viên mất tiến độ của từ này.")).toBeVisible();
    await user.click(dialog.getByRole("button", { name: "Xoá từ" }));

    expect(await screen.findByText("Đã xoá “fare”")).toBeVisible();
  });
});

describe("what a reader may do with a list", () => {
  it("is everything for its owner", async () => {
    const { user } = openVocabulary(LIST_PATH);
    expect(await screen.findByRole("button", { name: "Thêm từ" })).toBeVisible();

    const actions = await menu(user, "Thao tác với danh sách");
    expect(actions.getAllByRole("menuitem").map((one) => one.textContent)).toEqual([
      "Chia sẻ",
      "Sửa thông tin",
      "Xoá danh sách",
    ]);
    expect(screen.queryByText(/không sửa được/)).toBeNull();
  });

  it("is opening and copying with Can use", async () => {
    vocab.list = wordList({ access: "use", owner: DUC });
    const { user } = openVocabulary(LIST_PATH);

    expect(
      await screen.findByText("Bạn xem được danh sách này nhưng không sửa được."),
    ).toBeVisible();
    expect(screen.getByText(DUC.name)).toBeVisible();
    await row("fare");
    expect(screen.queryByRole("checkbox")).toBeNull();
    for (const name of [/Thêm từ/, /Thao tác/])
      expect(screen.queryByRole("button", { name })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Tạo bản sao" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Tạo bản sao",
      }),
    );
    expect(
      await screen.findByText("Đã tạo bản sao trong Từ vựng của bạn"),
    ).toBeVisible();
    expect(vocab.copied).toBe(1);
  });

  it("is everything but sharing, deleting and moving words away with Can edit", async () => {
    vocab.list = wordList({ access: "edit", owner: DUC });
    const { user } = openVocabulary(LIST_PATH);

    expect(
      await screen.findByText("Thay đổi của bạn được lưu vào danh sách của Đức."),
    ).toBeVisible();
    await user.click((await row("fare")).getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Đặt lại tiến độ" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Chuyển sang danh sách" })).toBeNull();

    const actions = await menu(user, "Thao tác với danh sách");
    expect(actions.getAllByRole("menuitem").map((one) => one.textContent)).toEqual([
      "Tạo bản sao",
      "Sửa thông tin",
    ]);
  });
});

describe("the list itself", () => {
  it("takes a new name and level", async () => {
    const { user } = openVocabulary(LIST_PATH);
    const actions = await menu(user, "Thao tác với danh sách");
    await user.click(actions.getByRole("menuitem", { name: "Sửa thông tin" }));
    const dialog = within(await screen.findByRole("dialog"));
    const name = dialog.getByRole("textbox", { name: /Tên/ });
    expect(name).toHaveValue("Travel · Unit 4");
    expect(dialog.getByRole("button", { name: "A2" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.clear(name);
    await user.type(name, "Travel");
    await user.click(dialog.getByRole("button", { name: "A2" }));
    await user.click(dialog.getByRole("button", { name: "Lưu" }));

    expect(await screen.findByRole("heading", { name: "Travel" })).toBeVisible();
    expect(vocab.updated).toEqual([{ name: "Travel", level: null }]);
  });

  it("goes back to Vocabulary once deleted", async () => {
    const { user, router } = openVocabulary(LIST_PATH);
    const actions = await menu(user, "Thao tác với danh sách");
    await user.click(actions.getByRole("menuitem", { name: "Xoá danh sách" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Xoá danh sách “Travel · Unit 4”?")).toBeVisible();

    await user.click(dialog.getByRole("button", { name: "Xoá danh sách" }));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/teacher/vocabulary"),
    );
    expect(vocab.deleted).toBe(1);
  });

  it("is not deleted while it is in use, and names the classes and lessons", async () => {
    vocab.deleteRefusal = {
      status: 409,
      body: refused("WORD_LIST_IN_USE", {
        classes: [
          { id: "018f0000-0000-7000-8000-0000000000c1", name: "TOEIC 600" },
          { id: "018f0000-0000-7000-8000-0000000000c2", name: "TOEIC 750" },
        ],
        lessons: [{ id: "018f0000-0000-7000-8000-0000000000e1", name: "Unit 4" }],
        others: 2,
      }),
    };
    const { user } = openVocabulary(LIST_PATH);
    const actions = await menu(user, "Thao tác với danh sách");
    await user.click(actions.getByRole("menuitem", { name: "Xoá danh sách" }));
    const dialog = within(await screen.findByRole("dialog"));

    await user.click(dialog.getByRole("button", { name: "Xoá danh sách" }));

    const refusal = await dialog.findByRole("alert");
    expect(refusal).toHaveTextContent(
      "Chưa xoá được: danh sách đang được giao cho TOEIC 600 và TOEIC 750.",
    );
    expect(refusal).toHaveTextContent(/trong bài học Unit 4\./);
    expect(refusal).toHaveTextContent(/2 lớp hoặc bài học của giáo viên khác\./);
  });

  it("leads back to Vocabulary when it is gone", async () => {
    vocab.listStatus = 404;
    openVocabulary(LIST_PATH);

    expect(await screen.findByText("Không tìm thấy danh sách này")).toBeVisible();
    expect(screen.getByRole("link", { name: "Về Từ vựng" })).toHaveAttribute(
      "href",
      "/teacher/vocabulary",
    );
  });
});
