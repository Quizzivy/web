import { useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { AreaField } from "@/components/shared/form/fields/AreaField";
import { SelectField } from "@/components/shared/form/fields/SelectField";
import { TextField } from "@/components/shared/form/fields/TextField";
import { ApiError } from "@/lib/api/errors";
import { notify } from "@/lib/toast";
import { addWord, refreshWordList, updateWord, type WordRow } from "../api";
import {
  EXAMPLE_MAX,
  MEANING_MAX,
  PARTS_OF_SPEECH,
  TERM_MAX,
  wordSchema,
  type WordInput,
} from "../input";
import { PronunciationField, type WordAudio } from "./PronunciationField";
import { DialogForm } from "@/components/shared/form/DialogForm";
import { Labelled } from "@/components/shared/form/Labelled";

type Values = Readonly<{
  term: string;
  partOfSpeech: string;
  meaning: string;
  example: string;
}>;

const EMPTY: Values = { term: "", partOfSpeech: "noun", meaning: "", example: "" };

function valuesOf(word: WordRow | null): Values {
  if (word === null) return EMPTY;
  return {
    term: word.term,
    partOfSpeech: word.partOfSpeech ?? "",
    meaning: word.meaning ?? "",
    example: word.example ?? "",
  };
}

/**
 * WordForm is one word's fields, adding to `list` or changing `word`. Adding
 * keeps the dialog open: the fields clear, focus returns to "Từ" and a line
 * says what went in and how many words the list has now, so the next word
 * takes only typing and Enter. Saving a change calls `onDone`. A word the
 * list has already is said under its field, and the submit rests while a
 * recording is on its way. `top` draws above the fields.
 */
export function WordForm({
  list,
  word,
  top,
  onDone,
}: Readonly<{
  list: Readonly<{ id: string; wordCount: number }>;
  word: WordRow | null;
  top?: ReactNode;
  onDone: () => void;
}>) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const block = useRef<HTMLDivElement>(null);
  const [before] = useState(list.wordCount);
  const [values, setValues] = useState(() => valuesOf(word));
  const [audio, setAudio] = useState<WordAudio | null>(() =>
    word === null || word.audioAssetId === null
      ? null
      : { id: word.audioAssetId, asset: word.audio },
  );
  const [uploading, setUploading] = useState(false);
  const [termError, setTermError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<{ term: string; count: number } | null>(null);

  const focusTerm = () => block.current?.querySelector("input")?.focus();
  const change = (patch: Partial<Values>) => {
    setValues((current) => ({ ...current, ...patch }));
    if (patch.term !== undefined) setTermError(null);
    setError(null);
  };

  const save = useMutation({
    mutationFn: (input: WordInput) =>
      word === null ? addWord(list.id, input) : updateWord(word.id, input),
    onSuccess: (saved) => {
      void refreshWordList(client, list.id);
      if (word !== null) {
        notify.success(t("vocabulary.word.saved", { term: saved.term }));
        onDone();
        return;
      }
      setAdded((last) => ({ term: saved.term, count: (last?.count ?? before) + 1 }));
      setValues(EMPTY);
      setAudio(null);
      focusTerm();
    },
    onError: (cause) => {
      if (cause instanceof ApiError && cause.code === "WORD_EXISTS") {
        setTermError(t("vocabulary.word.exists"));
        focusTerm();
      } else
        setError(cause instanceof ApiError ? cause.message : t("common.actionFailed"));
    },
  });

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending || uploading) return;
    const parsed = wordSchema.safeParse({
      ...values,
      partOfSpeech: values.partOfSpeech === "" ? null : values.partOfSpeech,
      audioAssetId: audio?.id ?? null,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setTermError(t(issue?.message ?? "vocabulary.word.required"));
      focusTerm();
      return;
    }
    setError(null);
    save.mutate(parsed.data);
  };
  const resting = save.isPending || uploading || values.term.trim() === "";

  return (
    <DialogForm
      submitLabel={t(word === null ? "vocabulary.word.add" : "common.save")}
      cancelLabel={t(added === null ? "common.cancel" : "vocabulary.add.done")}
      onSubmit={submit}
      onCancel={onDone}
      resting={resting}
      error={error}
    >
      {top}
      <div role="status" className="contents">
        {added === null ? null : (
          <p className="bg-success-soft rounded-ctl flex items-center gap-2.5 px-3 py-2.25 text-sm">
            <CircleCheck
              aria-hidden="true"
              className="text-success-ink size-4 flex-none"
            />
            <span className="min-w-0 flex-1 wrap-anywhere">
              {t("vocabulary.add.justAdded", { term: added.term, count: added.count })}
            </span>
          </p>
        )}
      </div>
      <Labelled label={t("vocabulary.table.word")} error={termError} blockRef={block}>
        {(field) => (
          <TextField
            {...field}
            label={t("vocabulary.table.word")}
            value={values.term}
            maxLength={TERM_MAX}
            autoComplete="off"
            readOnly={save.isPending}
            onChange={(term) => change({ term })}
          />
        )}
      </Labelled>
      <Labelled label={t("vocabulary.word.pos")}>
        {(field) => (
          <SelectField
            {...field}
            label={t("vocabulary.word.pos")}
            value={values.partOfSpeech}
            placeholder={t("vocabulary.word.posNone")}
            locked={save.isPending}
            options={PARTS_OF_SPEECH.map((part) => ({
              value: part,
              label: t(`vocabulary.pos.${part}`),
            }))}
            onChange={(partOfSpeech) => change({ partOfSpeech })}
          />
        )}
      </Labelled>
      <Labelled label={t("vocabulary.table.meaning")} optional>
        {(field) => (
          <TextField
            {...field}
            label={t("vocabulary.table.meaning")}
            value={values.meaning}
            maxLength={MEANING_MAX}
            autoComplete="off"
            readOnly={save.isPending}
            onChange={(meaning) => change({ meaning })}
          />
        )}
      </Labelled>
      <Labelled label={t("vocabulary.word.example")} optional>
        {(field) => (
          <AreaField
            {...field}
            label={t("vocabulary.word.example")}
            value={values.example}
            maxLength={EXAMPLE_MAX}
            readOnly={save.isPending}
            onChange={(example) => change({ example })}
          />
        )}
      </Labelled>
      <PronunciationField
        audio={audio}
        onChange={setAudio}
        onBusyChange={setUploading}
        disabled={save.isPending}
      />
    </DialogForm>
  );
}
