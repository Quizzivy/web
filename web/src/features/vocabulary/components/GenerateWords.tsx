import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { AiWord } from "@/features/ai/api";
import { AiPanelStack } from "@/features/ai/components/AiPanelStack";
import { AiPartialWriteError } from "@/features/ai/kind";
import { AI_BLOCK_KEYS, type AiBlock } from "@/features/ai/useAiAvailable";
import { ApiError } from "@/lib/api/errors";
import { addWord, refreshWordList, type WordList } from "../api";

async function addOne(listId: string, word: AiWord): Promise<boolean> {
  try {
    await addWord(listId, {
      term: word.term,
      partOfSpeech: word.partOfSpeech,
      meaning: word.meaning,
      example: word.example,
    });
    return true;
  } catch (cause) {
    if (cause instanceof ApiError && cause.code === "WORD_EXISTS") return false;
    throw cause;
  }
}

/**
 * GenerateWordsItem is "Generate from text" in a list's menu, for a page that
 * offers the assistant. While `blocked` says why the teacher cannot use it
 * now, the item stays, disabled, with the reason under its name (Q34).
 */
export function GenerateWordsItem({
  blocked,
  onSelect,
}: Readonly<{ blocked: AiBlock | null; onSelect: () => void }>) {
  const { t } = useTranslation();
  return (
    <DropdownMenuItem disabled={blocked !== null} onSelect={onSelect}>
      <Sparkles aria-hidden="true" />
      <span>
        {t("vocabulary.list.generate")}
        {blocked === null ? null : (
          <span className="block text-sm">{t(AI_BLOCK_KEYS[blocked])}</span>
        )}
      </span>
    </DropdownMenuItem>
  );
}

/**
 * GenerateWords is the panel that picks words from a text for `list`. Each
 * kept word is added by the list's own write, one call a word; a word the
 * list already has is counted and passed over. When a write fails, the words
 * added before it leave the panel and the rest stay to try again. Closing
 * the panel keeps its session while the page is open.
 */
export function GenerateWords({
  list,
  open,
  onOpenChange,
}: Readonly<{
  list: Pick<WordList, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}>) {
  const { t } = useTranslation();
  const client = useQueryClient();

  async function add(words: readonly AiWord[]) {
    const settled: AiWord[] = [];
    let added = 0;
    try {
      for (const word of words) {
        if (await addOne(list.id, word)) added += 1;
        settled.push(word);
      }
    } catch (cause) {
      const message = cause instanceof ApiError ? cause.message : t("ai.applyFailed");
      throw new AiPartialWriteError(message, settled);
    } finally {
      if (settled.length > 0) void refreshWordList(client, list.id);
    }
    return { added, already: words.length - added };
  }

  return (
    <AiPanelStack
      open={open ? "vocab" : null}
      requestFor={() => ({ kind: "vocab", context: { name: list.name, add } })}
      onOpen={() => onOpenChange(true)}
      onClose={() => onOpenChange(false)}
    />
  );
}
