import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { AudioPlayer } from "@/features/media/components/AudioPlayer";
import { mediaUrlQuery } from "../api";
import { MediaFailed } from "./MediaFailed";

/**
 * LessonRecording is a recording in a lesson, in the player the student's
 * tests have, with no limit on plays. One that stops working says so in the
 * player itself.
 */
export function LessonRecording({
  assetId,
  label,
}: Readonly<{ assetId: string; label: string }>) {
  const { t } = useTranslation();
  const link = useQuery(mediaUrlQuery(assetId));
  const again = () => void link.refetch();
  if (link.data !== undefined)
    return (
      <AudioPlayer
        layout="card"
        src={link.data.url}
        label={label}
        preload="metadata"
        onRetry={again}
      />
    );
  if (link.isError && !link.isFetching)
    return (
      <MediaFailed onRetry={again}>{t("student.lesson.recordingFailed")}</MediaFailed>
    );
  return <Skeleton className="h-34 w-full rounded-2xl" />;
}
