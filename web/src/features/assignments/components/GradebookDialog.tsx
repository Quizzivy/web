import { useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Table2 } from "lucide-react";
import { FormDialog } from "@/components/shared/form/FormDialog";
import { toast } from "@/components/ui/sonner";
import { failureMessage } from "@/lib/api/errors";
import { getAssignment, updateAssignment, type Assignment } from "../api";
import { draftOf } from "../draft";
import type { GradebookValues } from "../gradebook";
import { settingsBody } from "../settingsBody";
import { statusAt } from "../status";
import { GradebookRules } from "./wizard/ScheduleStep";

/** GRADEBOOK_QUERY_ROOT is the key every gradebook read is cached under, read again after a weight changes. */
export const GRADEBOOK_QUERY_ROOT = "teacher-gradebook";

type Props = Readonly<{
  /** The assignment to save; while it loads the dialog shows `initial` and cannot save. */
  assignment: Assignment | undefined;
  initial: GradebookValues;
  /** A line under the title: the assignment's name, where the page is not the assignment's own. */
  description?: string | undefined;
  /** Why the assignment could not be loaded, shown in place of a save. */
  loadError?: string | null | undefined;
  onClose: () => void;
  onSaved?: ((saved: Assignment) => void) | undefined;
  returnFocus?: RefObject<HTMLElement | null> | undefined;
}>;

/**
 * GradebookDialog is "Edit Gradebook" (DG-93): the wizard's Gradebook group in
 * the dialog the Settings tab's cards open, saved with a PATCH that changes
 * only how the assignment counts. It can be saved while the assignment is
 * open, since no student's test changes, and its toast says only that it is
 * saved, because students never see a weight. A save refreshes the stored
 * assignment, the lists and every cached gradebook, then calls `onSaved`.
 */
export function GradebookDialog({
  assignment,
  initial,
  description,
  loadError = null,
  onClose,
  onSaved,
  returnFocus,
}: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [values, setValues] = useState<GradebookValues>(initial);
  const save = useMutation({
    mutationFn: (a: Assignment) =>
      updateAssignment(
        a.id,
        settingsBody(
          "gradebook",
          a,
          { ...draftOf(a, []), gradebook: values },
          statusAt(a, new Date()),
        ),
      ),
    onSuccess: async (saved) => {
      client.setQueryData(["teacher-assignment", saved.id], saved);
      toast(t("gradebook.saved"));
      onSaved?.(saved);
      onClose();
      await Promise.all([
        client.invalidateQueries({ queryKey: ["teacher-assignments"] }),
        client.invalidateQueries({ queryKey: [GRADEBOOK_QUERY_ROOT] }),
      ]);
    },
  });
  const error = save.isError
    ? failureMessage(save.error, t("common.actionFailed"))
    : loadError;
  return (
    <FormDialog
      open
      onOpenChange={(open) => {
        if (!open && !save.isPending) onClose();
      }}
      title={t("assignmentDetail.settings.editTitle", { group: t("gradebook.title") })}
      description={description}
      icon={Table2}
      width={460}
      initial={{}}
      fields={[]}
      submitLabel={t("assignmentDetail.settings.save")}
      pending={save.isPending}
      disabled={assignment === undefined}
      error={error}
      returnFocus={returnFocus}
      onSubmit={() => {
        if (assignment === undefined || save.isPending) return;
        save.reset();
        save.mutate(assignment);
      }}
    >
      <GradebookRules
        value={values}
        onChange={(next) => {
          if (!save.isPending) setValues(next);
        }}
      />
    </FormDialog>
  );
}

/**
 * AssignmentGradebookDialog is GradebookDialog for an assignment known only
 * by its id and its gradebook values, as a gradebook column knows it: it
 * shows those values at once and reads the assignment the save needs.
 */
export function AssignmentGradebookDialog({
  assignmentId,
  ...props
}: Readonly<{ assignmentId: string }> & Omit<Props, "assignment" | "loadError">) {
  const { t } = useTranslation();
  const assignment = useQuery({
    queryKey: ["teacher-assignment", assignmentId],
    queryFn: ({ signal }) => getAssignment(assignmentId, signal),
  });
  return (
    <GradebookDialog
      {...props}
      assignment={assignment.data}
      loadError={
        assignment.isError
          ? failureMessage(assignment.error, t("assignments.detail.loadFailed"))
          : null
      }
    />
  );
}
