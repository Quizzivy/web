import { useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { FormDialog, type FormField } from "@/components/shared/form/FormDialog";
import { toast } from "@/components/ui/sonner";
import { failureMessage } from "@/lib/api/errors";
import {
  exportGradebook,
  type ExportFormat,
  type ExportScope,
  type GradebookExport,
} from "../api";

type Values = { format: ExportFormat; scope: ExportScope; comments: boolean };

const INITIAL: Values = { format: "csv", scope: "class", comments: false };

/**
 * ExportGradebookDialog is the deck's "Export gradebook": Format CSV or
 * Excel, Classes "This class" or "All classes", and "Include teacher
 * comments", off. The file comes through the API client with the bearer
 * token in a header, and a toast names the file saved, under the server's
 * name (web issue 199), e.g. "Exported gradebook-ielts-6-5-term-3.csv". A
 * refusal, such as `EXPORT_TOO_LARGE`, keeps the dialog open with the
 * server's message. `classId` and `termId` are the class and term shown;
 * `allTerms` exports every term, as the gradebook shows them with no term.
 */
export function ExportGradebookDialog({
  open,
  classId,
  termId,
  allTerms,
  onOpenChange,
  returnFocus,
}: Readonly<{
  open: boolean;
  classId: string | null;
  termId: string | null;
  allTerms: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocus?: RefObject<HTMLElement | null>;
}>) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);
  const download = useMutation({
    mutationFn: (request: GradebookExport) => exportGradebook(request),
  });
  const fields: readonly FormField<Values>[] = [
    {
      kind: "seg",
      name: "format",
      label: t("gradebook.export.format"),
      options: [
        { value: "csv", label: t("gradebook.export.csv") },
        { value: "xlsx", label: t("gradebook.export.xlsx") },
      ],
    },
    {
      kind: "seg",
      name: "scope",
      label: t("gradebook.export.scope"),
      options: [
        { value: "class", label: t("gradebook.export.thisClass") },
        { value: "all", label: t("gradebook.export.allClasses") },
      ],
    },
    { kind: "toggle", name: "comments", text: t("gradebook.export.comments") },
  ];

  async function submit(values: Values) {
    if (sending.current) return;
    sending.current = true;
    setError(null);
    const request = { ...values, classId, termId, allTerms };
    try {
      const file = await download.mutateAsync(request);
      onOpenChange(false);
      toast(t("gradebook.export.done", { file }));
    } catch (cause) {
      setError(failureMessage(cause, t("common.actionFailed")));
    } finally {
      sending.current = false;
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
      icon={Download}
      title={t("gradebook.export.title")}
      initial={INITIAL}
      fields={fields}
      submitLabel={t("gradebook.export.submit")}
      pending={download.isPending}
      disabled={classId === null}
      error={error}
      returnFocus={returnFocus}
      onSubmit={(values) => void submit(values)}
    />
  );
}
