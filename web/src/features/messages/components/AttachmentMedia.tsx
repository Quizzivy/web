import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Download, Image as ImageIcon, ImageOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AudioPlayer } from "@/features/media/components/AudioPlayer";
import { formatBytes } from "@/lib/bytes";
import { cn } from "@/lib/utils";
import type { MessageAttachment } from "../api";
import { KIND_OF, localPicture } from "../attachments";
import {
  BUBBLE_BOX,
  fitPicture,
  PHONE_BOX,
  TILE,
  useLink,
  useMedia,
  useNear,
  type Media,
} from "../media";
import { AttachmentChip } from "./AttachmentChip";

type ChipAction = Parameters<typeof AttachmentChip>[0]["action"];

/** CHIP_WIDTH is a file's width in a bubble or a card: 280, 232 on a phone (DG-234). */
const CHIP_WIDTH = "w-70 max-w-full max-sm:w-58";
/** PLAYER_WIDTH is a sound's, which holds a player too: 300, 240 on a phone. */
const PLAYER_WIDTH = "w-75 max-w-full max-sm:w-60";

/**
 * AttachmentMedia is the file a message carries, by its kind (DG-234): a
 * picture with a preview as the picture (ImageBubble), a PDF as its chip
 * with the first page above it (PdfChip), a sound as its chip with the
 * product's player under it (AudioChip), and anything else as the chip it
 * has always been. Outside a thread (no MediaProvider), and for a PDF or a
 * sound not sent yet, it is the chip. `inverse` is a bubble of the reader's
 * own; `alone` a picture with no text, which has no bubble round it.
 */
export function AttachmentMedia({
  attachment,
  inverse = false,
  alone = false,
  sent,
  action,
}: Readonly<{
  attachment: MessageAttachment;
  inverse?: boolean;
  alone?: boolean;
  sent: boolean;
  action: ChipAction;
}>) {
  const media = useMedia();
  const kind = KIND_OF[attachment.mimeType];
  if (media !== null && kind === "image" && attachment.preview !== null)
    return (
      <ImageBubble
        media={media}
        attachment={attachment}
        preview={attachment.preview}
        inverse={inverse}
        alone={alone}
        sent={sent}
      />
    );
  if (media !== null && sent && kind === "pdf")
    return (
      <PdfChip
        media={media}
        attachment={attachment}
        inverse={inverse}
        action={action}
      />
    );
  if (media !== null && sent && kind === "audio")
    return (
      <AudioChip
        media={media}
        attachment={attachment}
        inverse={inverse}
        action={action}
      />
    );
  return (
    <AttachmentChip
      file={attachment}
      inverse={inverse}
      action={action}
      className={CHIP_WIDTH}
    />
  );
}

/**
 * ImageBubble is a picture in a bubble: a box of its final size from the
 * preview's (no jump as it loads), the preview loaded as it nears the
 * screen, and a button that opens the viewer. While it loads the box is the
 * muted ground with the image icon; if it cannot load, the box says so with
 * Retry and Download. An expired link is renewed once without a word. A
 * picture on its way shows the file from the device when the composer kept
 * it, and the waiting box otherwise.
 */
