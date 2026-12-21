import type { TFunction } from "i18next";
import { ApiError } from "@/lib/api/errors";

/** namesIn reads the names of the people or things a refusal's details list. */
export function namesIn(value: unknown): string[] {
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

/** refusalOf is why a request failed: what the server said, or a general line when it said nothing. */
export function refusalOf(cause: unknown, t: TFunction): string {
  return cause instanceof ApiError ? cause.message : t("common.actionFailed");
}
