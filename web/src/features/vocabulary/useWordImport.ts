import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { notify } from "@/lib/toast";
import {
  importWords,
  refreshWordList,
  WORD_LISTS_KEY,
  type ImportTarget,
  type WordImportResult,
  type WordSource,
} from "./api";
import { IMPORT_MAX_BYTES } from "./input";
import { importRefusal } from "./words";

/** PreviewedImport is an import the server has read and not written. */
export type PreviewedImport = Readonly<{
  target: ImportTarget;
  source: WordSource;
  result: WordImportResult;
}>;

/**
 * useWordImport runs an import in its two steps: `look` asks what it would
 * do and holds the answer as `previewed`, `add` sends the same words for
 * good, and `back` returns to the form. A file over 2 MiB is refused before it
 * is sent. `error` is the one sentence for whichever step failed. `onAdded`
 * gets the answer once the words are in, after a toast counting what was
 * really added, which may differ from the preview.
 */
export function useWordImport(onAdded: (result: WordImportResult) => void) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [previewed, setPreviewed] = useState<PreviewedImport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const look = useMutation({
    mutationFn: ({ target, source }: { target: ImportTarget; source: WordSource }) =>
      importWords(target, source, true),
    onSuccess: (result, { target, source }) => setPreviewed({ target, source, result }),
    onError: (cause, { source }) => setError(importRefusal(cause, source.kind, t)),
  });
  const add = useMutation({
    mutationFn: ({ target, source }: PreviewedImport) =>
      importWords(target, source, false),
    onSuccess: (result, { target }) => {
      notify.success(t("vocabulary.import.added", { count: result.added }));
      if ("listId" in target) void refreshWordList(client, target.listId);
      else void client.invalidateQueries({ queryKey: WORD_LISTS_KEY });
      onAdded(result);
    },
    onError: (cause, { source }) => setError(importRefusal(cause, source.kind, t)),
  });

  return {
    previewed,
    error,
    pending: look.isPending || add.isPending,
    look: (target: ImportTarget, source: WordSource) => {
      if (look.isPending) return;
      setError(null);
      if (source.kind === "file" && source.file.size > IMPORT_MAX_BYTES) {
        setError(t("vocabulary.import.refusal.tooLarge"));
        return;
      }
      look.mutate({ target, source });
    },
    add: () => {
      if (previewed === null || add.isPending || previewed.result.added === 0) return;
      setError(null);
      add.mutate(previewed);
    },
    back: () => {
      setError(null);
      setPreviewed(null);
    },
    clearError: () => setError(null),
  };
}
