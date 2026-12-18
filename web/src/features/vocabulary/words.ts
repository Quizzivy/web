import type { TFunction } from "i18next";
import { daysBetween } from "@/features/calendar/week";
import { ApiError } from "@/lib/api/errors";
import type { WordBulkResult, WordImportRow } from "./api";

/** formatPercent writes a whole percentage the way the reader's language does. */
export function formatPercent(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(value / 100);
}

/** assignedTo says which classes have a list: none, the one by name, or how many. */
export function assignedTo(classes: readonly string[], t: TFunction): string {
  const only = classes[0];
  if (only === undefined) return t("vocabulary.notAssigned");
  return classes.length === 1
    ? only
    : t("vocabulary.classes", { count: classes.length });
}

const ROW_REASONS: Readonly<Record<string, string>> = {
  TERM_EMPTY: "vocabulary.import.reason.TERM_EMPTY",
  TERM_TOO_LONG: "vocabulary.import.reason.TERM_TOO_LONG",
  PART_OF_SPEECH_UNKNOWN: "vocabulary.import.reason.PART_OF_SPEECH_UNKNOWN",
  MEANING_TOO_LONG: "vocabulary.import.reason.MEANING_TOO_LONG",
  EXAMPLE_TOO_LONG: "vocabulary.import.reason.EXAMPLE_TOO_LONG",
} satisfies Record<NonNullable<WordImportRow["reason"]>, string>;

/** rowReason says why a row was refused; a reason this build does not know reads as a row that could not be read. */
export function rowReason(row: WordImportRow, t: TFunction): string {
  return t(ROW_REASONS[row.reason ?? ""] ?? "vocabulary.import.reason.unknown", {
    value: row.partOfSpeech ?? "",
  });
}

const REFUSALS: Readonly<Record<string, string>> = {
  WORD_IMPORT_TOO_LARGE: "vocabulary.import.refusal.tooLarge",
  WORD_IMPORT_TOO_MANY_ROWS: "vocabulary.import.refusal.tooManyRows",
  WORD_IMPORT_EMPTY: "vocabulary.import.refusal.empty",
  WORD_IMPORT_FILE_UNREADABLE: "vocabulary.import.refusal.unreadable",
  CSV_NOT_UTF8: "vocabulary.import.refusal.notUtf8",
  XLSX_MACROS: "vocabulary.import.refusal.macros",
  XLSX_ENCRYPTED: "vocabulary.import.refusal.encrypted",
  WORD_LIST_FULL: "vocabulary.import.refusal.full",
};

/**
 * importRefusal says why the server would not read a file or a pasted text.
 * Every `413` is a file that is too large, whoever answered it.
 */
export function importRefusal(
  cause: unknown,
  source: "text" | "file",
  t: TFunction,
): string {
  if (!(cause instanceof ApiError)) return t("common.actionFailed");
  if (cause.status === 413) return t("vocabulary.import.refusal.tooLarge");
  if (cause.status === 429)
    return t("vocabulary.import.refusal.rateLimited", {
      count: cause.retryAfterSeconds ?? 60,
    });
  if (source === "text" && cause.code === "WORD_IMPORT_TOO_MANY_ROWS")
    return t("vocabulary.import.refusal.tooManyLines");
  if (source === "text" && cause.code === "WORD_IMPORT_EMPTY")
    return t("vocabulary.add.pasteRequired");
  const key = REFUSALS[cause.code];
  return key === undefined ? cause.message : t(key);
}

function namesIn(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) =>
    typeof item === "object" &&
    item !== null &&
    "name" in item &&
    typeof item.name === "string"
      ? [item.name]
      : [],
  );
}

/**
 * deleteRefusal says why a list was not deleted. One that is in use names the
 * reader's classes and lessons that have it, and counts other teachers'.
 */
export function deleteRefusal(cause: unknown, t: TFunction, locale: string): string {
  if (!(cause instanceof ApiError)) return t("common.actionFailed");
  if (cause.code !== "WORD_LIST_IN_USE") return cause.message;
  const join = new Intl.ListFormat(locale, { type: "conjunction" });
  const classes = namesIn(cause.details?.["classes"]);
  const lessons = namesIn(cause.details?.["lessons"]);
  const others = cause.details?.["others"];
  const elsewhere = typeof others === "number" && others > 0 ? others : 0;
  const lines: string[] = [];
  if (classes.length > 0)
    lines.push(t("vocabulary.list.inUseClasses", { classes: join.format(classes) }));
  if (lessons.length > 0)
    lines.push(t("vocabulary.list.inUseLessons", { lessons: join.format(lessons) }));
  if (elsewhere > 0)
    lines.push(
      t(
        lines.length === 0
          ? "vocabulary.list.inUseOthers"
          : "vocabulary.list.inUseAlso",
        { count: elsewhere },
      ),
    );
  return lines.length === 0 ? t("vocabulary.list.inUse") : lines.join(" ");
}

/** bulkFailures says, a reason a line, which words a bulk action did not reach. */
export function bulkFailures(result: WordBulkResult, t: TFunction): string | undefined {
  const counts = new Map<string, number>();
  for (const { reason } of result.failed)
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  if (counts.size === 0) return undefined;
  return [...counts]
    .map(([reason, count]) => t(`vocabulary.bulk.failed.${reason}`, { count }))
    .join(" · ");
}

/** daysSilent counts the days from a student's last practice to `today`, null when there was none; a day ahead of `today` counts as today. */
export function daysSilent(last: string | null, today: string): number | null {
  return last === null ? null : Math.max(0, daysBetween(last, today));
}

/** silence says how long ago a student practised. */
export function silence(days: number | null, t: TFunction): string {
  if (days === null) return t("vocabulary.classTab.never");
  if (days === 0) return t("learning.day.today");
  if (days === 1) return t("learning.day.yesterday");
  return t("learning.day.ago", { count: days });
}
