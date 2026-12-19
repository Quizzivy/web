import type { RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import { FOOT_BUTTON, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import {
  DialogShell,
  DialogShellBody,
  DialogShellFooter,
  DialogShellHeader,
} from "@/components/shared/form/DialogShell";
import { Button } from "@/components/ui/button";
import { LessonSeen, type SeenLesson } from "./LessonSeen";

/**
 * LessonPreviewDialog is "View as student" on a lesson's own page: the lesson
 * as it stands on the screen, saved or not, drawn with the student's parts.
 * `marked` draws the button a student finishes the lesson with, which does
 * nothing here.
 */
export default function LessonPreviewDialog({
  lesson,
  marked,
  open,
  onOpenChange,
  returnFocus,
}: Readonly<{
  lesson: SeenLesson;
  marked: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocus?: RefObject<HTMLElement | null> | undefined;
}>) {
  const { t } = useTranslation();
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      width={720}
      className={PHONE_SHEET}
      returnFocus={returnFocus}
    >
      <DialogShellHeader
        title={t("courses.preview.open")}
        description={t("courses.editor.previewNote")}
      />
      <DialogShellBody className="px-7 pt-5 pb-5.5 max-[767px]:px-4">
        <h3 className="text-stat font-semibold tracking-[-0.02em] wrap-anywhere">
          {lesson.title}
        </h3>
        <LessonSeen lesson={lesson} />
      </DialogShellBody>
      {marked ? (
        <DialogShellFooter>
          <Button className={FOOT_BUTTON} disabled>
            <Check aria-hidden="true" />
            {t("student.lesson.markDone")}
          </Button>
        </DialogShellFooter>
      ) : null}
    </DialogShell>
  );
}
