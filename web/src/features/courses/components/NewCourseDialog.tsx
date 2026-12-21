import { useRef, useState, type RefObject, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import { DialogForm, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import { DialogShell, DialogShellHeader } from "@/components/shared/form/DialogShell";
import { Labelled } from "@/components/shared/form/Labelled";
import { AreaField } from "@/components/shared/form/fields/AreaField";
import { TextField } from "@/components/shared/form/fields/TextField";
import { LevelField } from "@/features/learning/components/LevelField";
import type { LearnLevel } from "@/features/learning/levels";
import { refusalOf } from "@/features/learning/refusals";
import { createCourse, updateCourse, type Course } from "../api";
import { courseSchema, DESCRIPTION_MAX, TITLE_MAX, type CourseInput } from "../input";

type Props = Readonly<{
  course?: Course | undefined;
  onSaved: (course: Course) => void;
}>;

/**
 * NewCourseDialog names a course and gives it a level and a short
 * description, both of which may be left out: a new draft course, or, with
 * `course`, that course's own details. `onSaved` gets what the server saved,
 * and the caller closes the dialog.
 */
export function NewCourseDialog({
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
  course,
  onSaved,
  onCancel,
}: Props & Readonly<{ onCancel: () => void }>) {
  const { t } = useTranslation();
  const block = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(course?.title ?? "");
  const [level, setLevel] = useState<LearnLevel | null>(course?.level ?? null);
  const [description, setDescription] = useState(course?.description ?? "");
  const [titleError, setTitleError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (input: CourseInput) =>
      course === undefined ? createCourse(input) : updateCourse(course.id, input),
    onSuccess: onSaved,
  });
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) return;
    const parsed = courseSchema.safeParse({ title, level, description });
    if (parsed.success) {
      save.mutate(parsed.data);
      return;
    }
    setTitleError(t("courses.course.nameRequired"));
    block.current?.querySelector("input")?.focus();
  };
  return (
    <>
      <DialogShellHeader
        icon={BookOpen}
        title={t(course === undefined ? "courses.course.new" : "courses.course.edit")}
        description={course === undefined ? t("courses.course.newBody") : undefined}
      />
      <DialogForm
        submitLabel={t(course === undefined ? "courses.course.create" : "common.save")}
        resting={save.isPending}
        error={save.isError ? refusalOf(save.error, t) : null}
        onSubmit={submit}
        onCancel={onCancel}
      >
        <Labelled label={t("courses.course.name")} error={titleError} blockRef={block}>
          {(field) => (
            <TextField
              {...field}
              label={t("courses.course.name")}
              value={title}
              maxLength={TITLE_MAX}
              placeholder={t("courses.course.namePlaceholder")}
              autoComplete="off"
              readOnly={save.isPending}
              onChange={(next) => {
                setTitle(next);
                setTitleError(null);
              }}
            />
          )}
        </Labelled>
        <LevelField value={level} onChange={setLevel} disabled={save.isPending} />
        <Labelled label={t("courses.course.description")} optional>
          {(field) => (
            <AreaField
              {...field}
              label={t("courses.course.description")}
              value={description}
              maxLength={DESCRIPTION_MAX}
              placeholder={t("courses.course.descriptionPlaceholder")}
              readOnly={save.isPending}
              onChange={setDescription}
            />
          )}
        </Labelled>
      </DialogForm>
    </>
  );
}
