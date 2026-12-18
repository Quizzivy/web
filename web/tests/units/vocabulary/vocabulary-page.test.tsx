import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth";
import { serveSharing } from "../sharing/support";
import {
  DUC,
  importRow,
  imported,
  OTHER_LIST_ID,
  LIST_PATH,
  listSummary,
  openVocabulary,
  refused,
  serveVocabulary,
  signIn,
  vocab,
} from "./support";

beforeEach(() => {
  serveVocabulary();
  serveSharing();
  signIn();
  return () => useAuthStore.setState({ user: null, accessToken: null });
});

const PATH = "/teacher/vocabulary";

async function card(name: string) {
  const link = await screen.findByRole("link", { name });
  return within(link.closest("article") as HTMLElement);
}

describe("the teacher's word lists", () => {
  it("are cards with their level, size, class and how much is mastered", async () => {
    openVocabulary(PATH);

    const travel = await card("Travel · Unit 4");
    expect(travel.getByText("A2")).toBeVisible();
    expect(travel.getByText("32 từ · TOEIC 600")).toBeVisible();
    expect(travel.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "58");
    expect(travel.getByText("58%")).toBeVisible();
    expect(screen.getByRole("link", { name: "Travel · Unit 4" })).toHaveAttribute(
      "href",
      LIST_PATH,
    );
  });

  it("count the classes past one, and read a dash when nothing can be said of them", async () => {
    vocab.lists = [
      listSummary({
        classes: [
          { id: "018f0000-0000-7000-8000-0000000000c1", name: "TOEIC 600" },
          { id: "018f0000-0000-7000-8000-0000000000c2", name: "TOEIC 750" },
        ],
      }),
      listSummary({
        id: OTHER_LIST_ID,
        name: "Office",
        level: null,
        classes: [],
        masteredPercent: null,
      }),
    ];
    openVocabulary(PATH);

    expect((await card("Travel · Unit 4")).getByText("32 từ · 2 lớp")).toBeVisible();
    const office = await card("Office");
    expect(office.getByText("32 từ · Chưa giao cho lớp nào")).toBeVisible();
    expect(office.getByText("—")).toBeVisible();
    expect(office.queryByRole("progressbar")).toBeNull();
  });

  it("say how many teachers a list is shared with", async () => {
    vocab.lists = [listSummary({ sharedWith: 2 })];
    openVocabulary(PATH);

    const travel = await card("Travel · Unit 4");
    expect(
      travel.getByRole("button", {
        name: "Đã chia sẻ với 2 giáo viên. Quản lý chia sẻ",
      }),
    ).toHaveTextContent("Đã chia sẻ · 2");
  });

  it("are searched by name, and a search with no match leads back to them all", async () => {
    const { user } = openVocabulary(PATH);
    await card("Travel · Unit 4");

    await user.type(
      screen.getByRole("searchbox", { name: "Tìm danh sách từ" }),
      "travle",
    );

    expect(
      await screen.findByText("Không có danh sách nào khớp với “travle”."),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Xoá tìm kiếm" }));
    expect(await screen.findByRole("link", { name: "Travel · Unit 4" })).toBeVisible();
  });

  it("say there are none yet, with the button that makes one", async () => {
    vocab.lists = [];
    const { user } = openVocabulary(PATH);

    const none = await screen.findByText("Chưa có danh sách từ nào.");
    expect(screen.queryByRole("searchbox")).toBeNull();
    await user.click(
      within(none.parentElement!).getByRole("button", { name: "Danh sách từ mới" }),
    );
    expect(await screen.findByRole("dialog")).toBeVisible();
  });

  it("can be asked for again when they could not load", async () => {
    vocab.listStatus = 500;
    const { user } = openVocabulary(PATH);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không tải được các danh sách từ.",
    );
    vocab.listStatus = 200;
    await user.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByRole("link", { name: "Travel · Unit 4" })).toBeVisible();
  });

  it("are shared from their card by their owner alone", async () => {
    vocab.lists = [
      listSummary(),
      listSummary({ id: OTHER_LIST_ID, name: "Office", owner: DUC }),
    ];
    const { user } = openVocabulary(PATH);

    expect((await card("Office")).queryByRole("button")).toBeNull();
    await user.click(
      (await card("Travel · Unit 4")).getByRole("button", { name: /Travel · Unit 4/ }),
    );
    expect(await screen.findByRole("dialog")).toHaveTextContent("Travel · Unit 4");
  });
});

