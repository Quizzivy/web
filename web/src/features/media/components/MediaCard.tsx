import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CircleAlert,
  Download,
  Ellipsis,
  Image as ImageIcon,
  Link2,
  Pause,
  Pencil,
  Play,
  Repeat,
  Replace,
  Trash2,
  VideoOff,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/sonner";
import { Waveform } from "@/components/shared/Waveform";
import type { LibraryAsset } from "@/features/media/api";
import { assetMeta, playLimitLabel, usageLine } from "@/features/media/format";
import { cn } from "@/lib/utils";

/**
 * MediaCardActions are the card menu's actions, each handed the card's file.
 * The menu's trigger carries `data-media-menu` with the file's id, so a dialog
 * opened from the menu can give focus back to it.
 */
export type MediaCardActions = Readonly<{
  onRename: (asset: LibraryAsset) => void;
  onReplace: (asset: LibraryAsset) => void;
  onDelete: (asset: LibraryAsset) => void;
}>;

/**
 * MediaCard is one file of the Media page: a preview (the audio's play button
 * and decorative waveform, the image's thumbnail, or the video's first frame
 * with the same play button, which plays it in the card with the browser's
 * controls), the name with its menu, the length or size, where it is used and
 * the audio's default play limit. Playback follows AudioPlayer's rule:
 * `.play()` runs in the click's own tick, and `onPlay` is told after it. A
 * card whose `active` turns false pauses, so one file plays at a time.
 * `onExpired` is told, once per URL, when the audio, the thumbnail or the
 * video fails to load from its signed URL.
 */
