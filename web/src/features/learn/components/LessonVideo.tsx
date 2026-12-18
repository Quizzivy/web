import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { VideoOff } from "lucide-react";
import { MEDIA_FRESH_MS, mediaUrlQuery } from "../api";
import { MediaFailed } from "./MediaFailed";

/**
 * LessonVideo plays a lesson's video with the browser's own controls. Its
 * address works for ten minutes, less than some videos last: one that stops
 * after that gets a new address and goes on from where it was. Any other
 * failure is one sentence and "Thử lại", which also goes on from there.
 */
export function LessonVideo({
  assetId,
  title,
}: Readonly<{ assetId: string; title: string }>) {
  const { t } = useTranslation();
  const link = useQuery(mediaUrlQuery(assetId));
  const [broken, setBroken] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const left = useRef({ at: 0, playing: false });
  const url = link.data?.url;
  const failed =
    !link.isFetching && (url === undefined ? link.isError : broken === url);

  const stopped = () => {
    const player = video.current;
    if (player === null) return;
    if (player.currentTime > 0)
      left.current = { at: player.currentTime, playing: !player.paused };
    const giveUp = () => setBroken(url ?? null);
    if (Date.now() - link.dataUpdatedAt < MEDIA_FRESH_MS) giveUp();
    else
      void link.refetch().then((read) => {
        if (read.isError) giveUp();
      });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="bg-viewer text-viewer-fg/70 grid aspect-video place-items-center overflow-hidden rounded-2xl">
        {failed && <VideoOff aria-hidden="true" className="size-6.5" />}
        {!failed && url !== undefined && (
          // eslint-disable-next-line jsx-a11y/media-has-caption -- A teacher's upload has no caption track; the notes under it are its text.
          <video
            key={url}
            ref={video}
            src={url}
            controls
            playsInline
            preload="metadata"
            aria-label={title}
            className="size-full"
            onError={stopped}
            onLoadedMetadata={(event) => {
              const { at, playing } = left.current;
              if (at === 0) return;
              event.currentTarget.currentTime = at;
              if (playing) void event.currentTarget.play().catch(() => {});
            }}
          />
        )}
      </div>
      {failed && (
        <MediaFailed
          onRetry={() => {
            setBroken(null);
            void link.refetch();
          }}
        >
          {t("student.lesson.videoFailed")}
        </MediaFailed>
      )}
    </div>
  );
}
