import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Plus, RotateCw } from "lucide-react";
import { EmptyState } from "@/components/shared/ListState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { GRADEBOOK_QUERY_ROOT } from "@/features/assignments/components/GradebookDialog";
import { useCan } from "@/features/auth/permissions";
import { NewClassDialog } from "@/features/classes/components/NewClassDialog";
import { cn } from "@/lib/utils";
import { GradebookSkeleton } from "./GradebookTable";

function Message({
  text,
  action,
  alert = false,
}: Readonly<{ text: string; action: ReactNode; alert?: boolean }>) {
  return (
    <div role={alert ? "alert" : undefined}>
      <EmptyState action={action}>{text}</EmptyState>
    </div>
  );
}

/** GradebookLoading is the loading state (DG-83): a block where the classes go, and the skeleton table. */
export function GradebookLoading({ wide }: Readonly<{ wide: boolean }>) {
  return (
    <>
      <Skeleton className={cn("h-9", wide ? "w-80" : "w-full")} />
      <GradebookSkeleton />
    </>
  );
}

/** GradebookFailed is "Could not load the gradebook." with Retry, announced as an alert. */
export function GradebookFailed({ onRetry }: Readonly<{ onRetry: () => void }>) {
  const { t } = useTranslation();
  return (
    <Message
      alert
      text={t("gradebook.page.failed")}
      action={
        <Button variant="outline" onClick={onRetry}>
          <RotateCw aria-hidden="true" />
          {t("common.retry")}
        </Button>
      }
    />
  );
}

/**
 * NoClasses is "Create a class to see grades." with New class, for a caller
 * who may create one, which opens the product's New class dialog; the
 * gradebook is read again when it closes.
 */
export function NoClasses() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const canCreate = useCan("teaching.classes.write");
  const [creating, setCreating] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Message
        text={t("gradebook.page.noClasses")}
        action={
          canCreate ? (
            <Button ref={button} variant="outline" onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              {t("gradebook.page.newClass")}
            </Button>
          ) : null
        }
      />
      <NewClassDialog
        open={creating}
        onOpenChange={(open) => {
          setCreating(open);
          if (!open)
            void client.invalidateQueries({ queryKey: [GRADEBOOK_QUERY_ROOT] });
        }}
        returnFocus={button}
      />
    </>
  );
}

/**
 * NoWork is "Nothing assigned to this class in {term}." with Assign test,
 * for a caller who may assign, which opens the wizard for the class.
 */
export function NoWork({ classId, term }: Readonly<{ classId: string; term: string }>) {
  const { t } = useTranslation();
  const canAssign = useCan("teaching.assignments.write");
  return (
    <Message
      text={t("gradebook.page.noWork", { term })}
      action={
        canAssign ? (
          <Button asChild variant="outline">
            <Link to={`/teacher/assignments/new?class=${classId}`}>
              <ClipboardList aria-hidden="true" />
              {t("gradebook.page.assign")}
            </Link>
          </Button>
        ) : null
      }
    />
  );
}