function ImageBubble({
  media,
  attachment,
  preview,
  inverse,
  alone,
  sent,
}: Readonly<{
  media: Media;
  attachment: MessageAttachment;
  preview: Readonly<{ width: number; height: number }>;
  inverse: boolean;
  alone: boolean;
  sent: boolean;
}>) {
  const { t } = useTranslation();
  const [near, setNode] = useNearRef();
  const device = localPicture(attachment.id);
  const link = useLink(
    media,
    attachment.id,
    "preview",
    sent && near && device === null,
  );
  const src = device ?? link.url ?? null;
  const [loaded, setLoaded] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const renewed = useRef(false);
  const desk = fitPicture(preview, BUBBLE_BOX);
  const phone = fitPicture(preview, PHONE_BOX);
  const size = {
    "--qz-pic-w": `${desk.width}px`,
    "--qz-pic-h": `${desk.height}px`,
    "--qz-pic-pw": `${phone.width}px`,
    "--qz-pic-ph": `${phone.height}px`,
  } as CSSProperties;
  const name = attachment.filename;
  const failed =
    (sent && link.url === null && device === null) || (src !== null && broken === src);
  const shown = src !== null && loaded === src;
  const frame = cn(
    "relative block size-full overflow-hidden",
    alone ? "rounded-2xl border" : "rounded-[10px]",
  );

  const retry = () => {
    renewed.current = true;
    setBroken(null);
    if (link.url === null) link.retry();
    else void link.renew();
  };

  let body;
  if (failed)
    body = (
      <div
        role="alert"
        className={cn(
          frame,
          "bg-muted text-fg flex flex-col items-center justify-center gap-2 border p-3 text-center",
        )}
      >
        <ImageOff aria-hidden="true" className="size-5.5 flex-none" />
        <span className="max-w-[22ch] text-sm">{t("messages.media.imgError")}</span>
        <span className="flex flex-wrap justify-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            {t("common.retry")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            className="size-7.5"
            aria-label={t("messages.chip.download", { name })}
            aria-disabled={media.downloading === attachment.id || undefined}
            onClick={() => {
              if (media.downloading !== attachment.id) media.download?.(attachment);
            }}
          >
            <Download className="size-4" />
          </Button>
        </span>
      </div>
    );
  else {
    const ground =
      inverse && !alone ? "bg-primary-fg/10 text-primary-fg" : "bg-muted text-muted-fg";
    const picture = (
      <>
        {src !== null && (
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className={cn("size-full object-cover", !shown && "opacity-0")}
            onLoad={() => setLoaded(src)}
            onError={() => {
              if (src !== device && !renewed.current) {
                renewed.current = true;
                void link.renew();
                return;
              }
              setBroken(src);
            }}
          />
        )}
        {!shown && (
          <span className="absolute inset-0 grid place-items-center">
            <ImageIcon aria-hidden="true" className="size-6 opacity-55" />
          </span>
        )}
      </>
    );
    body = sent ? (
      <Button
        type="button"
        variant="ghost"
        data-slot="message-picture"
        aria-label={t("messages.media.viewImage", { name })}
        className={cn(TILE, frame, ground, "cursor-zoom-in")}
        onClick={(event) => media.open("image", attachment.id, event.currentTarget)}
      >
        {picture}
      </Button>
    ) : (
      <span role="img" aria-label={name} className={cn(frame, ground)}>
        {picture}
      </span>
    );
  }
  return (
    <div
      ref={setNode}
      data-slot="attachment-picture"
      data-cropped={desk.cropped || undefined}
      style={size}
      className="h-(--qz-pic-h) w-(--qz-pic-w) max-w-full flex-none max-sm:h-(--qz-pic-ph) max-sm:w-(--qz-pic-pw)"
    >
      {body}
    </div>
  );
}

/** useNearRef is useNear in the order a component reads it first. */
function useNearRef(): [boolean, (node: HTMLDivElement | null) => void] {
  const [ref, near] = useNear<HTMLDivElement>();
  return [near, ref];
}

/**
 * PdfChip is a PDF's chip with its first page above the row, cut to its top
 * (132px, 116 on a phone), drawn by pdf.js, which loads only once a PDF comes
 * near the screen. Once the file is read the line under the name gains its
 * page count. The page and the name open the PDF viewer; the chip keeps its
 * Download. A file pdf.js cannot read is the chip as it was.
 */
