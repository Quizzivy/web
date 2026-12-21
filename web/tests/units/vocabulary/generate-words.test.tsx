import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { toast } from "@/components/ui/sonner";
import type { AiWord } from "@/features/ai/api";
import { useAuthStore } from "@/stores/auth";
import { contractJson } from "@tests/support/contractResponse";
import { server } from "@tests/support/server";
import { aiOn, BASE, month } from "../ai/support";
import { serveSharing } from "../sharing/support";
import {
  DUC,
  LIST_PATH,
  openVocabulary,
  refused,
  serveVocabulary,
  signIn,
  vocab,
  wordList,
} from "./support";

const ITEM = "Tạo từ văn bản";
const TEXT = "The airline cancelled our flight, so we had to rebook it at the desk.";

const WORDS: AiWord[] = [
  {
    term: "rebook",
    partOfSpeech: "verb",
    level: "b2",
    meaning: "đặt lại",
    example: "You can rebook online.",
  },
  {
    term: "fare",
    partOfSpeech: "noun",
    level: "b1",
    meaning: "giá vé",
    example: "The fare went up.",
  },
  {
    term: "at the desk",
    partOfSpeech: null,
    level: "a2",
    meaning: "tại quầy",
    example: "Ask at the desk.",
  },
];

let asked: unknown[];

beforeEach(() => {
  serveVocabulary();
  serveSharing();
  aiOn();
  signIn({ extra: ["ai.use"] });
  asked = [];
  server.use(
    http.post(`${BASE}/teacher/ai/words/generate`, async ({ request }) => {
      asked.push(await request.json());
      return contractJson("/teacher/ai/words/generate", "post", 200, {
        items: WORDS,
        usage: { credits: 200, left: 18600 },
      });
    }),
  );
  return () => {
    useAuthStore.setState({ user: null, accessToken: null });
    toast.dismiss();
  };
});

type User = { click: (at: Element) => Promise<void> };

async function menu(user: User) {
  await user.click(
    await screen.findByRole("button", { name: "Thao tác với danh sách" }),
  );
  return within(await screen.findByRole("menu"));
}

async function panel(user: User) {
  await user.click(await (await menu(user)).findByRole("menuitem", { name: ITEM }));
  return within(await screen.findByRole("dialog"));
}

async function found(user: User) {
  const dialog = await panel(user);
  fireEvent.change(dialog.getByLabelText("Văn bản"), { target: { value: TEXT } });
  await user.click(dialog.getByRole("button", { name: "Tìm từ" }));
  await dialog.findByText("rebook");
  return dialog;
}

describe("Generate from text in a list's menu", () => {
  it("is left out while the server has no assistant", async () => {
    aiOn({ ai: false });
    signIn({ extra: ["ai.use"] });
    const { user, client } = openVocabulary(LIST_PATH);
    await waitFor(() =>
      expect(client.getQueryData(["public-status"])).toMatchObject({ ai: false }),
    );

    const items = await menu(user);
    expect(items.getByRole("menuitem", { name: "Sửa thông tin" })).toBeVisible();
    expect(items.queryByRole("menuitem", { name: ITEM })).toBeNull();
  });

  it("is open to a colleague who can edit the list", async () => {
    vocab.list = wordList({ access: "edit", owner: DUC });
    const { user } = openVocabulary(LIST_PATH);

    expect(
      await (await menu(user)).findByRole("menuitem", { name: ITEM }),
    ).toBeVisible();
  });

  it("stays in the menu with the reason while the teacher is paused", async () => {
    aiOn({ usage: month({ paused: true }) });
    signIn({ extra: ["ai.use"] });
    const { user } = openVocabulary(LIST_PATH);

    const item = await (
      await menu(user)
    ).findByRole("menuitem", { name: /AI đang tạm dừng với tài khoản của bạn/ });
    expect(item).toHaveAttribute("aria-disabled", "true");
  });
});

