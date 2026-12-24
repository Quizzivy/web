import { expect, it } from "vitest";
import { goesOn, scoreOptions } from "@/features/attempts/gradingKeys";
import { scoreOfKey } from "@/lib/bands";

const key = (code: string, shiftKey = false) => ({ code, shiftKey });

it("reads a digit as the score and Shift as the half point above it, on both rows of digits", () => {
  expect(scoreOfKey(key("Digit0"), 1)).toBe(0);
  expect(scoreOfKey(key("Digit1"), 1)).toBe(1);
  expect(scoreOfKey(key("Digit0", true), 1)).toBe(0.5);
  expect(scoreOfKey(key("Numpad7"), 9)).toBe(7);
  expect(scoreOfKey(key("Digit7", true), 9)).toBe(7.5);
});

it("reads no score from a key above the question's points: a key never rounds", () => {
  expect(scoreOfKey(key("Digit2"), 1)).toBeNull();
  expect(scoreOfKey(key("Digit1", true), 1)).toBeNull();
  expect(scoreOfKey(key("Digit9", true), 9)).toBeNull();
  expect(scoreOfKey(key("Digit1"), 10)).toBeNull();
  expect(scoreOfKey(key("KeyJ"), 9)).toBeNull();
});

it("has buttons in halves up to 4 points, whole scores up to 9, and none above", () => {
  expect(scoreOptions(0)).toEqual([0]);
  expect(scoreOptions(1)).toEqual([0, 0.5, 1]);
  expect(scoreOptions(1.25)).toEqual([0, 0.5, 1, 1.25]);
  expect(scoreOptions(4)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]);
  expect(scoreOptions(4.5)).toEqual([0, 1, 2, 3, 4, 4.5]);
  expect(scoreOptions(9)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(scoreOptions(9.5)).toEqual([]);
  expect(scoreOptions(10)).toEqual([]);
});

it("goes on with Enter from the page or the chosen score, and leaves every other control its own Enter", () => {
  document.body.innerHTML = `
    <button id="rail">Câu 1</button>
    <button id="chosen" data-score="1" aria-pressed="true">1</button>
    <button id="other" data-score="0" aria-pressed="false">0</button>
    <textarea id="comment" data-grading-comment></textarea>
    <input id="search" />
    <div role="dialog"><p id="dialog"></p></div>`;
  const pressed = (id: string | null, init: KeyboardEventInit = {}) => {
    let answer = false;
    const read = (event: KeyboardEvent) => (answer = goesOn(event));
    document.addEventListener("keydown", read, { once: true });
    (id === null ? document.body : document.getElementById(id)!).dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
    return answer;
  };
  expect(pressed(null)).toBe(true);
  expect(pressed("chosen")).toBe(true);
  expect(pressed(null, { repeat: true })).toBe(false);
  expect(pressed("other")).toBe(false);
  expect(pressed("rail")).toBe(false);
  expect(pressed("dialog")).toBe(false);
  expect(pressed("comment")).toBe(false);
  expect(pressed("comment", { ctrlKey: true })).toBe(true);
  expect(pressed("comment", { metaKey: true })).toBe(true);
  expect(pressed("search", { ctrlKey: true })).toBe(false);
  document.body.innerHTML = "";
});
