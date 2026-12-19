import { useRef, useState, type RefObject, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { DialogForm, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import { DialogShell, DialogShellHeader } from "@/components/shared/form/DialogShell";
import { Labelled } from "@/components/shared/form/Labelled";
import { TextField } from "@/components/shared/form/fields/TextField";
import { Segmented } from "@/components/ui/segmented";
import { refusalOf } from "@/features/learning/refusals";
import { addLesson, type CourseUnit, type LessonCreate, type LessonKind } from "../api";
import { LESSON_KINDS, lessonSchema, TITLE_MAX } from "../input";

type Props = Readonly<{
  unit: CourseUnit;
  onAdded: (lessonId: string) => void;
}>;

/** AddLessonDialog makes a draft lesson at the end of a unit from its kind and its title; the caller opens its editor. */
export function AddLessonDialog({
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
  const { t } = useTranslation();
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      width={520}
      className={PHONE_SHEET}
      returnFocus={returnFocus}
      onOpenAutoFocus={(event) => {
        if (!(event.currentTarget instanceof HTMLElement)) return;
        event.preventDefault();
        event.currentTarget.querySelector("input")?.focus();
      }}
    >
      <DialogShellHeader
        icon={Plus}
        title={t("courses.lesson.add")}
        description={props.unit.title}
      />
      {open ? <Fields {...props} onCancel={() => onOpenChange(false)} /> : null}
    </DialogShell>
  );
}

function Fields({
  unit,
  onAdded,
  onCancel,
}: Props & Readonly<{ onCancel: () => void }>) {
  const { t } = useTranslation();
  const block = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<LessonKind>("reading");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: (input: LessonCreate) => addLesson(unit.id, input),
    onSuccess: (lesson) => onAdded(lesson.id),
  });
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (add.isPending) return;
    const parsed = lessonSchema.safeParse({ kind, title });
    if (parsed.success) {
      add.mutate(parsed.data);
      return;
    }
    setError(t("courses.lesson.titleRequired"));
    block.current?.querySelector("input")?.focus();
  };
  return (
    <DialogForm
      submitLabel={t("courses.lesson.add")}
      resting={add.isPending}
      error={add.isError ? refusalOf(add.error, t) : null}
      onSubmit={submit}
      onCancel={onCancel}
    >
      <div className="flex flex-col gap-1.5">
        <span className="text-meta font-medium">{t("courses.lesson.type")}</span>
        <Segmented
          label={t("courses.lesson.type")}
          fill
          value={kind}
          pending={add.isPending}
          options={LESSON_KINDS.map((value) => ({
            value,
            label: t(`courses.kind.${value}`),
          }))}
          onChange={(next) => setKind(LESSON_KINDS.find((one) => one === next) ?? kind)}
        />
      </div>
      <Labelled label={t("courses.lesson.title")} error={error} blockRef={block}>
        {(field) => (
          <TextField
            {...field}
            label={t("courses.lesson.title")}
            value={title}
            maxLength={TITLE_MAX}
            placeholder={t("courses.lesson.titlePlaceholder")}
            autoComplete="off"
            readOnly={add.isPending}
            onChange={(next) => {
              setTitle(next);
              setError(null);
            }}
          />
        )}
      </Labelled>
    </DialogForm>
  );
}
