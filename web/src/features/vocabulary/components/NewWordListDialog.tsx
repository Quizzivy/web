import { useRef, useState, type RefObject, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { Layers } from "lucide-react";
import { DialogShell, DialogShellHeader } from "@/components/shared/form/DialogShell";
import { TextField } from "@/components/shared/form/fields/TextField";
import { ApiError } from "@/lib/api/errors";
import {
  createWordList,
  updateWordList,
  type WordList,
  type WordListLevel,
} from "../api";
import { LIST_NAME_MAX, wordListSchema, type WordListInput } from "../input";
import { LevelField } from "@/features/learning/components/LevelField";
import { DialogForm, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import { Labelled } from "@/components/shared/form/Labelled";

type Props = Readonly<{
  list?: WordList | undefined;
  onSaved: (list: WordList) => void;
}>;

/**
 * NewWordListDialog names a list and gives it a level, which may be left out:
 * a new list, or, with `list`, that list's own name and level. `onSaved` gets
 * what the server saved, and the caller closes the dialog.
 */
export function NewWordListDialog({
  open,
  onOpenChange,
  returnFocus,
  ...props
}: Props &
  Readonly<{
    open: boolean;
    onOpenChange: (open: boolean) => void;
    returnFocus?: RefObject<HTMLElement | null> | undefined;
  }>) {
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      width={480}
      className={PHONE_SHEET}
      returnFocus={returnFocus}
    >
      {open ? <Details {...props} onCancel={() => onOpenChange(false)} /> : null}
    </DialogShell>
  );
}

function Details({
  list,
  onSaved,
  onCancel,
}: Props & Readonly<{ onCancel: () => void }>) {
  const { t } = useTranslation();
  const block = useRef<HTMLDivElement>(null);
  const [name, setName] = useState(list?.name ?? "");
  const [level, setLevel] = useState<WordListLevel | null>(list?.level ?? null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (input: WordListInput) =>
      list === undefined ? createWordList(input) : updateWordList(list.id, input),
    onSuccess: onSaved,
    onError: (cause) =>
      setError(cause instanceof ApiError ? cause.message : t("common.actionFailed")),
  });
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) return;
    const parsed = wordListSchema.safeParse({ name, level });
    if (!parsed.success) {
      setNameError(
        t(parsed.error.issues[0]?.message ?? "vocabulary.list.nameRequired"),
      );
      block.current?.querySelector("input")?.focus();
      return;
    }
    setError(null);
    save.mutate(parsed.data);
  };
  return (
    <>
      <DialogShellHeader
        icon={Layers}
        title={t(list === undefined ? "vocabulary.newList" : "vocabulary.list.edit")}
      />
      <DialogForm
        submitLabel={t(list === undefined ? "vocabulary.list.create" : "common.save")}
        resting={save.isPending}
        error={error}
        onSubmit={submit}
        onCancel={onCancel}
      >
        <Labelled label={t("vocabulary.list.name")} error={nameError} blockRef={block}>
          {(field) => (
            <TextField
              {...field}
              label={t("vocabulary.list.name")}
              value={name}
              maxLength={LIST_NAME_MAX}
              placeholder={t("vocabulary.list.namePlaceholder")}
              autoComplete="off"
              readOnly={save.isPending}
              onChange={(next) => {
                setName(next);
                setNameError(null);
              }}
            />
          )}
        </Labelled>
        <LevelField value={level} onChange={setLevel} disabled={save.isPending} />
      </DialogForm>
    </>
  );
}