function PdfChip({
  media,
  attachment,
  inverse,
  action,
}: Readonly<{
  media: Media;
  attachment: MessageAttachment;
  inverse: boolean;
  action: ChipAction;
}>) {
  const { t } = useTranslation();
  const [near, setNode] = useNearRef();
  const link = useLink(media, attachment.id, "original", near);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const renewed = useRef(false);
  const url = link.url;
  const renew = link.renew;

  useEffect(() => {
    if (url === undefined || url === null) return;
    let current = true;
    let cancel = () => {};
    let close = () => {};
    import("../pdf")
      .then(async ({ openPdf, drawPage }) => {
        const task = openPdf(url, true);
        close = () => void task.destroy();
        if (!current) return;
        const doc = await task.promise;
        if (!current) return;
        setPages(doc.numPages);
        const page = await doc.getPage(1);
        const target = canvas.current;
        if (!current || target === null) return;
        const draw = drawPage(page, target, target.clientWidth || 244);
        cancel = draw.cancel;
        await draw.done;
        if (current) setDrawn(true);
      })
      .catch(() => {
        if (!current) return;
        if (!renewed.current) {
          renewed.current = true;
          void renew();
          return;
        }
        setUnreadable(true);
      })
      .finally(() => close());
    return () => {
      current = false;
      cancel();
      close();
    };
    // The link alone starts a reading; renew is a new function each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  if (url === null || unreadable)
    return (
      <AttachmentChip
        file={attachment}
        inverse={inverse}
        action={action}
        className={CHIP_WIDTH}
      />
    );

  const label = t("messages.media.viewPdf", { name: attachment.filename });
  const open = (from: HTMLElement) => media.open("pdf", attachment.id, from);
  return (
    <AttachmentChip
      file={attachment}
      inverse={inverse}
      action={action}
      className={CHIP_WIDTH}
      meta={
        pages === null
          ? undefined
          : t("messages.media.pdfMeta", {
              count: pages,
              size: formatBytes(attachment.bytes),
            })
      }
      open={{ label, onClick: open }}
      preview={
        <div
          ref={setNode}
          data-slot="pdf-page"
          className={cn(
            "h-33 flex-none overflow-hidden px-4.5 pt-3 max-sm:h-29",
            inverse ? "bg-primary-fg/10" : "bg-muted",
          )}
        >
          <Button
            type="button"
            variant="ghost"
            tabIndex={-1}
            aria-hidden="true"
            className={cn(
              TILE,
              "shadow-thumb block size-full cursor-pointer overflow-hidden rounded-t-[3px]",
              drawn ? "bg-paper hover:bg-paper" : "bg-paper/60 hover:bg-paper/60",
            )}
            onClick={(event) => open(event.currentTarget)}
          >
            <canvas
              ref={canvas}
              className={cn("block w-full", !drawn && "invisible")}
            />
          </Button>
        </div>
      }
    />
  );
}

/**
 * AudioChip is a sound's chip with the product's player under it, in its row
 * size, with no speed control (Q5): the length shows before a play, a link
 * that has expired is renewed by the player's Retry, and starting one player
 * pauses any other. On the reader's own bubble it takes the bubble's colours.
 */
function AudioChip({
  media,
  attachment,
  inverse,
  action,
}: Readonly<{
  media: Media;
  attachment: MessageAttachment;
  inverse: boolean;
  action: ChipAction;
}>) {
  const { t } = useTranslation();
  const [near, setNode] = useNearRef();
  const link = useLink(media, attachment.id, "original", near);
  return (
    <AttachmentChip
      file={attachment}
      inverse={inverse}
      action={action}
      className={PLAYER_WIDTH}
    >
      <div ref={setNode} className={cn("min-h-8", inverse && "on-primary")}>
        {link.url === null && (
          <Button
            type="button"
            variant="link"
            size="xs"
            className="px-0"
            onClick={link.retry}
          >
            {t("common.retry")}
          </Button>
        )}
        {link.url !== null && link.url !== undefined && (
          <AudioPlayer
            src={link.url}
            label={attachment.filename}
            size="row"
            preload="metadata"
            onRetry={() => void link.renew()}
          />
        )}
      </div>
    </AttachmentChip>
  );
}
