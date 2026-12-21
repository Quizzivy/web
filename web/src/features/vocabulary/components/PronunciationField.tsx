import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AudioLines, Library, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { LibraryAsset, MediaAsset } from "@/features/media/api";
import { AssetLibraryDialog } from "@/features/media/components/AssetLibraryDialog";
import { AUDIO_AND_IMAGES } from "@/features/media/limits";
import { AudioPlayer } from "@/features/media/components/AudioPlayer";
import { FileInput } from "@/features/media/components/FileInput";
import { UploadStatus } from "@/features/media/components/UploadStatus";
import { openFilePicker } from "@/features/media/filePicker";
import { assetMeta } from "@/features/media/format";
import { useMediaUpload } from "@/features/media/useMediaUpload";
import { useFileDrop } from "@/hooks/useFileDrop";
import { cn } from "@/lib/utils";

/** WordAudio is a word's recording: its id, and its file unless that can no longer be read. */
export type WordAudio = Readonly<{
  id: string;
  asset: MediaAsset | LibraryAsset | null;
}>;

const SMALL = "rounded-ctl h-8 px-3 text-sm max-[767px]:h-10";

/**
 * PronunciationField is the word dialog's recording: a drop zone with "Choose
 * file" and "From Media" while there is none, and the file's card with
 * Replace and Remove once there is one. A file is checked and uploaded to
 * Media by R4's own controls, whose progress and refusals show in its place;
 * `onBusyChange` tells the dialog an upload is under way. With `disabled` a
 * dropped file is ignored.
 */
export function PronunciationField({
  audio,
  onChange,
  onBusyChange,
  disabled = false,
}: Readonly<{
  audio: WordAudio | null;
  onChange: (audio: WordAudio | null) => void;
  onBusyChange: (busy: boolean) => void;
  disabled?: boolean;
}>) {
  const { t } = useTranslation();
  const labelId = useId();
  const input = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLButtonElement>(null);
  const [picking, setPicking] = useState(false);
  const upload = useMediaUpload({
    onUploaded: (asset) => onChange({ id: asset.id, asset }),
  });
  const { busy } = upload;
  const tellBusy = useEffectEvent((next: boolean) => onBusyChange(next));
  useEffect(() => tellBusy(busy), [busy]);
  const dragging = useFileDrop((files) => upload.dropped(files), !busy && !disabled);
  const quiet = upload.state.status === "idle" || upload.state.status === "cancelled";
  const choose = () => openFilePicker(input.current, "audio");

  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-1.5">
      <p id={labelId} className="text-meta font-medium">
        {t("vocabulary.audio.label")}
        <span className="text-muted-fg font-normal"> {t("formDialog.optional")}</span>
      </p>
      {audio === null ? null : (
        <AttachedAudio
          audio={audio}
          onReplace={choose}
          onRemove={() => onChange(null)}
        />
      )}
      {audio === null && quiet ? (
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-3.5 gap-y-3 rounded-lg border-[1.5px] border-dashed px-4 py-3.5",
            dragging && "border-primary bg-muted",
          )}
        >
          <span
            aria-hidden="true"
            className="bg-muted grid size-9 flex-none place-items-center rounded-lg"
          >
            <AudioLines className="size-4.25" />
          </span>
          <span className="min-w-0 flex-[1_1_200px]">
            <span className="text-ui block font-medium">
              {t("vocabulary.audio.drop")}
            </span>
            <span className="text-muted-fg block text-xs leading-normal">
              {t("vocabulary.audio.limits")}
            </span>
          </span>
          <span className="flex flex-wrap gap-1.5">
            <Button type="button" variant="outline" className={SMALL} onClick={choose}>
              <Upload aria-hidden="true" className="size-3.5" />
              {t("questionEditor.questionMedia.choose")}
            </Button>
            <Button
              ref={anchor}
              type="button"
              variant="ghost"
              className={SMALL}
              onClick={() => setPicking(true)}
            >
              <Library aria-hidden="true" className="size-3.5" />
              {t("questionEditor.questionMedia.fromMedia")}
            </Button>
          </span>
        </div>
      ) : null}
      {quiet ? null : (
        <UploadStatus state={upload.state} onCancel={upload.cancel} onRetry={choose} />
      )}
      {audio === null && !busy ? (
        <p className="text-muted-fg text-xs leading-[1.45]">
          {t("vocabulary.audio.hint")}
        </p>
      ) : null}
      <FileInput
        inputRef={input}
        kind="audio"
        onFile={(file) => upload.dropped([file])}
      />
      <AssetLibraryDialog
        kinds={AUDIO_AND_IMAGES}
        open={picking}
        onOpenChange={setPicking}
        kind="audio"
        returnFocus={anchor}
        onPick={(asset) => {
          if (asset.kind === "audio") onChange({ id: asset.id, asset });
        }}
        onUploadNew={choose}
      />
    </div>
  );
}

function AttachedAudio({
  audio,
  onReplace,
  onRemove,
}: Readonly<{ audio: WordAudio; onReplace: () => void; onRemove: () => void }>) {
  const { t } = useTranslation();
  const asset = audio.asset;
  const name = asset?.originalFilename ?? t("vocabulary.audio.attached");
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <span
          aria-hidden="true"
          className="bg-info-soft text-info-ink grid size-9 flex-none place-items-center rounded-lg"
        >
          <AudioLines className="size-4.25" />
        </span>
        <span className="min-w-0 flex-1">
          <span title={name} className="text-ui block truncate font-medium">
            {name}
          </span>
          {asset === null ? null : (
            <span className="text-muted-fg block text-xs">{assetMeta(asset, t)}</span>
          )}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t("vocabulary.audio.replace")}
          className="text-meta px-2.5"
          onClick={onReplace}
        >
          {t("questionEditor.questionMedia.replace")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("vocabulary.audio.remove")}
          title={t("vocabulary.audio.remove")}
          className="text-muted-fg hover:text-danger-ink"
          onClick={onRemove}
        >
          <Trash2 aria-hidden="true" className="size-3.75" />
        </Button>
      </div>
      {asset === null ? null : (
        <div className="bg-sidebar border-t px-3 py-2.5">
          <AudioPlayer
            src={asset.url}
            label={asset.originalFilename}
            durationMs={asset.durationMs}
            size="row"
          />
        </div>
      )}
    </div>
  );
}
