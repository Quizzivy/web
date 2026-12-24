import { describe, expect, it } from "vitest";
import { cell, rows, sheet } from "../../../scripts/i18n-review-sheet.mjs";
import { vi as strings } from "@tests/support/locales";

/** The sheet a native speaker reads (T-R11.13, scripts/i18n-review-sheet.mjs). */
function count(tree: object): number {
  return Object.values(tree).reduce<number>(
    (total, value) => total + (typeof value === "string" ? 1 : count(value as object)),
    0,
  );
}

describe("the Vietnamese review sheet", () => {
  const list = rows();

  it("holds every string of the app, and the landing site's", () => {
    expect(list.filter((row) => row.surface !== "site")).toHaveLength(count(strings));
    expect(list.some((row) => row.surface === "site")).toBe(true);
    expect(list.filter((row) => row.en === "")).toEqual([]);
  });

  it("puts what a student reads during a test first", () => {
    const at = (key: string) => list.findIndex((row) => row.key === key);
    expect(at("takeTest.submitDialog.flagged")).toBeGreaterThanOrEqual(0);
    expect(at("takeTest.submitDialog.flagged")).toBeLessThan(at("builder.titleLabel"));
  });

  it("escapes a cell as the product's exports do", () => {
    expect(cell("= 1 + 1")).toBe("'= 1 + 1");
    expect(cell(" ＋84")).toBe("' ＋84");
    expect(cell('Nói "chào", rồi đi')).toBe('"Nói ""chào"", rồi đi"');
    expect(cell("Câu 1 = đúng")).toBe("Câu 1 = đúng");
  });

  it("is read by a spreadsheet as Vietnamese", () => {
    const text = sheet(list.slice(0, 1));
    expect(text.startsWith("\uFEFFOrder,Part,")).toBe(true);
    expect(text.split("\r\n")).toHaveLength(3);
  });
});
