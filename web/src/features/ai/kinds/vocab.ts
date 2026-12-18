import { Layers, Plus } from "lucide-react";
import { generateAiWords, type AiWord, type AiWordsRequest } from "../api";
import type { AiKind } from "../kind";

/**
 * VocabContext is what a word list gives the "Generate words from a text"
 * panel: the list's name, and `add`, the page's own write for the kept words,
 * which answers how many it added and how many the list already had.
 */
export interface VocabContext {
  name: string;
  add: (words: readonly AiWord[]) => Promise<{ added: number; already: number }>;
}

interface VocabValues {
  text: string;
  count: string;
  level: string;
  meaning: string;
}

const TEXT_MIN = 40;
const TEXT_MAX = 8000;
const COUNTS: readonly AiWordsRequest["count"][] = [8, 12, 20];
const LEVELS: readonly AiWordsRequest["level"][] = ["a2", "b1", "b2"];
const LANGUAGES: readonly AiWordsRequest["meaningLanguage"][] = ["vi", "en"];

function requestOf(values: VocabValues): AiWordsRequest {
  return {
    text: values.text.trim(),
    count: COUNTS.find((count) => String(count) === values.count) ?? 8,
    level: LEVELS.find((level) => level === values.level) ?? "b1",
    meaningLanguage: LANGUAGES.find((one) => one === values.meaning) ?? "vi",
  };
}

/**
 * vocabKind is "Generate words from a text": the words of a passage that
 * students at a level probably do not know, each with its meaning and a new
 * example. The kept words go through the word list's own add; one that the
 * list already has is counted in the toast, not shown as an error.
 */
export const vocabKind: AiKind<VocabValues, AiWord, VocabContext> = {
  icon: Layers,
  titleKey: "ai.vocab.title",
  subtitleKey: "ai.vocab.subtitle",
  runLabelKey: "ai.vocab.run",
  stepKeys: ["ai.vocab.step1", "ai.vocab.step2", "ai.vocab.step3"],
  emptyKey: "ai.vocab.empty",
  initial: () => ({ text: "", count: "8", level: "b1", meaning: "vi" }),
  fields: (values, set, _context, t) => [
    {
      kind: "source",
      label: t("ai.vocab.text"),
      value: values.text,
      placeholder: t("ai.vocab.placeholder"),
      rows: 7,
      sources: [],
      onChange: (text) => set({ text }),
    },
    {
      kind: "seg",
      label: t("ai.vocab.count"),
      options: COUNTS.map((count) => ({ value: String(count), label: String(count) })),
      value: values.count,
      onChange: (count) => set({ count }),
    },
    {
      kind: "seg",
      label: t("ai.vocab.level"),
      options: LEVELS.map((level) => ({
        value: level,
        label: t(`bank.level.${level}`),
      })),
      value: values.level,
      onChange: (level) => set({ level }),
    },
    {
      kind: "seg",
      label: t("ai.vocab.meaningIn"),
      options: LANGUAGES.map((language) => ({
        value: language,
        label: t(`ai.vocab.languages.${language}`),
      })),
      value: values.meaning,
      onChange: (meaning) => set({ meaning }),
    },
  ],
  problem: (values) => {
    const length = values.text.trim().length;
    if (length < TEXT_MIN) return "ai.vocab.needText";
    return length > TEXT_MAX ? "ai.vocab.tooLong" : null;
  },
  run: (values, _env, signal) => generateAiWords(requestOf(values), signal),
  card: (word, { t }) => ({
    selectable: true,
    tags: [
      ...(word.partOfSpeech === null
        ? []
        : [
            {
              label: t(`vocabulary.pos.${word.partOfSpeech}`),
              tone: "muted" as const,
            },
          ]),
      { label: t(`bank.level.${word.level}`), tone: "muted" },
    ],
    title: word.term,
    body: word.meaning,
    note: { label: t("ai.vocab.example"), text: word.example },
  }),
  summary: (items, selected, t) =>
    t("ai.vocab.summary", { n: selected, total: items.length }),
  primary: {
    icon: () => Plus,
    label: (selected, { t, context }) =>
      t("ai.vocab.add", { count: selected.length, name: context.name }),
    apply: async (selected, { t, context }) => {
      const { added, already } = await context.add(selected);
      const had = already === 0 ? "" : t("ai.vocab.already", { count: already });
      if (added === 0) return had;
      const told = t("ai.vocab.added", { count: added, name: context.name });
      return had === "" ? told : `${told} · ${had}`;
    },
  },
};
