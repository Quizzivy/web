import type { TFunction } from "i18next";
import { formatInTimeZone } from "date-fns-tz";
import type { Locale } from "@/lib/i18n";
import { getDisplayTimeZone } from "@/lib/i18n/datetime";
import type { Gradebook } from "./api";
import { percentText } from "./cells";

/** MAX_TABS is the most classes drawn as tabs; from the sixth they are one select. */
export const MAX_TABS = 5;

/** termName is the name of the term shown, or "All terms" when every term is. */
export function termName(data: Gradebook, t: TFunction): string {
  return data.term === null ? t("gradebook.page.allTerms") : data.term.name;
}

/**
 * gradebookSub is the heading's sentence: "{term} · final grade weights
 * tests {t}%, homework {h}%.", with "All terms" when every term is shown, or
 * the term's name alone when the class has no work in it.
 */
export function gradebookSub(data: Gradebook, t: TFunction, locale: Locale): string {
  const term = termName(data, t);
  if (data.columns.length === 0) return term;
  return t("gradebook.page.sub", {
    term,
    test: percentText(data.categoryShares.test, locale),
    homework: percentText(data.categoryShares.homework, locale),
  });
}

/**
 * currentTermOf is the id of the term shown when it holds `now` in the
 * display time zone, the one the term menu marks "Current", or null.
 */
export function currentTermOf(data: Gradebook, now: Date): string | null {
  if (data.term === null) return null;
  const day = formatInTimeZone(now, getDisplayTimeZone(), "yyyy-MM-dd");
  return data.term.startsOn <= day && day <= data.term.endsOn ? data.term.id : null;
}
