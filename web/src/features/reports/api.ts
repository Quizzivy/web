import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type TeacherReport = components["schemas"]["TeacherReport"];
export type ReportKpi = components["schemas"]["ReportKpi"];
export type ReportWeek = TeacherReport["weekly"][number];
export type ReportSkill = TeacherReport["skills"][number];
export type WatchRow = TeacherReport["watchList"][number];
export type WatchReason = WatchRow["reason"];

/** The ranges Reports offers, in the menu's order. */
export const REPORT_RANGES = ["4w", "8w", "12w", "term"] as const;
export type ReportRange = (typeof REPORT_RANGES)[number];

/** The range the page opens on, and `getReports`' own default. */
export const DEFAULT_RANGE: ReportRange = "8w";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * classParam reads the address's `?class=`. A value that is not an id is
 * ignored, so the page reports on every class rather than the server's 400.
 */
export function classParam(value: string | null): string | null {
  return value !== null && UUID.test(value) ? value : null;
}

/** rangeParam reads the address's `?range=`, the default for anything else. */
export function rangeParam(value: string | null): ReportRange {
  return REPORT_RANGES.find((range) => range === value) ?? DEFAULT_RANGE;
}

/** weeksOf is the number of weeks a fixed range covers; null for the term. */
export function weeksOf(range: ReportRange): number | null {
  return range === "term" ? null : Number.parseInt(range);
}

/** getReports reads the report over one class, or every class, for a range. */
export function getReports(
  classId: string | null,
  range: ReportRange,
  signal?: AbortSignal,
) {
  const query: { classId?: string; range: ReportRange } = { range };
  if (classId !== null) query.classId = classId;
  return api("get", "/teacher/reports", signal ? { query, signal } : { query });
}

/**
 * reportQuery is the page's one read (T-R9.4): every card is filled from it.
 * Nothing polls it; it is read again when the window regains focus. While
 * another class or range is on its way the last report stays on show.
 */
export function reportQuery(classId: string | null, range: ReportRange) {
  return queryOptions({
    queryKey: ["teacher-reports", classId ?? "all", range],
    queryFn: ({ signal }) => getReports(classId, range, signal),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
  });
}

/** isNoCurrentTerm tells the answer of `range=term` while no term holds today. */
export function isNoCurrentTerm(error: unknown): boolean {
  return error instanceof ApiError && error.code === "NO_CURRENT_TERM";
}

/** isGone tells a class the caller cannot report on, or no longer can. */
export function isGone(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
