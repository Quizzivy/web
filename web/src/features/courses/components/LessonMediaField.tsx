import { useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import {
  AudioLines,
  FileAudio,
  FileVideo,
  Library,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { IconTile } from "@/components/shared/IconTile";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LessonVideo } from "@/features/learn/components/LessonVideo";
import { MediaFailed } from "@/features/learn/components/MediaFailed";
import { LessonFilesContext, useFileLink } from "@/features/learn/lessonFiles";
import type { MediaAsset } from "@/features/media/api";
import { AssetLibraryDialog } from "@/features/media/components/AssetLibraryDialog";
import { AudioPlayer } from "@/features/media/components/AudioPlayer";
import { FileInput } from "@/features/media/components/FileInput";
import { UploadStatus } from "@/features/media/components/UploadStatus";
import { openFilePicker } from "@/features/media/filePicker";
import { assetMeta } from "@/features/media/format";
import type { MediaUpload } from "@/features/media/useMediaUpload";
import { cn } from "@/lib/utils";
import { useLessonFiles } from "../useLessonFiles";
import { FieldError } from "./FieldError";

type Kind = "video" | "audio";

const COPY = {
  video: {
    label: "courses.editor.media.video",
    drop: "courses.editor.media.dropVideo",
    limits: "courses.editor.media.limitsVideo",
    replace: "courses.editor.media.replaceVideo",
    remove: "courses.editor.media.removeVideo",
    Icon: Video,
    FileIcon: FileVideo,
  },
  audio: {
    label: "courses.editor.media.audio",
    drop: "courses.editor.media.dropAudio",
    limits: "courses.editor.media.limitsAudio",
    replace: "courses.editor.media.replaceAudio",
    remove: "courses.editor.media.removeAudio",
    Icon: AudioLines,
    FileIcon: FileAudio,
  },
} as const;

function Recording({ asset }: Readonly<{ asset: MediaAsset }>) {
  const { t } = useTranslation();
  const link = useFileLink(asset.id);
  const again = () => void link.refetch();
  if (link.data !== undefined)
    return (
      <AudioPlayer
        src={link.data.url}
        label={asset.originalFilename}
        durationMs={asset.durationMs}
        size="row"
        onRetry={again}
      />
    );
  if (link.isError && !link.isFetching)
    return (
      <MediaFailed onRetry={again}>{t("student.lesson.recordingFailed")}</MediaFailed>
    );
  return <Skeleton className="h-8 w-full" />;
}

function Playback({
  lessonId,
  asset,
}: Readonly<{ lessonId: string; asset: MediaAsset }>) {
  const link = useLessonFiles(lessonId, [asset]);
  return (
    <LessonFilesContext value={link}>
      <div className="bg-sidebar border-t p-3">
        <div className="max-w-130">
          {asset.kind === "video" ? (
            <LessonVideo assetId={asset.id} title={asset.originalFilename} />
          ) : (
            <Recording asset={asset} />
          )}
        </div>
      </div>
    </LessonFilesContext>
  );
}

function Attached({
  kind,
  lessonId,
  asset,
  replaceRef,
  disabled,
  onReplace,
  onRemove,
}: Readonly<{
  kind: Kind;
  lessonId: string;
  asset: MediaAsset;
  replaceRef: RefObject<HTMLButtonElement | null>;
  disabled: boolean;
  onReplace: () => void;
  onRemove: () => void;
}>) {
  const { t } = useTranslation();
  const copy = COPY[kind];
  return (
    <div className="overflow-hidden rounded-[10px] border">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <IconTile icon={copy.FileIcon} size={36} tone="info" />
        <span className="min-w-0 flex-1">
          <span
            title={asset.originalFilename}
            className="text-ui line-clamp-2 font-medium wrap-anywhere"
          >
            {asset.originalFilename}
          </span>
          <span className="text-muted-fg block text-xs">{assetMeta(asset, t)}</span>
        </span>
        <Button
          ref={replaceRef}
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t(copy.replace)}
          className="text-meta h-7.5 rounded-[7px] px-2.5 max-[767px]:h-9"
          disabled={disabled}
          onClick={onReplace}
        >
          {t("courses.editor.media.replace")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t(copy.remove)}
          title={t(copy.remove)}
          className="text-muted-fg hover:text-danger-ink size-7.5 rounded-[7px] max-[767px]:size-9"
          disabled={disabled}
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" className="size-3.75" />
        </Button>
      </div>
      <Playback key={asset.id} lessonId={lessonId} asset={asset} />
    </div>
  );
}

