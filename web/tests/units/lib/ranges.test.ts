import { expect, it } from "vitest";
import { placesOf, rangesOf } from "@/lib/ranges";

it.each([
  [[], ""],
  [[3], "3"],
  [[3, 4], "3, 4"],
  [[1, 2, 3, 5], "1–3, 5"],
  [[1, 3, 4, 5, 6, 9, 10], "1, 3–6, 9, 10"],
])("writes %j as %j", (numbers, written) => {
  expect(rangesOf(numbers)).toBe(written);
});

it("places ids by their order on the paper, leaving out one that is not on it", () => {
  const all = [{ id: "a" }, { id: "b" }, { id: "c" }];
  expect(placesOf(all, ["c", "z", "a"])).toEqual([1, 3]);
});