describe("a new word list", () => {
  it("is made with a name and a level, and opens", async () => {
    const { user, router } = openVocabulary(PATH);
    await card("Travel · Unit 4");
    await user.click(screen.getByRole("button", { name: "Danh sách từ mới" }));
    const dialog = within(await screen.findByRole("dialog"));

    await user.click(dialog.getByRole("button", { name: "Tạo danh sách" }));
    expect(await dialog.findByText("Nhập tên danh sách")).toBeVisible();

    await user.type(dialog.getByRole("textbox", { name: /Tên/ }), "Travel · Unit 5");
    const levels = within(dialog.getByRole("group", { name: "Trình độ" }));
    expect(levels.getAllByRole("button").map((one) => one.textContent)).toEqual([
      "Pre-A1",
      "A1",
      "A2",
      "B1",
      "B2",
      "C1",
      "C2",
    ]);
    await user.click(levels.getByRole("button", { name: "B1" }));
    await user.click(dialog.getByRole("button", { name: "Tạo danh sách" }));

    await waitFor(() => expect(router.state.location.pathname).toBe(LIST_PATH));
    expect(vocab.created).toEqual([{ name: "Travel · Unit 5", level: "b1" }]);
  });

  it("is made from a file only after its preview, and opens", async () => {
    vocab.importResult = imported({ added: 24, rows: [importRow(2, "recycle")] });
    const { user, router } = openVocabulary(PATH);
    await card("Travel · Unit 4");
    await user.click(screen.getByRole("button", { name: "Nhập từ" }));
    const dialog = within(await screen.findByRole("dialog"));

    await user.upload(
      document.querySelector<HTMLInputElement>("[role=dialog] input[type=file]")!,
      new File(["word"], "environment-unit-5.csv", { type: "text/csv" }),
    );
    expect(dialog.getByRole("textbox", { name: /Tên/ })).toHaveValue(
      "environment-unit-5",
    );
    await user.click(dialog.getByRole("button", { name: "Xem trước" }));

    expect(await dialog.findByText("recycle")).toBeVisible();
    expect(router.state.location.pathname).toBe(PATH);
    await user.click(dialog.getByRole("button", { name: "Thêm 24 từ" }));

    await waitFor(() => expect(router.state.location.pathname).toBe(LIST_PATH));
    expect(vocab.imports.map((one) => [one.path, one.file, one.fields])).toEqual(
      ["true", "false"].map((preview) => [
        "/teacher/word-lists/import",
        true,
        { preview, firstRowIsHeader: "true", name: "environment-unit-5" },
      ]),
    );
  });

  it("is refused whole when the file is, and the file stays chosen", async () => {
    vocab.importRefusal = { status: 422, body: refused("WORD_IMPORT_TOO_MANY_ROWS") };
    const { user } = openVocabulary(PATH);
    await card("Travel · Unit 4");
    await user.click(screen.getByRole("button", { name: "Nhập từ" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.upload(
      document.querySelector<HTMLInputElement>("[role=dialog] input[type=file]")!,
      new File(["word"], "all-words.csv", { type: "text/csv" }),
    );

    await user.click(dialog.getByRole("button", { name: "Xem trước" }));

    expect(await dialog.findByRole("alert")).toHaveTextContent(
      /hơn 2\.000 dòng dữ liệu/,
    );
    expect(dialog.getByText("all-words.csv")).toBeVisible();
  });
});
