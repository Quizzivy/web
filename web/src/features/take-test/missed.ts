import type { TFunction } from "i18next";
import { rangesOf } from "@/lib/ranges";
import type { Missed } from "./paper";

/** NOTHING_MISSED is a paper whose every answer the server has. */
export const NOTHING_MISSED: Missed = { waiting: 0, late: [], lost: [] };

/**
 * missedLines says, one sentence each, what became of answers that were not
 * saved when the paper ended: still on this device, received too late to
 * count, or never saved.
 */
export function missedLines(missed: Missed, t: TFunction): string[] {
  const lines: string[] = [];
  if (missed.waiting > 0)
    lines.push(t("takeTest.missed.waiting", { count: missed.waiting }));
  for (const fate of ["late", "lost"] as const) {
    const numbers = missed[fate];
    if (numbers.length > 0)
      lines.push(
        t(`takeTest.missed.${fate}`, {
          count: numbers.length,
          questions: rangesOf(numbers),
        }),
      );
  }
  return lines;
}
