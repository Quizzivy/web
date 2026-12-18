import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth";
import {
  LIST_ID,
  LIST_PATH,
  importRow,
  imported,
  openVocabulary,
  refused,
  serveVocabulary,
  signIn,
  vocab,
} from "./support";

beforeEach(() => {
  serveVocabulary();
  signIn();
  return () => useAuthStore.setState({ user: null, accessToken: null });
});

async function openAdd() {
  const opened = openVocabulary(LIST_PATH);
  await opened.user.click(await screen.findByRole("button", { name: "Thêm từ" }));
  const dialog = within(await screen.findByRole("dialog"));
  return { ...opened, dialog };
}

const IMPORT = `/teacher/word-lists/${LIST_ID}/import`;

describe("adding words one by one", () => {
  it("keeps the dialog open, empty and on “Từ” for the next, and says how many the list has", async () => {
    const { user, dialog } = await openAdd();
    const term = dialog.getByRole("textbox", { name: "Từ" });
    expect(term).toHaveFocus();

    await user.type(term, "boarding pass");
    await user.type(
      dialog.getByRole("textbox", { name: /Nghĩa/ }),
      "thẻ lên máy bay{Enter}",
    );

    expect(
      await dialog.findByText("Đã thêm “boarding pass”. Danh sách có 4 từ."),
    ).toBeVisible();
    expect(term).toHaveValue("");
    expect(term).toHaveFocus();
    expect(dialog.getByRole("button", { name: "Xong" })).toBeVisible();

    await user.type(term, "customs{Enter}");
    expect(
      await dialog.findByText("Đã thêm “customs”. Danh sách có 5 từ."),
    ).toBeVisible();
    expect(vocab.added[0]).toEqual({
      term: "boarding pass",
      partOfSpeech: "noun",
      meaning: "thẻ lên máy bay",
      example: null,
      audioAssetId: null,
    });
  });

  it("says under the word that the list has it, and keeps what was typed", async () => {
    vocab.addRefusal = { status: 409, body: refused("WORD_EXISTS") };
    const { user, dialog } = await openAdd();
    const term = dialog.getByRole("textbox", { name: "Từ" });
    await user.type(term, "departure{Enter}");

    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "Từ này đã có trong danh sách.",
    );
    expect(term).toHaveValue("departure");
    expect(term).toHaveAccessibleDescription("Từ này đã có trong danh sách.");
  });

  it("edits one with the same fields, without the three ways, and closes", async () => {
    const { user } = openVocabulary(LIST_PATH);
    await user.click(
      await screen.findByRole("button", { name: "Thao tác với từ “fare”" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Sửa từ" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("textbox", { name: "Từ" })).toHaveValue("fare");
    expect(dialog.queryByRole("group", { name: "Cách thêm từ" })).toBeNull();

    const meaning = dialog.getByRole("textbox", { name: /Nghĩa/ });
    await user.clear(meaning);
    await user.type(meaning, "tiền vé");
    await user.click(dialog.getByRole("button", { name: "Lưu" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(vocab.changed).toEqual([
      {
        id: "018f0000-0000-7000-8000-000000000802",
        body: {
          term: "fare",
          partOfSpeech: "noun",
          meaning: "tiền vé",
          example: "Example 2.",
          audioAssetId: null,
        },
      },
    ]);
  });
});

describe("adding several words", () => {
  it("previews pasted lines with a reason on each row that stays out, and adds only after", async () => {
    vocab.importResult = imported({
      added: 29,
      skipped: 1,
      rejected: 2,
      rows: [
        importRow(1, "platform", { meaning: "sân ga" }),
        importRow(2, "departure", { outcome: "skipped" }),
        importRow(3, "", { outcome: "rejected", reason: "TERM_EMPTY" }),
        importRow(4, "cheap", {
          partOfSpeech: "adj/noun",
          outcome: "rejected",
          reason: "PART_OF_SPEECH_UNKNOWN",
        }),
      ],
      rowsTruncated: true,
    });
    const { user, dialog } = await openAdd();
    await user.click(dialog.getByRole("button", { name: "Dán nhiều từ" }));
    await user.type(
      dialog.getByRole("textbox", { name: "Mỗi dòng một từ" }),
      "platform = sân ga",
    );
    await user.click(dialog.getByRole("button", { name: "Xem trước" }));

    expect(
      await dialog.findByText("29 từ sẽ được thêm · 1 từ đã có · 2 dòng có lỗi"),
    ).toBeVisible();
    expect(
      within(dialog.getByRole("list", { name: "Các dòng đã đọc" }))
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual([
      "platformdanh từsân ga",
      "departuredanh từĐã có",
      "—danh từDòng 3: Ô từ còn trống",
      "cheap—Dòng 4: Không nhận ra từ loại “adj/noun”",
    ]);
    expect(dialog.getByText("và 28 từ nữa")).toBeVisible();
    expect(vocab.imports).toHaveLength(1);

    await user.click(dialog.getByRole("button", { name: "Thêm 29 từ" }));

    expect(await screen.findByText("Đã thêm 29 từ")).toBeVisible();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(vocab.imports.map((one) => [one.path, one.fields])).toEqual(
      ["true", "false"].map((preview) => [
        IMPORT,
        { preview, firstRowIsHeader: "false", text: "platform\tnoun\tsân ga" },
      ]),
    );
  });

  it("goes back from the preview to the text as it was", async () => {
    vocab.importResult = imported({ skipped: 1, rows: [importRow(1, "fare")] });
    const { user, dialog } = await openAdd();
    await user.click(dialog.getByRole("button", { name: "Dán nhiều từ" }));
    const text = () => dialog.getByRole("textbox", { name: "Mỗi dòng một từ" });
    await user.type(text(), "fare");
    await user.click(dialog.getByRole("button", { name: "Xem trước" }));

    expect(await dialog.findByText("Không có từ mới nào để thêm.")).toBeVisible();
    expect(dialog.getByRole("button", { name: "Thêm 0 từ" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.click(dialog.getByRole("button", { name: "Quay lại" }));

    expect(text()).toHaveValue("fare");
  });

  it("reads a file into the open list, with or without a header row", async () => {
    vocab.importResult = imported({ added: 1, rows: [importRow(1, "ticket")] });
    const { user, dialog } = await openAdd();
    await user.click(dialog.getByRole("button", { name: "Từ tệp" }));
    await user.click(dialog.getByRole("button", { name: "Xem trước" }));
    expect(await dialog.findByText("Chọn một tệp")).toBeVisible();

    await user.upload(
      document.querySelector<HTMLInputElement>("[role=dialog] input[type=file]")!,
      new File(["ticket"], "unit.csv", { type: "text/csv" }),
    );
    await user.click(dialog.getByRole("switch", { name: "Dòng đầu là tiêu đề" }));
    await user.click(dialog.getByRole("button", { name: "Xem trước" }));

    expect(await dialog.findByText("ticket")).toBeVisible();
    expect(vocab.imports).toEqual([
      {
        path: IMPORT,
        file: true,
        fields: { preview: "true", firstRowIsHeader: "false" },
      },
    ]);
  });

  it("refuses a file over 2 MB before sending it", async () => {
    const { user, dialog } = await openAdd();
    await user.click(dialog.getByRole("button", { name: "Từ tệp" }));
    await user.upload(
      document.querySelector<HTMLInputElement>("[role=dialog] input[type=file]")!,
      new File([new Uint8Array(2 * 1024 * 1024 + 1)], "big.csv", { type: "text/csv" }),
    );
    await user.click(dialog.getByRole("button", { name: "Xem trước" }));

    expect(await dialog.findByRole("alert")).toHaveTextContent("Tệp lớn hơn 2 MB.");
    expect(vocab.imports).toEqual([]);
  });
});
