import { z } from "zod";
import type { TFunction } from "i18next";
import type { paths } from "@/lib/api/schema";

/** GRADEBOOK_CATEGORIES are the two kinds an assignment counts as, in the order the control lists them. */
export const GRADEBOOK_CATEGORIES = ["test", "homework"] as const;

/** WEIGHT_STEP is how far the weight's stepper moves at a press (DG-93). */
export const WEIGHT_STEP = 5;

/** WEIGHT_MAX is the largest weight the contract takes; 0 keeps a column out of the Final. */
export const WEIGHT_MAX = 100;

/**
 * gradebookSchema is how an assignment counts in the gradebook as the wizard
 * and the Settings card send it: a category and a whole weight from 0 to 100.
 */
export const gradebookSchema = z.object({
  category: z.enum(GRADEBOOK_CATEGORIES),
  weight: z.number().int().min(0).max(WEIGHT_MAX),
});

/** GradebookValues is a category and a weight. */
export type GradebookValues = z.infer<typeof gradebookSchema>;

/** GradebookCategory is test or homework. */
export type GradebookCategory = GradebookValues["category"];

/** DEFAULT_GRADEBOOK is a new assignment's, and every assignment's made before R9: a test, weight 10 (T-R9.1). */
export const DEFAULT_GRADEBOOK: GradebookValues = { category: "test", weight: 10 };

type GradebookRequest = NonNullable<
  paths["/teacher/assignments/{id}"]["patch"]["requestBody"]["content"]["application/json"]["gradebook"]
>;

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** Fails `tsc` when the form's values and the contract's request disagree. */
export type GradebookValuesMatchTheContract = Expect<
  Equal<GradebookValues, GradebookRequest>
>;

/** categoryLabel is the category's name: "Bài kiểm tra" or "Bài tập". */
export function categoryLabel(category: GradebookCategory, t: TFunction): string {
  return t(`gradebook.category.${category}`);
}

/** gradebookLine is the category and the weight as one line: "Bài kiểm tra · 10%". */
export function gradebookLine(values: GradebookValues, t: TFunction): string {
  return t("gradebook.share", {
    category: categoryLabel(values.category, t),
    weight: values.weight,
  });
}
