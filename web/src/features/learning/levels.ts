import type { components } from "@/lib/api/schema";

/** LearnLevel is the CEFR level of a word list or a course. */
export type LearnLevel = components["schemas"]["QuestionLevel"];

/** LEARN_LEVELS are the levels a word list or a course may have, lowest first. */
export const LEARN_LEVELS = [
  "pre_a1",
  "a1",
  "a2",
  "b1",
  "b2",
  "c1",
  "c2",
] as const satisfies readonly LearnLevel[];
