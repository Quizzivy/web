import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { LoadError } from "@/components/shared/ListState";
import { nfc } from "@/lib/nfc";
import { previewTest } from "../api";
import { PaperPreview, PaperSkeleton } from "./PaperPreview";
import { PreviewWindow } from "./PreviewWindow";
import { PreviewFrameMessage } from "./StudentPreviewPane";

/** TestPreviewDialog is a published version of a test as a student takes it, in a `PreviewWindow`; what is answered there is kept nowhere. */
export function TestPreviewDialog({
  test,
  open,
  onOpenChange,
}: Readonly<{
  test: Readonly<{ id: string; title: string; version?: number }>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}>) {
  const { t } = useTranslation();
  const paper = useQuery({
    queryKey: ["teacher-test-preview", test.id, test.version],
    queryFn: ({ signal }) => previewTest(test.id, test.version, signal),
    enabled: open,
  });
  const title = nfc(test.title);
  return (
    <PreviewWindow open={open} title={title} onOpenChange={onOpenChange}>
      {paper.isPending ? <PaperSkeleton /> : null}
      {paper.isError ? (
        <PreviewFrameMessage>
          <LoadError error={paper.error} onRetry={() => void paper.refetch()}>
            {t("tests.detail.preview.failed")}
          </LoadError>
        </PreviewFrameMessage>
      ) : null}
      {paper.isSuccess ? (
        <PaperPreview
          title={title}
          questions={paper.data.questions}
          sections={paper.data.sections ?? []}
          groups={paper.data.groups ?? []}
          onReload={() => void paper.refetch()}
        />
      ) : null}
    </PreviewWindow>
  );
}
