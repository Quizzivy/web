import { describe, expect, it } from "vitest";
import { promptLine } from "@/features/question-bank/promptLine";

const line = (prompt: string) => promptLine({ prompt });

describe("a question's prompt on one line", () => {
  it.each([
    [
      "bold and italics",
      "**Listen again** and write down the *two* landmarks",
      "Listen again and write down the two landmarks",
    ],
    [
      "a link",
      "Read [the notice](https://example.com/a) first.",
      "Read the notice first.",
    ],
    ["a blank", "She **has** {{1}} to *school* {{2}}.", "She has ___ to school ___."],
    [
      "a heading, paragraphs and a list",
      "## Part A\n\nChoose one:\n\n- go\n- went\n\n1. now",
      "Part A Choose one: go went now",
    ],
    ["a table and a strike", "| A | B |\n|---|---|\n| ~~c~~ | d |", "A B c d"],
    ["a picture and a line break", "Look:  \n![A red bus](bus.png)", "Look: A red bus"],
    ["tags the page strips", "Pick <b>one</b> word", "Pick one word"],
    ["an escape and an entity", "5 \\* 3 &amp; 2", "5 * 3 & 2"],
  ])("reads %s as plain text", (_what, prompt, expected) => {
    expect(line(prompt)).toBe(expected);
  });

  it.each([
    "She is a doctor.",
    "Which word means “quick”?",
    "2 x 3 = 6 (true or false?)",
    "Viết lại câu với từ a_an_the",
  ])("leaves %s alone", (prompt) => {
    expect(line(prompt)).toBe(prompt);
  });

  it("reads the plain text beside rich content as it is", () => {
    const promptContent = { format: "semantic_v1", blocks: [] };
    expect(
      promptLine({ prompt: "Write *exactly* this\n\nand [1]", promptContent }),
    ).toBe("Write *exactly* this and [1]");
  });

  it("is empty for a prompt with no words", () => {
    expect(line("  \n ")).toBe("");
    expect(line("---")).toBe("");
  });
});
