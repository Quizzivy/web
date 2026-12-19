import { z } from "zod";
import { LEARN_LEVELS } from "@/features/learning/levels";
import type { CourseCreate, LessonKind, UnitReleaseRule } from "./api";

/** LESSON_KINDS are the kinds a lesson may be, in the order the dialog lists them. */
export const LESSON_KINDS = [
  "reading",
  "video",
  "listening",
  "flashcards",
  "test",
] as const satisfies readonly LessonKind[];

/** RELEASE_RULES are the ways a unit may open, in the order the dialog lists them. */
export const RELEASE_RULES = [
  "open",
  "after_previous",
  "on_date",
] as const satisfies readonly UnitReleaseRule[];

/** TITLE_MAX and DESCRIPTION_MAX are the contract's lengths. */
export const TITLE_MAX = 160;
export const DESCRIPTION_MAX = 500;

/** courseSchema is the course dialog's fields as createCourse takes them; a message is the key of the line the field shows. */
export const courseSchema = z.object({
  title: z.string().trim().min(1, "courses.course.nameRequired").max(TITLE_MAX),
  level: z.enum(LEARN_LEVELS).nullable(),
  description: z
    .string()
    .trim()
    .max(DESCRIPTION_MAX)
    .transform((text) => (text === "" ? null : text)),
});

/** CourseInput is a course's title, level and description once they are valid. */
export type CourseInput = z.output<typeof courseSchema>;

/** unitSchema is the unit dialog's fields as addCourseUnit and updateCourseUnit take them: a date goes only with the rule that reads one. */
export const unitSchema = z.discriminatedUnion("releaseRule", [
  z.object({
    title: z.string().trim().min(1, "courses.unit.nameRequired").max(TITLE_MAX),
    releaseRule: z.literal("on_date"),
    releaseOn: z.string().min(1, "courses.unit.dateRequired"),
  }),
  z.object({
    title: z.string().trim().min(1, "courses.unit.nameRequired").max(TITLE_MAX),
    releaseRule: z.enum(["open", "after_previous"]),
  }),
]);

/** UnitInput is a unit's name and release once they are valid. */
export type UnitInput = z.output<typeof unitSchema>;

/** lessonSchema is the new lesson's kind and title as addCourseLesson takes them. */
export const lessonSchema = z.object({
  kind: z.enum(LESSON_KINDS),
  title: z.string().trim().min(1, "courses.lesson.titleRequired").max(TITLE_MAX),
});

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** CourseInputMatchesTheContract pins the course dialog's output to every field of createCourse's body. */
export type CourseInputMatchesTheContract = Expect<
  Equal<
    CourseInput,
    { [K in keyof Required<CourseCreate>]: Exclude<CourseCreate[K], undefined> }
  >
>;
