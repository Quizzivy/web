import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Eye, RotateCw } from "lucide-react";
import { FOOT_BUTTON, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import {
  DialogShell,
  DialogShellBody,
  DialogShellFooter,
  DialogShellHeader,
} from "@/components/shared/form/DialogShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TestPreviewDialog } from "@/features/tests/components/TestPreviewDialog";
import { coursePreviewQuery, lessonQuery, type CoursePreview } from "../api";
import { LessonSeen } from "./LessonSeen";

type Step = Readonly<{
  unit: Readonly<{ no: number; title: string }>;
  lesson: CoursePreview["units"][number]["lessons"][number];
}>;

function stepsOf(preview: CoursePreview): readonly Step[] {
  return preview.units.flatMap((unit) =>
    unit.lessons.map((lesson) => ({ unit, lesson })),
  );
}

function Failed({
  children,
  onRetry,
}: Readonly<{ children: string; onRetry: () => void }>) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="text-muted-fg text-ui flex flex-col items-center gap-3 py-10 text-center"
    >
      {children}
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RotateCw aria-hidden="true" />
        {t("common.retry")}
      </Button>
    </div>
  );
}

function Waiting() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="flex flex-col gap-3.5"
    >
      <Skeleton className="h-5 w-3/5" />
      <Skeleton className="h-3.5 w-full" />
      <Skeleton className="h-3.5 w-11/12" />
      <Skeleton className="h-3.5 w-4/5" />
    </div>
  );
}

function Lesson({ lesson }: Readonly<{ lesson: Step["lesson"] }>) {
  const { t } = useTranslation();
  const whole = useQuery({ ...lessonQuery(lesson.id), staleTime: 60_000 });
  const [taking, setTaking] = useState(false);
  if (whole.data === undefined)
    return whole.isError ? (
      <Failed onRetry={() => void whole.refetch()}>
        {t("courses.preview.lessonFailed")}
      </Failed>
    ) : (
      <Waiting />
    );
  return (
    <>
      <LessonSeen
        lesson={whole.data}
        testAct={
          lesson.test === null ? undefined : (
            <Button className="max-[767px]:h-10" onClick={() => setTaking(true)}>
              {t("courses.preview.startTest")}
            </Button>
          )
        }
      />
      {lesson.test === null ? null : (
        <TestPreviewDialog
          test={{ ...lesson.test, title: whole.data.test?.title ?? lesson.title }}
          open={taking}
          onOpenChange={setTaking}
        />
      )}
    </>
  );
}

function Steps({
  title,
  steps,
}: Readonly<{ title: string; steps: readonly [Step, ...Step[]] }>) {
  const { t } = useTranslation();
  const [at, setAt] = useState(0);
  const screen = useRef<HTMLDivElement>(null);
  const { unit, lesson } = steps[at] ?? steps[0];
  useEffect(() => {
    screen.current?.scrollTo?.({ top: 0 });
  }, [at]);
  return (
    <div className="bg-sidebar flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border">
      <div className="bg-bg text-muted-fg text-meta flex flex-none items-center gap-2.5 border-b px-3.5 py-2.5">
        <Eye aria-hidden="true" className="size-3.5 flex-none" />
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <span aria-live="polite" className="tabular-nums">
          {t("courses.preview.position", { at: at + 1, total: steps.length })}
        </span>
      </div>
      <div
        ref={screen}
        role="region"
        aria-label={lesson.title}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Scroll regions need keyboard access independently of their content.
        tabIndex={0}
        className="flex min-h-65 flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-5.5 focus-visible:-outline-offset-2 max-[767px]:px-4"
      >
        <div>
          <p className="text-muted-fg text-meta">
            {t("courses.preview.kicker", {
              n: unit.no,
              unit: unit.title,
              kind: t(`courses.kind.${lesson.kind}`),
            })}
          </p>
          <h3 className="mt-1 text-xl leading-tight font-semibold tracking-[-0.02em] wrap-anywhere">
            {lesson.title}
          </h3>
        </div>
        <Lesson key={lesson.id} lesson={lesson} />
      </div>
      <div className="bg-bg flex flex-none justify-between gap-2 border-t px-3.5 py-2.5">
        <Button
          variant="outline"
          className={FOOT_BUTTON}
          disabled={at === 0}
          onClick={() => setAt(at - 1)}
        >
          {t("courses.preview.previous")}
        </Button>
        <Button
          className={FOOT_BUTTON}
          disabled={at === steps.length - 1}
          onClick={() => setAt(at + 1)}
        >
          {t("courses.preview.next")}
        </Button>
      </div>
    </div>
  );
}

function Preview({ courseId }: Readonly<{ courseId: string }>): ReactNode {
  const { t } = useTranslation();
  const preview = useQuery(coursePreviewQuery(courseId));
  if (preview.data === undefined)
    return preview.isError ? (
      <Failed onRetry={() => void preview.refetch()}>
        {t("courses.preview.failed")}
      </Failed>
    ) : (
      <Waiting />
    );
  const [first, ...rest] = stepsOf(preview.data);
  if (first === undefined)
    return (
      <p className="text-muted-fg text-ui py-10 text-center text-pretty">
        {t("courses.preview.empty")}
      </p>
    );
  return <Steps title={preview.data.title} steps={[first, ...rest]} />;
}

/**
 * CoursePreviewDialog is "View as student": a course's published lessons one
 * at a time, in the order students meet them, each drawn with the student's
 * own parts. A test opens its own preview over this one. Nothing here counts
 * as studying.
 */
export default function CoursePreviewDialog({
  courseId,
  open,
  onOpenChange,
  returnFocus,
}: Readonly<{
  courseId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocus?: RefObject<HTMLElement | null> | undefined;
}>) {
  const { t } = useTranslation();
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      width={680}
      className={PHONE_SHEET}
      returnFocus={returnFocus}
    >
      <DialogShellHeader
        title={t("courses.preview.open")}
        description={t("courses.preview.body")}
      />
      <DialogShellBody>
        <Preview courseId={courseId} />
      </DialogShellBody>
      <DialogShellFooter>
        <Button className={FOOT_BUTTON} onClick={() => onOpenChange(false)}>
          {t("common.close")}
        </Button>
      </DialogShellFooter>
    </DialogShell>
  );
}