describe("the words picked from a text", () => {
  it("are asked for with the text, the count, the level and the language of meanings", async () => {
    const { user } = openVocabulary(LIST_PATH);
    const dialog = await panel(user);
    expect(dialog.getByText("Tạo từ vựng từ một văn bản")).toBeVisible();
    expect(dialog.getByRole("button", { name: "Tìm từ" })).toBeDisabled();
    const text = dialog.getByLabelText("Văn bản");
    fireEvent.change(text, { target: { value: "a".repeat(8001) } });
    expect(dialog.getByText("Văn bản dài quá 8.000 ký tự")).toBeVisible();
    expect(dialog.getByRole("button", { name: "Tìm từ" })).toBeDisabled();

    fireEvent.change(text, { target: { value: TEXT } });
    await user.click(dialog.getByRole("button", { name: "12" }));
    await user.click(dialog.getByRole("button", { name: "A2" }));
    await user.click(dialog.getByRole("button", { name: "English" }));
    await user.click(dialog.getByRole("button", { name: "Tìm từ" }));

    await dialog.findByText("rebook");
    expect(asked).toEqual([
      { text: TEXT, count: 12, level: "a2", meaningLanguage: "en" },
    ]);
  });

  it("show the word, its part of speech and level, the meaning and the example", async () => {
    const { user } = openVocabulary(LIST_PATH);
    const dialog = await found(user);

    expect(dialog.getByText("động từ")).toBeVisible();
    expect(dialog.getByText("đặt lại")).toBeVisible();
    expect(dialog.getByText("You can rebook online.")).toBeVisible();
    expect(dialog.getByText("at the desk")).toBeVisible();
    expect(dialog.getByText("Đã chọn 3 trên 3")).toBeVisible();
  });

  it("are added one by one, a word the list has counted in the toast", async () => {
    server.use(
      http.post(`${BASE}/teacher/word-lists/:id/words`, async ({ request }) => {
        const body = (await request.json()) as { term: string };
        vocab.added.push(body);
        return body.term === "fare"
          ? contractJson(
              "/teacher/word-lists/{id}/words",
              "post",
              409,
              refused("WORD_EXISTS") as never,
            )
          : contractJson("/teacher/word-lists/{id}/words", "post", 201, {
              id: "018f0000-0000-7000-8000-000000000809",
              term: body.term,
              partOfSpeech: null,
              meaning: "",
              example: "",
              audioAssetId: null,
              audio: null,
            });
      }),
    );
    const { user } = openVocabulary(LIST_PATH);
    const dialog = await found(user);
    await user.click(
      dialog.getByRole("button", { name: "Thêm 3 từ vào Travel · Unit 4" }),
    );

    expect(
      await screen.findByText(
        "Đã thêm 2 từ vào Travel · Unit 4 · 1 từ đã có trong danh sách",
      ),
    ).toBeVisible();
    expect(vocab.added).toEqual(
      WORDS.map(({ term, partOfSpeech, meaning, example }) => ({
        term,
        partOfSpeech,
        meaning,
        example,
      })),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("that did not save stay in the panel, without the ones that did", async () => {
    let calls = 0;
    server.use(
      http.post(`${BASE}/teacher/word-lists/:id/words`, () => {
        calls += 1;
        return calls === 1
          ? contractJson("/teacher/word-lists/{id}/words", "post", 201, {
              id: "018f0000-0000-7000-8000-000000000809",
              term: "rebook",
              partOfSpeech: "verb",
              meaning: "",
              example: "",
              audioAssetId: null,
              audio: null,
            })
          : contractJson(
              "/teacher/word-lists/{id}/words",
              "post",
              409,
              refused("WORD_LIST_FULL") as never,
            );
      }),
    );
    const { user } = openVocabulary(LIST_PATH);
    const dialog = await found(user);
    await user.click(
      dialog.getByRole("button", { name: "Thêm 3 từ vào Travel · Unit 4" }),
    );

    expect(await dialog.findByText("The server says WORD_LIST_FULL.")).toBeVisible();
    expect(dialog.queryByText("rebook")).toBeNull();
    expect(dialog.getByText("at the desk")).toBeVisible();
    expect(calls).toBe(2);
  });
});