function DropZone({
  id,
  kind,
  dragging,
  libraryRef,
  describedBy,
  onChoose,
  onLibrary,
}: Readonly<{
  id: string;
  kind: Kind;
  dragging: boolean;
  libraryRef: RefObject<HTMLButtonElement | null>;
  describedBy: string | undefined;
  onChoose: () => void;
  onLibrary: () => void;
}>) {
  const { t } = useTranslation();
  const copy = COPY[kind];
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-[10px] border-[1.5px] border-dashed px-4 py-3.5",
        dragging ? "border-primary bg-muted" : "border-border",
        describedBy !== undefined && !dragging && "border-danger",
      )}
    >
      <IconTile icon={copy.Icon} size={36} />
      <span className="min-w-0 flex-[1_1_220px]">
        <span className="text-ui block font-medium">{t(copy.drop)}</span>
        <span className="text-muted-fg block text-xs leading-normal">
          {t(copy.limits)}
        </span>
      </span>
      <span className="flex flex-wrap gap-1.5">
        <Button
          id={id}
          type="button"
          variant="outline"
          size="sm"
          aria-describedby={describedBy}
          className="h-8 rounded-[8px] px-3 text-sm max-[767px]:h-10"
          onClick={onChoose}
        >
          <Upload aria-hidden="true" className="size-3.5" />
          {t("courses.editor.media.choose")}
        </Button>
        <Button
          ref={libraryRef}
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 rounded-[8px] border border-transparent px-3 text-sm max-[767px]:h-10"
          onClick={onLibrary}
        >
          <Library aria-hidden="true" className="size-3.5" />
          {t("courses.editor.media.fromMedia")}
        </Button>
      </span>
    </div>
  );
}

/**
 * LessonMediaField is the video or the recording of a lesson: a place to drop
 * a file, to choose one or to take one from Media, then the file's card with
 * its player, "Replace" and a button that takes it off the lesson. A file
 * is checked before it is sent. What it does with the file is its host's:
 * `upload` sends it and `onChange` is told of it, or of null. `id` is on the
 * control to focus when the lesson lacks a file, and `error` says so.
 */
export function LessonMediaField({
  id,
  kind,
  lessonId,
  asset,
  upload,
  dragging,
  error,
  onChange,
}: Readonly<{
  id: string;
  kind: Kind;
  lessonId: string;
  asset: MediaAsset | null;
  upload: MediaUpload<MediaAsset>;
  dragging: boolean;
  error: string | null;
  onChange: (asset: MediaAsset | null) => void;
}>) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLButtonElement>(null);
  const [picking, setPicking] = useState(false);
  const choose = () => openFilePicker(input.current, kind);
  const errorId = `${id}-error`;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-sm font-medium">{t(COPY[kind].label)}</p>
      {asset === null ? null : (
        <Attached
          kind={kind}
          lessonId={lessonId}
          asset={asset}
          replaceRef={anchor}
          disabled={upload.busy}
          onReplace={choose}
          onRemove={() => onChange(null)}
        />
      )}
      {asset === null && !upload.busy ? (
        <DropZone
          id={id}
          kind={kind}
          dragging={dragging}
          libraryRef={anchor}
          describedBy={error === null ? undefined : errorId}
          onChoose={choose}
          onLibrary={() => setPicking(true)}
        />
      ) : null}
      <UploadStatus
        state={upload.state}
        kind={kind}
        onCancel={upload.cancel}
        onRetry={choose}
        onAgain={upload.again}
      />
      {kind === "video" && upload.state.status === "uploading" ? (
        <p className="text-muted-fg text-meta">{t("courses.editor.media.keepOpen")}</p>
      ) : null}
      {error === null ? null : <FieldError id={errorId}>{error}</FieldError>}
      <FileInput
        inputRef={input}
        kind={kind}
        onFile={(file) => void upload.start(file)}
      />
      <AssetLibraryDialog
        open={picking}
        onOpenChange={setPicking}
        kind={kind}
        only
        returnFocus={anchor}
        onPick={(picked) => {
          upload.reset();
          onChange(picked);
        }}
        onUploadNew={choose}
      />
    </div>
  );
}
