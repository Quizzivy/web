import { useRef, useState, type RefObject, type SubmitEvent } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { Pencil, Plus } from "lucide-react";
import { DialogForm, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import { DialogShell, DialogShellHeader } from "@/components/shared/form/DialogShell";
import { Labelled } from "@/components/shared/form/Labelled";
import { DateField } from "@/components/shared/form/fields/DateField";
import { TextField } from "@/components/shared/form/fields/TextField";
import { Segmented } from "@/components/ui/segmented";
import { refusalOf } from "@/features/learning/refusals";
import { addUnit, updateUnit, type CourseUnit, type UnitReleaseRule } from "../api";
import { RELEASE_RULES, TITLE_MAX, unitSchema, type UnitInput } from "../input";

type Props = Readonly<{
  courseId: string;
  unit?: CourseUnit | undefined;
  onSaved: (unit: CourseUnit) => void;
}>;

/**
 * UnitDialog names a unit and says when it opens: a new unit at the end of
 * the course, which opens after the one before it unless told otherwise, or,
 * with `unit`, that unit. A unit that opens on a date asks for the date.
 */
export function UnitDialog({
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
      {open ? <Fields {...props} onCancel={() => onOpenChange(false)} /> : null}
    </DialogShell>
  );
}

function Fields({
  courseId,
  unit,
  onSaved,
  onCancel,
}: Props & Readonly<{ onCancel: () => void }>) {
  const { t } = useTranslation();
  const name = useRef<HTMLDivElement>(null);
  const date = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(unit?.title ?? "");
  const [rule, setRule] = useState<UnitReleaseRule>(
    unit?.releaseRule ?? "after_previous",
  );
  const [releaseOn, setReleaseOn] = useState(unit?.releaseOn ?? "");
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const save = useMutation({
    mutationFn: (input: UnitInput): Promise<CourseUnit> =>
      unit === undefined ? addUnit(courseId, input) : updateUnit(unit.id, input),
    onSuccess: onSaved,
  });
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (save.isPending) return;
    const parsed = unitSchema.safeParse({ title, releaseRule: rule, releaseOn });
    if (parsed.success) {
      save.mutate(parsed.data);
      return;
    }
    const found = Object.fromEntries(
      parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
    );
    setErrors(found);
    const block = found["title"] === undefined ? date : name;
    block.current?.querySelector<HTMLElement>("input, button")?.focus();
  };
  const errorOf = (field: string) =>
    errors[field] === undefined ? null : t(errors[field]);
  return (
    <>
      <DialogShellHeader
        icon={unit === undefined ? Plus : Pencil}
        title={t(unit === undefined ? "courses.unit.add" : "courses.unit.edit")}
      />
      <DialogForm
        submitLabel={t(unit === undefined ? "courses.unit.add" : "common.save")}
        resting={save.isPending}
        error={save.isError ? refusalOf(save.error, t) : null}
        onSubmit={submit}
        onCancel={onCancel}
      >
        <Labelled
          label={t("courses.unit.name")}
          error={errorOf("title")}
          blockRef={name}
        >
          {(field) => (
            <TextField
              {...field}
              label={t("courses.unit.name")}
              value={title}
              maxLength={TITLE_MAX}
              placeholder={t("courses.unit.namePlaceholder")}
              autoComplete="off"
              readOnly={save.isPending}
              onChange={(next) => {
                setTitle(next);
                setErrors({});
              }}
            />
          )}
        </Labelled>
        <div className="flex flex-col gap-1.5">
          <span className="text-meta font-medium">{t("courses.unit.opens")}</span>
          <Segmented
            label={t("courses.unit.opens")}
            fill
            value={rule}
            pending={save.isPending}
            options={RELEASE_RULES.map((value) => ({
              value,
              label: t(`courses.unit.rule.${value}`),
            }))}
            onChange={(next) => {
              setRule(RELEASE_RULES.find((one) => one === next) ?? rule);
              setErrors({});
            }}
          />
        </div>
        {rule === "on_date" ? (
          <Labelled
            label={t("courses.unit.date")}
            error={errorOf("releaseOn")}
            blockRef={date}
          >
            {(field) => (
              <DateField
                {...field}
                label={t("courses.unit.date")}
                value={releaseOn}
                disabled={save.isPending}
                onChange={(next) => {
                  setReleaseOn(next);
                  setErrors({});
                }}
              />
            )}
          </Labelled>
        ) : null}
        <p className="text-muted-fg text-meta text-pretty">{t("courses.unit.order")}</p>
      </DialogForm>
    </>
  );
}
