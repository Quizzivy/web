import type { TFunction } from "i18next";

/** formatPercent writes a whole percentage the way the reader's language does. */
export function formatPercent(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(value / 100);
}

/** assignedTo says which classes have a list or a course: none, the one by name, or how many. */
export function assignedTo(classes: readonly string[], t: TFunction): string {
  const only = classes[0];
  if (only === undefined) return t("learning.classes.none");
  return classes.length === 1
    ? only
    : t("learning.classes.count", { count: classes.length });
}
