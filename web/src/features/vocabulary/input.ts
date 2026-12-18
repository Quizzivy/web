import { z } from "zod";
import type {
  PartOfSpeech,
  PracticeSettings,
  WordCreate,
  WordListCreate,
  WordListLevel,
} from "./api";

/** PARTS_OF_SPEECH are the parts a word may be, in the order the dialog lists them; the first is its own answer. */
export const PARTS_OF_SPEECH = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "phrasal_verb",
] as const satisfies readonly PartOfSpeech[];

/** LIST_LEVELS are the levels a list may have, lowest first. */
export const LIST_LEVELS = [
  "pre_a1",
  "a1",
  "a2",
  "b1",
  "b2",
  "c1",
  "c2",
] as const satisfies readonly WordListLevel[];

/** TERM_MAX, MEANING_MAX, EXAMPLE_MAX and LIST_NAME_MAX are the contract's lengths. */
export const TERM_MAX = 120;
export const MEANING_MAX = 300;
export const EXAMPLE_MAX = 500;
export const LIST_NAME_MAX = 120;

/** IMPORT_MAX_BYTES is the largest file of words the server reads, 2 MiB. */
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;

/** IMPORT_ACCEPT is what the file picker offers; the server reads the format from the bytes. */
export const IMPORT_ACCEPT =
  ".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** PASTE_MAX is how many characters a pasted text may hold. */
export const PASTE_MAX = 400_000;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "vocabulary.word.tooLong")
    .transform((text) => (text === "" ? null : text));

/** wordSchema is the word dialog's fields as addWord and updateWord take them; a message is the key of the line the field shows. */
export const wordSchema = z.object({
  term: z
    .string()
    .trim()
    .min(1, "vocabulary.word.required")
    .max(TERM_MAX, "vocabulary.word.tooLong"),
  partOfSpeech: z.enum(PARTS_OF_SPEECH).nullable(),
  meaning: optionalText(MEANING_MAX),
  example: optionalText(EXAMPLE_MAX),
  audioAssetId: z.string().nullable(),
});

/** WordInput is a word the dialog may send. */
export type WordInput = z.output<typeof wordSchema>;

/** wordListSchema is a list's name and level as createWordList takes them. */
export const wordListSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "vocabulary.list.nameRequired")
    .max(LIST_NAME_MAX, "vocabulary.word.tooLong"),
  level: z.enum(LIST_LEVELS).nullable(),
});

/** WordListInput is a list's name and level once they are valid. */
export type WordListInput = z.output<typeof wordListSchema>;

type Expect<T extends true> = T;
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** WordInputMatchesTheContract pins the word dialog's output to every field of addWord's body. */
export type WordInputMatchesTheContract = Expect<
  Equal<WordInput, { [K in keyof Required<WordCreate>]: Required<WordCreate>[K] }>
>;

/** WordListInputMatchesTheContract pins the list dialog's output to the two fields of createWordList it edits. */
export type WordListInputMatchesTheContract = Expect<
  Equal<
    WordListInput,
    {
      name: WordListCreate["name"];
      level: NonNullable<Required<WordListCreate>["level"]> | null;
    }
  >
>;

/**
 * pastedRows turns pasted lines into the tab-separated columns the server
 * reads: word, part of speech, meaning, example. A line with a tab is a row
 * copied from a spreadsheet and keeps its cells; any other is a word, then
 * its meaning after the first equals sign. A word given no part of speech is
 * a noun. Blank lines stay, so the row numbers the server answers with are
 * the lines of the text.
 */
export function pastedRows(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => {
      if (line.trim() === "") return "";
      if (line.includes("\t")) {
        const [term = "", part = "", ...rest] = line.split("\t");
        return [term, part.trim() === "" ? "noun" : part, ...rest].join("\t");
      }
      const at = line.indexOf("=");
      if (at < 0) return `${line.trim()}\tnoun`;
      return `${line.slice(0, at).trim()}\tnoun\t${line.slice(at + 1).trim()}`;
    })
    .join("\n");
}

/** listNameOf is the name a file gives its new list: its own, without the extension, within the contract's length. */
export function listNameOf(file: Pick<File, "name">): string {
  return file.name
    .replace(/\.(csv|xlsx)$/i, "")
    .trim()
    .slice(0, LIST_NAME_MAX);
}

/** FIRST_PRACTICE is what a class starts a list with unless the teacher says otherwise. */
export const FIRST_PRACTICE: PracticeSettings = {
  newWordsPerDay: 10,
  dailyReminder: true,
};
