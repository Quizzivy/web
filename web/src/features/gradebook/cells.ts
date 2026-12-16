import type { TFunction } from "i18next";
import { dayMonth } from "@/lib/i18n/datetime";
import type { Locale } from "@/lib/i18n";
import type { GradebookCell } from "./api";
import { band, type Band } from "./bands";

/** CHIP is a grade chip's box: 56×28, rounded, tabular figures. */
export const CHIP =
  "inline-flex h-7 min-w-14 items-center justify-center rounded-sm px-1.5 text-sm font-medium tabular-nums";

/** CHIP_TONES are the deck's cell colours by band, and by pending or missing. */
export const CHIP_TONES: Record<Band | "pending" | "missing", string> = {
  good: "bg-success-soft text-success-ink",
  low: "bg-danger-soft text-danger-ink",
  plain: "text-fg",
  pending: "bg-warning-soft text-warning-ink",
  missing: "text-muted-fg border-ring border border-dashed",
};

/** percentText is a one-decimal figure as the viewer's language writes it: "92", "91,5". */
export function percentText(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
}

/**
 * cellLabel is what a cell shows: its percentage, "Pending", or "—" when
 * nothing is handed in.
 */
export function cellLabel(cell: GradebookCell, t: TFunction, locale: Locale): string {
  if (cell.state === "graded" && cell.percent !== null)
    return t("gradebook.percent", { value: percentText(cell.percent, locale) });
  if (cell.state === "pending") return t("gradebook.page.pending");
  return "—";
}

/**
 * cellTip is a cell's tooltip: "{score} / {max} · submitted {date}" for a
 * graded cell, with "1 attempt waiting for grading" after it when a later
 * attempt waits; "Waiting for grading"; or "Not submitted".
 */
export function cellTip(cell: GradebookCell, t: TFunction, locale: Locale): string {
  if (cell.state === "pending") return t("gradebook.page.tip.pending");
  if (cell.state === "missing" || cell.score === null || cell.max === null)
    return t("gradebook.page.tip.missing");
  const figure = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const graded = t("gradebook.page.tip.graded", {
    score: figure.format(cell.score),
    max: figure.format(cell.max),
    date: cell.submittedAt === null ? "—" : dayMonth(cell.submittedAt, locale),
  });
  return cell.awaitingGrading
    ? `${graded} · ${t("gradebook.page.tip.awaiting")}`
    : graded;
}

/** toneOf is a cell's chip colours: its band's when graded, else pending's or missing's. */
export function toneOf(cell: GradebookCell): string {
  if (cell.state === "graded" && cell.percent !== null)
    return CHIP_TONES[band(cell.percent)];
  return CHIP_TONES[cell.state === "pending" ? "pending" : "missing"];
}

/**
 * attemptHref is where a cell opens its attempt: the assignment's Students
 * tab with the attempt open (R4's `?tab=students&attempt=`).
 */
export function attemptHref(cell: GradebookCell): string | null {
  if (cell.attemptId === null || cell.state === "missing") return null;
  const query = new URLSearchParams({ tab: "students", attempt: cell.attemptId });
  return `/teacher/assignments/${cell.assignmentId}?${query.toString()}`;
}
