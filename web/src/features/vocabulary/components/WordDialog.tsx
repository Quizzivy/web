import { useEffect, useRef, useState, type RefObject, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { Pencil } from "lucide-react";
import { FileDrop } from "@/components/shared/form/FileDrop";
import {
  DialogShell,
  DialogShellBody,
  DialogShellFooter,
  DialogShellHeader,
} from "@/components/shared/form/DialogShell";
import { ToggleField } from "@/components/shared/form/fields/ToggleField";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Textarea } from "@/components/ui/textarea";
import type { WordList, WordRow } from "../api";
import { IMPORT_ACCEPT, PASTE_MAX, pastedRows } from "../input";
import { useWordImport } from "../useWordImport";
import {
  DialogForm,
  FOOT_BUTTON,
  PHONE_SHEET,
  Refusal,
} from "@/components/shared/form/DialogForm";
import { Labelled } from "@/components/shared/form/Labelled";
import { WordForm } from "./WordForm";
import { WordPreview } from "./WordPreview";

type Way = "one" | "paste" | "file";

const WAYS: readonly Way[] = ["one", "paste", "file"];

/**
 * WordDialog adds words to a list, or edits one of its words when `word` is
 * given. Adding has three ways: one word at a time, which keeps the dialog
 * open for the next, pasted lines, or a file. The last two show what the
 * server makes of each row before anything is added, and Back returns to
 * them as they were. On a phone it is a sheet at the bottom of the screen.
 */
export function WordDialog({
  list,
  word = null,
  open,
  onOpenChange,
  returnFocus,
}: Readonly<{
  list: Pick<WordList, "id" | "name" | "wordCount">;
  word?: WordRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocus?: RefObject<HTMLElement | null> | undefined;
}>) {
  const close = () => onOpenChange(false);
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      width={480}
      className={PHONE_SHEET}
      returnFocus={returnFocus}
      onOpenAutoFocus={(event) => {
        const field = (event.currentTarget as HTMLElement | null)?.querySelector(
          "form input:not([type='file'])",
        );
        if (!(field instanceof HTMLElement)) return;
        event.preventDefault();
        field.focus();
      }}
    >
      {open && word === null ? <AddWords list={list} onDone={close} /> : null}
      {open && word !== null ? (
        <EditWord list={list} word={word} onDone={close} />
      ) : null}
    </DialogShell>
  );
}

function EditWord({
  list,
  word,
  onDone,
}: Readonly<{
  list: Pick<WordList, "id" | "wordCount">;
  word: WordRow;
  onDone: () => void;
}>) {
  const { t } = useTranslation();
  return (
    <>
      <DialogShellHeader icon={Pencil} title={t("vocabulary.word.edit")} />
      <WordForm list={list} word={word} onDone={onDone} />
    </>
  );
}

