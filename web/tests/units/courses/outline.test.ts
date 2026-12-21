import { describe, expect, it } from "vitest";
import {
  landingPlace,
  moveLesson,
  moveUnit,
  outlineBody,
  stepLesson,
} from "@/features/courses/outline/outline";
import { lessonId, threeUnits, unitId } from "./support";

const L1 = lessonId(1);
const L2 = lessonId(2);
const L3 = lessonId(3);
const L4 = lessonId(4);
const always = () => true;

describe("a course's outline", () => {
  it("is sent with every unit and every lesson once, after a lesson crosses units", () => {
    const next = moveLesson(threeUnits(), L1, { unitId: unitId(2), index: 1 });

    expect(outlineBody(next)).toEqual({
      units: [
        { id: unitId(1), lessonIds: [L2] },
        { id: unitId(2), lessonIds: [L3, L1, L4] },
        { id: unitId(3), lessonIds: [] },
      ],
    });
  });

  it("moves a unit with its lessons", () => {
    const next = moveUnit(threeUnits(), unitId(1), 2);

    expect(outlineBody(next).units.map((unit) => unit.id)).toEqual([
      unitId(2),
      unitId(3),
      unitId(1),
    ]);
    expect(outlineBody(next).units[2]?.lessonIds).toEqual([L1, L2]);
  });

  it("is the same outline when nothing moved, or the place is not there", () => {
    const units = threeUnits();

    expect(moveLesson(units, L1, { unitId: unitId(1), index: 0 })).toBe(units);
    expect(moveLesson(units, L1, { unitId: unitId(8), index: 0 })).toBe(units);
    expect(moveLesson(units, lessonId(99), { unitId: unitId(1), index: 0 })).toBe(
      units,
    );
    expect(moveUnit(units, unitId(2), 1)).toBe(units);
    expect(moveUnit(units, unitId(8), 1)).toBe(units);
  });

  it("lands a lesson before or after the one under it, counting its own place out", () => {
    const units = threeUnits();

    expect(landingPlace(units, L1, L2, true)).toEqual({ unitId: unitId(1), index: 1 });
    expect(landingPlace(units, L1, L2, false)).toEqual({ unitId: unitId(1), index: 0 });
    expect(landingPlace(units, L2, L1, false)).toEqual({ unitId: unitId(1), index: 0 });
    expect(landingPlace(units, L1, L4, true)).toEqual({ unitId: unitId(2), index: 2 });
    expect(landingPlace(units, L1, lessonId(99), true)).toBeNull();
  });

  it("steps through every place of the open units, and stops at both ends", () => {
    const units = threeUnits();
    const seen = [];
    let at = { unitId: unitId(1), index: 0 };
    for (let n = 0; n < 7; n += 1) {
      at = stepLesson(units, L1, at, 1, always);
      seen.push([at.unitId, at.index]);
    }

    expect(seen).toEqual([
      [unitId(1), 1],
      [unitId(2), 0],
      [unitId(2), 1],
      [unitId(2), 2],
      [unitId(3), 0],
      [unitId(3), 0],
      [unitId(3), 0],
    ]);
    expect(stepLesson(units, L1, { unitId: unitId(1), index: 0 }, -1, always)).toEqual({
      unitId: unitId(1),
      index: 0,
    });
  });

  it("offers only the end of a closed unit", () => {
    const units = threeUnits();
    const closed = (id: string) => id !== unitId(2);

    expect(stepLesson(units, L1, { unitId: unitId(1), index: 1 }, 1, closed)).toEqual({
      unitId: unitId(2),
      index: 2,
    });
  });
});
