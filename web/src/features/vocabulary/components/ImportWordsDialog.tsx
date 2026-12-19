import { useState, type RefObject, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { DialogShell, DialogShellHeader } from "@/components/shared/form/DialogShell";
import { TextField } from "@/components/shared/form/fields/TextField";
import type { WordListLevel } from "../api";
import { LIST_NAME_MAX, listNameOf, wordListSchema } from "../input";
import { useWordImport } from "../useWordImport";
import { LevelField } from "@/features/learning/components/LevelField";
import { FileAndHeader, PreviewStep } from "./WordDialog";
import { DialogForm, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import { Labelled } from "@/components/shared/form/Labelled";

/**
 * ImportWordsDialog makes a new list from a file: the file, whether it opens
 * with a header, the list's name, which follows the file's until the teacher
 * types one, and its level. The preview comes before the list is made, and
 * `onMade` gets the new list's id.
 */
export function ImportWordsDialog({
  open,
  onOpenChange,
  onMade,
  returnFocus,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMade: (listId: string) => void;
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
      {open ? <Steps onClose={() => onOpenChange(false)} onMade={onMade} /> : null}
    </DialogShell>
  );
}

function Steps({
  onClose,
  onMade,
}: Readonly<{ onClose: () => void; onMade: (listId: string) => void }>) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [header, setHeader] = useState(true);
  const [typedName, setTypedName] = useState<string | null>(null);
  const [level, setLevel] = useState<WordListLevel | null>(null);
  const [tried, setTried] = useState(false);
  const run = useWordImport((result) => {
    onClose();
    if (result.listId !== null) onMade(result.listId);
  });
  const name = typedName ?? (file === null ? "" : listNameOf(file));
  const parsed = wordListSchema.safeParse({ name, level });
  const nameError = parsed.success ? null : t(parsed.error.issues[0]?.message ?? "");

  if (run.previewed !== null)
    return (
      <>
        <DialogShellHeader title={t("vocabulary.import.previewTitle")} />
        <PreviewStep run={run} />
      </>
    );

  const look = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTried(true);
    if (file === null || !parsed.success) return;
    run.look(parsed.data, { kind: "file", file, firstRowIsHeader: header });
  };

  return (
    <>
      <DialogShellHeader
        title={t("vocabulary.import.newTitle")}
        description={t("vocabulary.import.columns")}
      />
      <DialogForm
        submitLabel={t("vocabulary.import.preview")}
        onSubmit={look}
        onCancel={onClose}
        resting={run.pending}
        error={run.error}
      >
        <FileAndHeader
          file={file}
          header={header}
          missing={tried && file === null}
          refused={run.error !== null}
          disabled={run.pending}
          onFile={(next) => {
            setFile(next);
            run.clearError();
          }}
          onHeader={setHeader}
        />
        <Labelled
          label={t("vocabulary.list.name")}
          error={tried && file !== null ? nameError : null}
        >
          {(field) => (
            <TextField
              {...field}
              label={t("vocabulary.list.name")}
              value={name}
              maxLength={LIST_NAME_MAX}
              autoComplete="off"
              readOnly={run.pending}
              onChange={setTypedName}
            />
          )}
        </Labelled>
        <LevelField value={level} onChange={setLevel} disabled={run.pending} />
      </DialogForm>
    </>
  );
}