function AddWords({
  list,
  onDone,
}: Readonly<{
  list: Pick<WordList, "id" | "name" | "wordCount">;
  onDone: () => void;
}>) {
  const { t } = useTranslation();
  const [way, setWay] = useState<Way>("one");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [header, setHeader] = useState(true);
  const [missing, setMissing] = useState(false);
  const run = useWordImport(onDone);

  if (run.previewed !== null)
    return (
      <>
        <DialogShellHeader title={t("vocabulary.import.previewTitle")} />
        <PreviewStep run={run} />
      </>
    );

  const ways = (
    <Segmented
      label={t("vocabulary.add.ways")}
      value={way}
      fill
      options={WAYS.map((value) => ({ value, label: t(`vocabulary.add.${value}`) }))}
      onChange={(next) => {
        setWay(next as Way);
        setMissing(false);
        run.clearError();
      }}
    />
  );
  const look = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const empty = way === "paste" ? text.trim() === "" : file === null;
    setMissing(empty);
    if (empty) return;
    if (way === "paste")
      run.look({ listId: list.id }, { kind: "text", text: pastedRows(text) });
    else if (file !== null)
      run.look({ listId: list.id }, { kind: "file", file, firstRowIsHeader: header });
  };

  return (
    <>
      <DialogShellHeader
        title={t("vocabulary.add.title", { name: list.name })}
        description={way === "file" ? t("vocabulary.import.columns") : undefined}
      />
      {way === "one" ? (
        <WordForm list={list} word={null} top={ways} onDone={onDone} />
      ) : (
        <DialogForm
          submitLabel={t("vocabulary.import.preview")}
          onSubmit={look}
          onCancel={onDone}
          resting={run.pending}
          error={run.error}
        >
          {ways}
          {way === "paste" ? (
            <Labelled
              label={t("vocabulary.add.pasteLabel")}
              hint={t("vocabulary.add.pasteHint")}
              error={missing ? t("vocabulary.add.pasteRequired") : null}
            >
              {({ id, describedBy, invalid }) => (
                <Textarea
                  id={id}
                  rows={7}
                  value={text}
                  maxLength={PASTE_MAX}
                  readOnly={run.pending}
                  aria-invalid={invalid || undefined}
                  aria-describedby={describedBy}
                  className="max-h-80 min-h-42 px-3 py-2.5 leading-[1.7]"
                  onChange={(event) => {
                    setText(event.target.value);
                    setMissing(false);
                    run.clearError();
                  }}
                />
              )}
            </Labelled>
          ) : (
            <FileAndHeader
              file={file}
              header={header}
              missing={missing}
              refused={run.error !== null}
              disabled={run.pending}
              onFile={(next) => {
                setFile(next);
                setMissing(false);
                run.clearError();
              }}
              onHeader={setHeader}
            />
          )}
        </DialogForm>
      )}
    </>
  );
}

/** FileAndHeader picks a file of words and says whether its first row is a header. */
export function FileAndHeader({
  file,
  header,
  missing,
  refused,
  disabled,
  onFile,
  onHeader,
}: Readonly<{
  file: File | null;
  header: boolean;
  missing: boolean;
  refused: boolean;
  disabled: boolean;
  onFile: (file: File | null) => void;
  onHeader: (header: boolean) => void;
}>) {
  const { t } = useTranslation();
  return (
    <>
      <div
        role="group"
        aria-label={t("vocabulary.import.file")}
        className="flex flex-col gap-1.5"
      >
        <FileDrop
          value={file}
          onChange={onFile}
          accept={IMPORT_ACCEPT}
          limits={t("vocabulary.import.limits")}
          invalid={missing || refused}
          disabled={disabled}
        />
        {missing ? (
          <p role="alert" className="text-danger-ink text-xs">
            {t("vocabulary.import.fileRequired")}
          </p>
        ) : null}
      </div>
      <HeaderToggle value={header} disabled={disabled} onChange={onHeader} />
    </>
  );
}

function HeaderToggle({
  value,
  disabled,
  onChange,
}: Readonly<{
  value: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}>) {
  const { t } = useTranslation();
  return (
    <ToggleField
      id="word-import-header"
      label={t("vocabulary.import.header")}
      text={t("vocabulary.import.header")}
      value={value}
      disabled={disabled}
      onChange={onChange}
    />
  );
}

/** PreviewStep is an import's second step: the preview, Back to the form, and the button that adds the words. */
export function PreviewStep({
  run,
}: Readonly<{ run: ReturnType<typeof useWordImport> }>) {
  const { t } = useTranslation();
  const submit = useRef<HTMLButtonElement>(null);
  useEffect(() => submit.current?.focus(), []);
  if (run.previewed === null) return null;
  const { result, source } = run.previewed;
  return (
    <>
      <DialogShellBody>
        <WordPreview result={result} source={source.kind} />
        {run.error === null ? null : <Refusal>{run.error}</Refusal>}
      </DialogShellBody>
      <DialogShellFooter>
        <Button
          type="button"
          variant="outline"
          className={FOOT_BUTTON}
          aria-disabled={run.pending || undefined}
          onClick={() => {
            if (!run.pending) run.back();
          }}
        >
          {t("common.back")}
        </Button>
        <Button
          type="button"
          className={FOOT_BUTTON}
          ref={submit}
          aria-disabled={run.pending || result.added === 0 || undefined}
          onClick={run.add}
        >
          {t("vocabulary.import.submit", { count: result.added })}
        </Button>
      </DialogShellFooter>
    </>
  );
}
