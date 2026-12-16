import { describe, expect, it } from "vitest";
import { domainHeights, labelShownFromEnd } from "@/components/shared/charts/bars";
import { classParam, rangeParam, weeksOf } from "@/features/reports/api";
import {
  change,
  chartDomain,
  percentText,
  REASONS,
  skillTone,
  weekLabel,
} from "@/features/reports/view";

describe("the report's figures", () => {
  it("write a percentage whole, and a dash for nothing to count", () => {
    expect(percentText(72.4)).toBe("72%");
    expect(percentText(88.5)).toBe("89%");
    expect(percentText(null)).toBe("—");
  });

  it("write a change with its sign, the minus sign for a fall, and none at zero or without one", () => {
    expect(change(4.2)).toEqual({ up: true, text: "+4" });
    expect(change(-3)).toEqual({ up: false, text: "−3" });
    expect(change(0.4)).toBeNull();
    expect(change(-0.4)).toBeNull();
    expect(change(0)).toBeNull();
    expect(change(null)).toBeNull();
  });

  it("name a week by its Monday", () => {
    expect(weekLabel("2025-09-22", "vi")).toBe("22/9");
    expect(weekLabel("2025-08-04", "vi")).toBe("4/8");
    expect(weekLabel("2025-09-22", "en")).toBe("22 Sep");
  });

  it("scale the weeks over their range rounded out to tens, ten apart at least", () => {
    expect(chartDomain([64, 66, 65, 69, 68, 71, 70, 74])).toEqual([60, 80]);
    expect(chartDomain([70, null, 70])).toEqual([70, 80]);
    expect(chartDomain([null, null])).toEqual([0, 100]);
    expect(domainHeights([64, null, 74, 60, 85], [60, 80])).toEqual([
      20, 0, 70, 0, 100,
    ]);
  });

  it("count a cadence back from the last column", () => {
    expect([0, 1, 2, 3, 4].map((index) => labelShownFromEnd(index, 4, 2))).toEqual([
      true,
      false,
      true,
      false,
      true,
    ]);
    expect([0, 1, 2].map((index) => labelShownFromEnd(index, 2, 1))).toEqual([
      true,
      true,
      true,
    ]);
  });

  it("colour a skill in warning below 65", () => {
    expect(skillTone(64.9)).toBe("warning");
    expect(skillTone(65)).toBe("accent");
  });

  it("give each reason the deck's icon and tone", () => {
    expect(
      Object.fromEntries(
        Object.entries(REASONS).map(([reason, look]) => [
          reason,
          [look.icon.displayName, look.tone],
        ]),
      ),
    ).toEqual({
      average_dropped: ["TrendingDown", "danger"],
      flagged_attempts: ["Flag", "danger"],
      missed_assignments: ["CircleAlert", "warning"],
      never_signed_in: ["UserX", "warning"],
    });
  });
});

describe("the report's address", () => {
  it("reads a class id and a range, and the defaults for anything else", () => {
    expect(classParam("018f0000-0000-7000-8000-0000000000c1")).toBe(
      "018f0000-0000-7000-8000-0000000000c1",
    );
    expect(classParam("lop-toi")).toBeNull();
    expect(classParam(null)).toBeNull();
    expect(["4w", "8w", "12w", "term", "3w", null].map(rangeParam)).toEqual([
      "4w",
      "8w",
      "12w",
      "term",
      "8w",
      "8w",
    ]);
    expect(["4w", "12w", "term"].map((range) => weeksOf(rangeParam(range)))).toEqual([
      4,
      12,
      null,
    ]);
  });
});
