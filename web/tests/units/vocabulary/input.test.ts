import { describe, expect, it } from "vitest";
import {
  EXAMPLE_MAX,
  MEANING_MAX,
  TERM_MAX,
  listNameOf,
  pastedRows,
  wordListSchema,
  wordSchema,
} from "@/features/vocabulary/input";

const WORD = {
  term: "fare",
  partOfSpeech: "noun",
  meaning: "",
  example: "",
  audioAssetId: null,
};

describe("a word's fields", () => {
  it("are trimmed, and an empty meaning or example is none", () => {
    expect(
      wordSchema.parse({
        ...WORD,
        term: "  fare ",
        meaning: " ",
        example: " Pay it. ",
      }),
    ).toEqual({ ...WORD, meaning: null, example: "Pay it." });
  });

  it("need a word, and stop at the contract's lengths", () => {
    const key = (value: object) =>
      wordSchema.safeParse({ ...WORD, ...value }).error?.issues[0]?.message;

    expect(key({ term: "   " })).toBe("vocabulary.word.required");
    expect(key({ term: "a".repeat(TERM_MAX) })).toBeUndefined();
    expect(key({ term: "a".repeat(TERM_MAX + 1) })).toBe("vocabulary.word.tooLong");
    expect(key({ meaning: "a".repeat(MEANING_MAX + 1) })).toBe(
      "vocabulary.word.tooLong",
    );
    expect(key({ example: "a".repeat(EXAMPLE_MAX + 1) })).toBe(
      "vocabulary.word.tooLong",
    );
  });
});

describe("a list's fields", () => {
  it("need a name and may have no level", () => {
    expect(wordListSchema.parse({ name: " Travel ", level: null })).toEqual({
      name: "Travel",
      level: null,
    });
    expect(wordListSchema.safeParse({ name: " ", level: "b1" }).success).toBe(false);
  });
});

describe("pastedRows", () => {
  it("splits a line at its first equals sign and makes the word a noun", () => {
    expect(pastedRows("fare = giá vé = tiền\nget on=lên xe")).toBe(
      "fare\tnoun\tgiá vé = tiền\nget on\tnoun\tlên xe",
    );
  });

  it("keeps a spreadsheet's columns, and fills only an empty part of speech", () => {
    expect(pastedRows("run\tverb\tchạy\tI run.\nfare\t\tgiá vé")).toBe(
      "run\tverb\tchạy\tI run.\nfare\tnoun\tgiá vé",
    );
  });

  it("keeps blank lines, so the server's row numbers are the text's lines", () => {
    expect(pastedRows("fare\r\n\r\nticket")).toBe("fare\tnoun\n\nticket\tnoun");
  });
});

describe("listNameOf", () => {
  it("is the file's name without its extension", () => {
    expect(listNameOf({ name: "travel-unit-5.XLSX" })).toBe("travel-unit-5");
    expect(listNameOf({ name: "unit 1.2.csv" })).toBe("unit 1.2");
  });
});
