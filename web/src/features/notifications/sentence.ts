import type { TFunction } from "i18next";

/** hasText and hasCount guard what a sentence is built from: a row that lacks it is not drawn. */
export function hasText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}
export function hasCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}
/** hasMoment is a time the sentence can write. */
export function hasMoment(value: unknown): value is string {
  return hasText(value) && Number.isFinite(new Date(value).getTime());
}

/**
 * literalSentence words `key` with every text in `params` put in as it is: a
 * name that looks like a template, a nested key or markup stays the name.
 */
export function literalSentence(
  key: string,
  params: Readonly<Record<string, string | number>>,
  t: TFunction,
) {
  const values: string[] = [];
  const opaque: Record<string, string | number> = Object.fromEntries(
    Object.entries(params).map(([name, value]) => {
      if (typeof value !== "string") return [name, value];
      const token = `\uE000quizzivy-notification:${values.length}\uE001`;
      values.push(value);
      return [name, token];
    }),
  );
  return t(key, { ...opaque, returnObjects: false, returnDetails: false }).replace(
    /\uE000quizzivy-notification:(\d+)\uE001/g,
    (token, index: string) => values[Number(index)] ?? token,
  );
}
