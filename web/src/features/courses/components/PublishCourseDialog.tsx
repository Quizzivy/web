import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { DialogForm, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import { DialogShell, DialogShellHeader } from "@/components/shared/form/DialogShell";
import { Switch } from "@/components/ui/switch";
import { refusalOf } from "@/features/learning/refusals";
import { publishCourse, type Course } from "../api";
import { missingReason, publishPlan } from "../lessons";

type Props = Readonly<{
  course: Course;
  onPublished: (course: Course, lessons: number) => void;
}>;

/**
 * PublishCourseDialog publishes a course and, with its switch on as it
 * starts, the finished draft lessons with it. The lessons that are not
 * finished are named with what each lacks, and stay drafts. With no lesson
 * to go out it says so rather than asking the server.
 */
export function PublishCourseDialog({
  open,
  onOpenChange,
  ...props
}: Props & Readonly<{ open: boolean; onOpenChange: (open: boolean) => void }>) {
  const { t } = useTranslation();
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      width={480}
      className={PHONE_SHEET}
    >
      <DialogShellHeader
        icon={CircleCheck}
        title={t("courses.publishing.title")}
        description={t("courses.publishing.body")}
      />
      {open ? <Lessons {...props} onCancel={() => onOpenChange(false)} /> : null}
    </DialogShell>
  );
}

function Lessons({
  course,
  onPublished,
  onCancel,
}: Props & Readonly<{ onCancel: () => void }>) {
  const { t } = useTranslation();
  const id = useId();
  const { ready, unfinished, published } = publishPlan(course);
  const [together, setTogether] = useState(true);
  const [refused, setRefused] = useState(false);
  const going = together ? ready.length : 0;
  const publish = useMutation({
    mutationFn: () => publishCourse(course.id, together),
    onSuccess: (saved) => onPublished(saved, going),
  });
  const error = () => {
    if (refused) return t("courses.publishing.none");
    return publish.isError ? refusalOf(publish.error, t) : null;
  };
  return (
    <DialogForm
      submitLabel={t("courses.publish")}
      resting={publish.isPending}
      error={error()}
      onCancel={onCancel}
      onSubmit={(event) => {
        event.preventDefault();
        if (publish.isPending) return;
        if (going + published === 0) setRefused(true);
        else publish.mutate();
      }}
    >
      {ready.length === 0 ? null : (
        <div className="flex items-center gap-3 text-base font-medium">
          <label htmlFor={id} className="min-w-0 flex-1 text-pretty">
            {t("courses.publishing.with", { count: ready.length })}
          </label>
          <Switch
            id={id}
            checked={together}
            disabled={publish.isPending}
            onCheckedChange={(next) => {
              setTogether(next);
              setRefused(false);
            }}
          />
        </div>
      )}
      {unfinished.length === 0 ? null : (
        <div className="rounded-lg border px-3 py-2.75 text-sm leading-normal">
          <p id={`${id}-not`} className="text-muted-fg">
            {t("courses.publishing.not", { count: unfinished.length })}
          </p>
          <ul
            aria-labelledby={`${id}-not`}
            tabIndex={unfinished.length > 5 ? 0 : undefined}
            className="mt-1 flex max-h-32.5 flex-col gap-1 overflow-y-auto"
          >
            {unfinished.map((lesson) => (
              <li key={lesson.id} className="flex justify-between gap-2.5">
                <span className="min-w-0 font-medium wrap-anywhere">
                  {lesson.title}
                </span>
                <span className="text-muted-fg flex-none">
                  {missingReason(lesson, t)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DialogForm>
  );
}