export function MediaCard({
  asset,
  active,
  onPlay,
  onExpired,
  ...actions
}: Readonly<
  {
    asset: LibraryAsset;
    active: boolean;
    onPlay: (id: string) => void;
    onExpired: () => void;
  } & MediaCardActions
>) {
  const { t } = useTranslation();
  const used = usageLine(asset, t);
  return (
    <article className="bg-card shadow-card flex min-w-0 flex-col overflow-hidden rounded-xl border">
      <div className="bg-muted relative flex h-28 items-center justify-center gap-3 px-4">
        {asset.kind === "audio" ? (
          <AudioPreview
            asset={asset}
            active={active}
            onPlay={onPlay}
            onExpired={onExpired}
          />
        ) : null}
        {asset.kind === "image" ? (
          <ImagePreview asset={asset} onExpired={onExpired} />
        ) : null}
        {asset.kind === "video" ? (
          <VideoPreview
            asset={asset}
            active={active}
            onPlay={onPlay}
            onExpired={onExpired}
          />
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 px-3.5 py-3">
        <div className="flex items-start gap-2">
          <h2 className="text-ui min-w-0 flex-1 leading-[1.35] font-medium [overflow-wrap:anywhere]">
            {asset.displayName}
          </h2>
          <CardMenu asset={asset} {...actions} />
        </div>
        <p className="text-meta text-muted-fg leading-normal">{assetMeta(asset, t)}</p>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
          <span
            className={cn(
              "inline-flex items-center gap-1.25 text-xs leading-normal",
              used === null ? "text-warning-ink" : "text-muted-fg",
            )}
          >
            {used === null ? (
              <CircleAlert aria-hidden="true" className="size-3.25" />
            ) : (
              <Link2 aria-hidden="true" className="size-3.25" />
            )}
            {used ?? t("media.notUsed")}
          </span>
          {asset.kind === "audio" && asset.defaultMaxPlays !== null ? (
            <span className="text-muted-fg ml-auto inline-flex items-center gap-1.25 text-xs leading-normal">
              <Repeat aria-hidden="true" className="size-3.25" />
              {playLimitLabel(asset.defaultMaxPlays, t)}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function AudioPreview({
  asset,
  active,
  onPlay,
  onExpired,
}: Readonly<{
  asset: LibraryAsset;
  active: boolean;
  onPlay: (id: string) => void;
  onExpired: () => void;
}>) {
  const { t } = useTranslation();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const durationMs = asset.durationMs ?? 0;

  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    const onTime = () => {
      const seconds =
        Number.isFinite(element.duration) && element.duration > 0
          ? element.duration
          : durationMs / 1000;
      setProgress(seconds > 0 ? element.currentTime / seconds : 0);
    };
    const onPlaying = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnd = () => {
      setPlaying(false);
      setProgress(0);
    };
    element.addEventListener("timeupdate", onTime);
    element.addEventListener("play", onPlaying);
    element.addEventListener("pause", onPause);
    element.addEventListener("ended", onEnd);
    return () => {
      element.removeEventListener("timeupdate", onTime);
      element.removeEventListener("play", onPlaying);
      element.removeEventListener("pause", onPause);
      element.removeEventListener("ended", onEnd);
      element.pause();
    };
  }, [durationMs]);

  useEffect(() => {
    const element = audio.current;
    if (!active && element && !element.paused) element.pause();
  }, [active]);

  function toggle() {
    const element = audio.current;
    if (!element) return;
    if (!element.paused) {
      element.pause();
      return;
    }
    const started = element.play();
    onPlay(asset.id);
    void started.catch((cause: unknown) => {
      if (cause instanceof DOMException && cause.name === "NotAllowedError")
        toast(t("media.playBlocked"));
    });
  }

  const label = playing ? "media.pauseNamed" : "media.playNamed";
  return (
    <>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- a library file carries no captions; a question's transcript is its own field (§11.1) */}
      <audio
        ref={audio}
        src={asset.url}
        preload="none"
        onError={() => {
          setPlaying(false);
          onExpired();
        }}
      />
      <button
        type="button"
        aria-label={t(label, { name: asset.displayName })}
        onClick={toggle}
        className="bg-primary text-primary-fg grid size-10 flex-none cursor-pointer place-items-center rounded-full"
      >
        {playing ? (
          <Pause aria-hidden="true" className="size-4.25" />
        ) : (
          <Play aria-hidden="true" className="size-4.25" />
        )}
      </button>
      <Waveform seed={asset.id} progress={progress} />
    </>
  );
}

/**
 * FIRST_FRAME asks for the frame a tenth of a second in, so a browser that
 * loads only the metadata (Safari) still draws a picture before playing.
 */
const FIRST_FRAME = "#t=0.1";

function VideoPreview({
  asset,
  active,
  onPlay,
  onExpired,
}: Readonly<{
  asset: LibraryAsset;
  active: boolean;
  onPlay: (id: string) => void;
  onExpired: () => void;
}>) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [startedFor, setStartedFor] = useState<string | null>(null);
  const [brokenFor, setBrokenFor] = useState<string | null>(null);
  const started = startedFor === asset.url;

  useEffect(() => {
    const element = video.current;
    if (!active && element && !element.paused) element.pause();
  }, [active]);

  useEffect(() => {
    const element = video.current;
    return () => element?.pause();
  }, []);

  if (brokenFor === asset.url)
    return (
      <span className="bg-viewer text-viewer-fg/70 absolute inset-0 grid place-items-center">
        <VideoOff aria-hidden="true" className="size-6" />
      </span>
    );

  function start() {
    const element = video.current;
    if (!element) return;
    const playing = element.play();
    setStartedFor(asset.url);
    void playing.catch((cause: unknown) => {
      if (cause instanceof DOMException && cause.name === "NotAllowedError")
        toast(t("media.playBlocked"));
    });
  }

  return (
    <>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- a library file carries no captions; a lesson's notes are its text */}
      <video
        ref={video}
        src={asset.url + FIRST_FRAME}
        preload="metadata"
        playsInline
        controls={started}
        aria-label={asset.displayName}
        className="bg-viewer absolute inset-0 size-full object-contain"
        onPlay={() => onPlay(asset.id)}
        onError={() => {
          setBrokenFor(asset.url);
          onExpired();
        }}
      />
      {started ? null : (
        <button
          type="button"
          aria-label={t("media.playNamed", { name: asset.displayName })}
          onClick={start}
          className="bg-viewer-fg text-viewer relative grid size-10 flex-none cursor-pointer place-items-center rounded-full"
        >
          <Play aria-hidden="true" className="size-4.25" />
        </button>
      )}
    </>
  );
}

function ImagePreview({
  asset,
  onExpired,
}: Readonly<{ asset: LibraryAsset; onExpired: () => void }>) {
  const { t } = useTranslation();
  const [brokenFor, setBrokenFor] = useState<string | null>(null);
  if (brokenFor !== asset.url)
    return (
      <img
        src={asset.url}
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 size-full object-cover"
        onError={() => {
          setBrokenFor(asset.url);
          onExpired();
        }}
      />
    );
  return (
    <span className="text-muted-fg flex flex-col items-center gap-1.5 text-xs">
      <ImageIcon aria-hidden="true" className="size-6" />
      {asset.width === null || asset.height === null
        ? null
        : t("media.dimensions", { width: asset.width, height: asset.height })}
    </span>
  );
}

function CardMenu({
  asset,
  onRename,
  onReplace,
  onDelete,
}: Readonly<{ asset: LibraryAsset } & MediaCardActions>) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-media-menu={asset.id}
          aria-label={t("media.actionsNamed", { name: asset.displayName })}
          className="text-muted-fg hover:bg-hover hover:text-fg data-[state=open]:bg-hover grid size-6.5 flex-none cursor-pointer place-items-center rounded-sm"
        >
          <Ellipsis aria-hidden="true" className="size-3.75" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-55">
        <DropdownMenuItem onSelect={() => onRename(asset)}>
          <Pencil aria-hidden="true" />
          {t("media.rename")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onReplace(asset)}>
          <Replace aria-hidden="true" />
          {t("media.replace")}
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={asset.url} target="_blank" rel="noopener noreferrer">
            <Download aria-hidden="true" />
            {t("media.download")}
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(asset)}>
          <Trash2 aria-hidden="true" />
          {t("media.delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
