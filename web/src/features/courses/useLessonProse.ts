import { useTranslation } from "react-i18next";
import type { MediaAsset } from "@/features/media/api";
import { emptyQuestion } from "@/features/question-bank/questionSchema";
import { useProseMedia } from "@/features/question-bank/useProseMedia";

const NO_QUESTION = emptyQuestion();

function nothing() {}

/**
 * useLessonProse runs the pictures and recordings in a lesson's text with the
 * question builder's own flow for an explanation, which is prose without a
 * question's answer or its one recording. `files` are the ones the text
 * already shows, and `onAsset` hears of each one added.
 */
export function useLessonProse({
  files,
  onAsset,
  onRefresh,
}: Readonly<{
  files: ReadonlyMap<string, MediaAsset>;
  onAsset: (asset: MediaAsset) => void;
  onRefresh: () => void;
}>) {
  const { t } = useTranslation();
  const { host, dialogs } = useProseMedia({
    value: NO_QUESTION,
    onChange: nothing,
    asset: null,
    onAssetChange: nothing,
    assets: files,
    onAsset,
    onRefresh,
  });
  return {
    host: { ...host, recordingNote: t("courses.editor.recordingNote") },
    dialogs,
  };
}
