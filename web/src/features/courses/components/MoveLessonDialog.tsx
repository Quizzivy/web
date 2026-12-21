import { useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { ArrowRightLeft } from "lucide-react";
import { DialogForm, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import { DialogShell, DialogShellHeader } from "@/components/shared/form/DialogShell";
import { Labelled } from "@/components/shared/form/Labelled";
import { SelectField } from "@/components/shared/form/fields/SelectField";
import { refusalOf } from "@/features/learning/refusals";
import { updateLesson, type CourseLessonRow, type CourseUnit } from "../api";

type Props = Readonly<{
  units: readonly CourseUnit[];
  lesson: CourseLessonRow;
  onMoved: (unit: CourseUnit) => void;
}>;

/** MoveLessonDialog sends a lesson to the end of another unit of its course, the way to move one on a phone or down a long page. */
export function MoveLessonDialog({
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
      width={480}
      className={PHONE_SHEET}
      returnFocus={returnFocus}
    >
      <DialogShellHeader
        icon={ArrowRightLeft}
        title={t("courses.lesson.move")}
        description={props.lesson.title}
      />
      {open ? <Target {...props} onCancel={() => onOpenChange(false)} /> : null}
    </DialogShell>
  );
}

function Target({
  units,
  lesson,
  onMoved,
  onCancel,
}: Props & Readonly<{ onCancel: () => void }>) {
  const { t } = useTranslation();
  const from = units.findIndex((unit) =>
    unit.lessons.some((one) => one.id === lesson.id),
  );
  const others = units
    .map((unit, index) => ({ unit, label: `${index + 1}. ${unit.title}` }))
    .filter((_, index) => index !== from);
  const [chosen, setChosen] = useState((units[from + 1] ?? others[0]?.unit)?.id ?? "");
  const move = useMutation({
    mutationFn: () => updateLesson(lesson.id, { unitId: chosen }),
    onSuccess: () => {
      const unit = units.find((one) => one.id === chosen);
      if (unit !== undefined) onMoved(unit);
    },
  });
  return (
    <DialogForm
      submitLabel={t("courses.lesson.moveOk")}
      resting={move.isPending}
      error={move.isError ? refusalOf(move.error, t) : null}
      onCancel={onCancel}
      onSubmit={(event) => {
        event.preventDefault();
        if (!move.isPending) move.mutate();
      }}
    >
      <Labelled label={t("courses.lesson.moveTo")} hint={t("courses.lesson.moveHint")}>
        {(field) => (
          <SelectField
            {...field}
            label={t("courses.lesson.moveTo")}
            value={chosen}
            locked={move.isPending}
            options={others.map(({ unit, label }) => ({ value: unit.id, label }))}
            onChange={setChosen}
          />
        )}
      </Labelled>
    </DialogForm>
  );
}
