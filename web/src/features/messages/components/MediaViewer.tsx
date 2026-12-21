import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  FileX,
  ImageOff,
  LoaderCircle,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Tooltip } from "@/components/shared/Tooltip";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import {
  isPicture,
  MAX_ZOOM,
  nextZoom,
  TILE,
  useLink,
  type Media,
  type MediaFile,
  type Opened,
  type ViewedFile,
} from "../media";
import type { drawPage, PDFDocumentLoadingTask, PDFDocumentProxy } from "../pdf";

type Draw = typeof drawPage;
import { clock, dayLabel } from "../time";

/*
  The media viewers (DG-234): a picture of the thread, or a PDF, full screen
  on the near-black ground in both themes (Q7). This module is a chunk of its
  own, loaded on the first open; pdf.js is a further chunk the PDF viewer
  loads. The product's Dialog holds the focus and gives it back.
*/

/** PAGE_ZOOMS are the PDF viewer's, as a share of the page's fitted width. */
const PAGE_ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const PAN_STEP = 60;
const SWIPE = 50;
const SWIPE_CLOSE = 80;

/** MediaViewer opens the picture viewer or the PDF viewer on `opened`. */
export default function MediaViewer({
  opened,
  media,
  onClose,
}: Readonly<{ opened: Opened; media: Media; onClose: () => void }>) {
  if (opened.kind === "pdf") {
    const file = media.files.find((f) => f.attachment.id === opened.id);
    if (file === undefined) return null;
    return <PdfViewer file={file} media={media} from={opened.from} onClose={onClose} />;
  }
  return <ImageViewer opened={opened} media={media} onClose={onClose} />;
}

/** useWhen words when a file was sent: "Hôm nay 21:40". */
function useWhen(at: string): string {
  const { t } = useTranslation();
  const locale = useLocale();
  return `${dayLabel(at, new Date(), locale, t)} ${clock(at, locale)}`;
}

/** useSize is an element's content box, kept as it changes. */
function useSize<E extends HTMLElement>(): [
  (node: E | null) => void,
  Readonly<{ width: number; height: number }>,
  E | null,
] {
  const [node, setNode] = useState<E | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (node === null || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box) setSize({ width: box.width, height: box.height });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return [setNode, size, node];
}

/**
 * Frame is the viewers' shared frame: the product's Dialog over the whole
 * window on the viewer's ground, named by `label`. Esc and Close close it,
 * and the focus goes back to `from`, the file that opened it.
 */
function Frame({
  label,
  from,
  onClose,
  onKeyDown,
  children,
}: Readonly<{
  label: string;
  from: HTMLElement | null;
  onClose: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  children: ReactNode;
}>) {
  const content = useRef<HTMLDivElement>(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        data-slot="media-viewer"
        showCloseButton={false}
        overlayClassName="bg-viewer"
        aria-describedby={undefined}
        ref={content}
        onOpenAutoFocus={(event) => {
          // The frame itself takes the focus, so Esc closes it at once
          // rather than first closing a control's tooltip.
          event.preventDefault();
          content.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          from?.focus();
        }}
        onKeyDown={onKeyDown}
        className="bg-viewer text-viewer-fg top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 shadow-none sm:max-w-none"
      >
        <DialogTitle className="sr-only">{label}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

const BAR_BUTTON =
  "text-viewer-fg hover:bg-viewer-fg/12 hover:text-viewer-fg dark:hover:bg-viewer-fg/12 aria-disabled:text-viewer-fg/40 aria-disabled:hover:bg-transparent aria-disabled:hover:text-viewer-fg/40 size-8 max-sm:size-11";

/** BarButton is a control of the viewer's top bar: an icon, named, with its tooltip. */
function BarButton({
  label,
  onClick,
  disabled = false,
  children,
}: Readonly<{
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}>) {
  return (
    <Tooltip label={label}>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className={BAR_BUTTON}
        aria-label={label}
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) onClick();
        }}
      >
        {children}
      </Button>
    </Tooltip>
  );
}

/** DownloadButton is the top bar's Download, on a page that gives one. */
function DownloadButton({
  attachment,
  media,
}: Readonly<{ attachment: ViewedFile; media: Media }>) {
  const { t } = useTranslation();
  const { download } = media;
  if (download === null) return null;
  return (
    <BarButton
      label={t("messages.chip.download", { name: attachment.filename })}
      disabled={media.downloading === attachment.id}
      onClick={() => download(attachment)}
    >
      <Download className="size-4" />
    </BarButton>
  );
}

/** ZoomGroup is zoom out, the zoom as a percentage (back to fit), and zoom in. */
function ZoomGroup({
  percent,
  canOut,
  canIn,
  onOut,
  onFit,
  onIn,
}: Readonly<{
  percent: number;
  canOut: boolean;
  canIn: boolean;
  onOut: () => void;
  onFit: () => void;
  onIn: () => void;
}>) {
  const { t } = useTranslation();
  const level = `${percent}%`;
  return (
    <div className="bg-viewer-fg/8 rounded-ctl flex items-center gap-0.5 p-0.5">
      <BarButton label={t("messages.media.zoomOut")} onClick={onOut} disabled={!canOut}>
        <ZoomOut className="size-4" />
      </BarButton>
      <Tooltip label={t("messages.media.zoomFit")}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-slot="zoom-level"
          className="text-viewer-fg hover:bg-viewer-fg/12 hover:text-viewer-fg dark:hover:bg-viewer-fg/12 h-8 min-w-13 px-1.5 tabular-nums"
          aria-label={t("messages.media.zoomFit")}
          onClick={onFit}
        >
          {level}
        </Button>
      </Tooltip>
      <BarButton label={t("messages.media.zoomIn")} onClick={onIn} disabled={!canIn}>
        <ZoomIn className="size-4" />
      </BarButton>
    </div>
  );
}

/** Heading is the top bar's file: its name, and who sent it and when if somebody did. */
function Heading({ file, lead }: Readonly<{ file: MediaFile; lead: ReactNode }>) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      {lead}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{file.attachment.filename}</p>
        {file.sender !== null && file.at !== null && (
          <SentLine name={file.sender.name} at={file.at} />
        )}
      </div>
    </div>
  );
}

function SentLine({ name, at }: Readonly<{ name: string; at: string }>) {
  const { t } = useTranslation();
  const when = useWhen(at);
  return (
    <p className="text-viewer-fg/70 truncate text-xs">
      {t("messages.media.sentBy", { name, when })}
    </p>
  );
}

/** Failure is a viewer's error: a sentence, and Retry and Download when there is one. */
function Failure({
  icon,
  text,
  attachment,
  media,
  onRetry,
}: Readonly<{
  icon: ReactNode;
  text: string;
  attachment: ViewedFile;
  media: Media;
  onRetry?: (() => void) | undefined;
}>) {
  const { t } = useTranslation();
  const { download } = media;
  const solid = "bg-viewer-fg text-viewer hover:bg-viewer-fg/90";
  return (
    <div
      role="alert"
      className="m-auto flex flex-col items-center gap-3 p-6 text-center"
    >
      <span className="bg-viewer-fg/10 grid size-11 place-items-center rounded-xl">
        {icon}
      </span>
      <p className="max-w-[34ch] text-sm">{text}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {onRetry && (
          <Button
            type="button"
            variant="ghost"
            className="text-viewer-fg hover:bg-viewer-fg/12 hover:text-viewer-fg dark:hover:bg-viewer-fg/12 border-viewer-fg/30 border"
            onClick={onRetry}
          >
            {t("common.retry")}
          </Button>
        )}
        {download !== null && (
          <Button
            type="button"
            className={solid}
            aria-disabled={media.downloading === attachment.id || undefined}
            onClick={() => {
              if (media.downloading !== attachment.id) download(attachment);
            }}
          >
            <Download aria-hidden="true" />
            {t("messages.chip.download", { name: attachment.filename })}
          </Button>
        )}
      </div>
    </div>
  );
}

type Point = Readonly<{ x: number; y: number }>;

/**
 * ImageViewer shows the thread's pictures one at a time, from the one that
 * opened it. Previous and next (←, →, the arrows, a swipe, the strip) go
 * through every picture of the thread's loaded messages, in order. Zoom: the
 * buttons, + − 0, Ctrl and the wheel, a pinch, a double click or tap; a
 * picture larger than the screen is dragged, or moved with the arrow keys.
 * The original loads over the preview, which shows softened until it
 * arrives. A click on the ground outside the picture closes it, as Esc and
 * Close do; a swipe down closes it on a phone.
 */
function ImageViewer({
  opened,
  media,
  onClose,
}: Readonly<{ opened: Opened; media: Media; onClose: () => void }>) {
  const { t } = useTranslation();
  const wide = useMediaQuery("(min-width: 640px)");
  const stripRoom = useMediaQuery("(min-width: 900px)");
  const list = media.files.filter((f) => isPicture(f.attachment));
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      list.findIndex((f) => f.attachment.id === opened.id),
    ),
  );
  const [zoom, setZoom] = useState<number | null>(null);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [setStage, stage, stageNode] = useSize<HTMLDivElement>();
  const file = list[Math.min(index, list.length - 1)];
  const attachment = file?.attachment;
  const id = attachment?.id ?? opened.id;
  const preview = useLink(media, id, "preview", true);
  const original = useLink(media, id, "original", true);
  const [natural, setNatural] = useState<{ id: string; w: number; h: number } | null>(
    null,
  );
  const [shown, setShown] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const renewed = useRef<string | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{
    start: Point;
    offset: Point;
    scale: number;
    distance: number;
    moved: boolean;
    touch: boolean;
  } | null>(null);
  const lastTap = useRef(0);
  const ignoreClick = useRef(false);

  const size = attachment?.preview ?? { width: 1, height: 1 };
  const nat =
    natural !== null && natural.id === id
      ? { w: natural.w, h: natural.h }
      : { w: size.width, h: size.height };
  const fit =
    stage.width > 0 && stage.height > 0
      ? Math.min(1, stage.width / nat.w, stage.height / nat.h)
      : 1;
  const scale = zoom ?? fit;
  const boxW = nat.w * scale;
  const boxH = nat.h * scale;
  const limit = {
    x: Math.max(0, (boxW - stage.width) / 2),
    y: Math.max(0, (boxH - stage.height) / 2),
  };
  const at = {
    x: Math.max(-limit.x, Math.min(limit.x, offset.x)),
    y: Math.max(-limit.y, Math.min(limit.y, offset.y)),
  };
  const originalUrl = original.url;
  const failed =
    originalUrl === null || (originalUrl !== undefined && broken === originalUrl);
  const sharp =
    originalUrl !== undefined && originalUrl !== null && shown === originalUrl;

  const setScale = (next: number | null) => {
    setZoom(next === null || next <= fit + 0.001 ? null : Math.min(MAX_ZOOM, next));
    if (next === null || next <= fit + 0.001) setOffset({ x: 0, y: 0 });
  };
  const go = (to: number) => {
    if (to < 0 || to >= list.length || to === index) return;
    setIndex(to);
    setZoom(null);
    setOffset({ x: 0, y: 0 });
  };

  useEffect(() => {
    if (stageNode === null) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      setZoom((held) => {
        const from = held ?? fit;
        const next = Math.min(MAX_ZOOM, from * Math.exp(-event.deltaY * 0.0015));
        return next <= fit + 0.001 ? null : next;
      });
    };
    stageNode.addEventListener("wheel", onWheel, { passive: false });
    return () => stageNode.removeEventListener("wheel", onWheel);
  }, [stageNode, fit]);

  if (file === undefined || attachment === undefined) return null;
  const many = list.length > 1;
  const name = attachment.filename;
  const label = t("messages.media.viewerLabel", {
    name,
    n: index + 1,
    total: list.length,
  });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const zoomed = zoom !== null;
    const pan = (dx: number, dy: number) => setOffset({ x: at.x + dx, y: at.y + dy });
    const keys: Record<string, () => void> = {
      ArrowLeft: () => (zoomed ? pan(PAN_STEP, 0) : go(index - 1)),
      ArrowRight: () => (zoomed ? pan(-PAN_STEP, 0) : go(index + 1)),
      ArrowUp: () => zoomed && pan(0, PAN_STEP),
      ArrowDown: () => zoomed && pan(0, -PAN_STEP),
      "+": () => setScale(nextZoom(scale, fit, true)),
      "=": () => setScale(nextZoom(scale, fit, true)),
      "-": () => setScale(nextZoom(scale, fit, false)),
      _: () => setScale(nextZoom(scale, fit, false)),
      "0": () => setScale(null),
    };
    const run = keys[event.key];
    if (run === undefined || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    run();
  };

  const toggleZoom = () => setScale(zoom === null ? 2 : null);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);
    const points = [...pointers.current.values()];
    gesture.current = {
      start: { x: event.clientX, y: event.clientY },
      offset: at,
      scale,
      distance:
        points.length === 2
          ? Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y)
          : 0,
      moved: false,
      touch: event.pointerType === "touch",
    };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const held = gesture.current;
    if (held === null || !pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const dx = event.clientX - held.start.x;
    const dy = event.clientY - held.start.y;
    if (Math.hypot(dx, dy) > 8) held.moved = true;
    const points = [...pointers.current.values()];
    if (points.length === 2 && held.distance > 0) {
      const distance = Math.hypot(
        points[0]!.x - points[1]!.x,
        points[0]!.y - points[1]!.y,
      );
      setScale(held.scale * (distance / held.distance));
      return;
    }
    if (zoom !== null) setOffset({ x: held.offset.x + dx, y: held.offset.y + dy });
  };
  const swipe = (dx: number, dy: number) => {
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy))
      go(dx < 0 ? index + 1 : index - 1);
    else if (dy > SWIPE_CLOSE && dy > Math.abs(dx)) onClose();
  };
  const tap = () => {
    const now = Date.now();
    if (now - lastTap.current >= 300) {
      lastTap.current = now;
      return;
    }
    lastTap.current = 0;
    ignoreClick.current = true;
    toggleZoom();
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const held = gesture.current;
    const pinched = pointers.current.size > 1;
    pointers.current.delete(event.pointerId);
    if (held === null) return;
    if (pointers.current.size === 0) gesture.current = null;
    ignoreClick.current = held.moved;
    if (!held.touch || pinched) return;
    if (!held.moved) tap();
    else if (zoom === null)
      swipe(event.clientX - held.start.x, event.clientY - held.start.y);
  };

  return (
    <Frame label={label} from={opened.from} onClose={onClose} onKeyDown={onKeyDown}>
      <div className="flex h-15 flex-none items-center gap-1 pr-4 pl-5 max-sm:h-14 max-sm:px-1.5">
        {!wide && (
          <BarButton label={t("common.close")} onClick={onClose}>
            <X className="size-5" />
          </BarButton>
        )}
        <Heading
          file={file}
          lead={
            wide && file.sender !== null ? (
              <Avatar
                name={file.sender.name}
                src={file.sender.avatarUrl}
                className="bg-viewer-fg/12 text-viewer-fg"
              />
            ) : null
          }
        />
        {many && (
          <span
            aria-live="polite"
            data-slot="viewer-count"
            className="text-viewer-fg/85 px-2 text-sm whitespace-nowrap tabular-nums"
          >
            {t("messages.media.count", { n: index + 1, total: list.length })}
          </span>
        )}
        {wide && !failed && (
          <ZoomGroup
            percent={Math.round(scale * 100)}
            canOut={zoom !== null}
            canIn={scale < MAX_ZOOM - 0.001}
            onOut={() => setScale(nextZoom(scale, fit, false))}
            onFit={() => setScale(null)}
            onIn={() => setScale(nextZoom(scale, fit, true))}
          />
        )}
        <DownloadButton attachment={attachment} media={media} />
        {wide && (
          <BarButton label={t("common.close")} onClick={onClose}>
            <X className="size-4.5" />
          </BarButton>
        )}
      </div>

      <div className="relative flex min-h-0 flex-1">
        {failed ? (
          <Failure
            icon={<ImageOff aria-hidden="true" className="size-5" />}
            text={t("messages.media.imgError")}
            attachment={attachment}
            media={media}
            onRetry={() => {
              setBroken(null);
              renewed.current = id;
              if (originalUrl === null) original.retry();
              else void original.renew();
            }}
          />
        ) : (
          <div
            ref={setStage}
            data-slot="viewer-stage"
            role="presentation"
            className="relative min-h-0 flex-1 touch-none overflow-hidden select-none sm:mx-18 sm:my-3"
            onClick={(event) => {
              if (ignoreClick.current) {
                ignoreClick.current = false;
                return;
              }
              if (event.target === event.currentTarget) onClose();
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <div
              role="presentation"
              data-slot="viewer-picture"
              data-zoom={zoom === null ? "fit" : Math.round(scale * 100)}
              className={cn(
                "absolute top-1/2 left-1/2",
                zoom === null ? "cursor-zoom-in" : "cursor-grab active:cursor-grabbing",
              )}
              style={{
                width: `${boxW}px`,
                height: `${boxH}px`,
                transform: `translate(calc(-50% + ${at.x}px), calc(-50% + ${at.y}px))`,
              }}
              onDoubleClick={() => {
                if (Date.now() - lastTap.current < 500) return;
                toggleZoom();
              }}
            >
              {preview.url && !sharp && (
                <img
                  src={preview.url}
                  alt=""
                  draggable={false}
                  className="absolute inset-0 size-full object-contain blur-sm"
                />
              )}
              {originalUrl && (
                <img
                  src={originalUrl}
                  alt={name}
                  draggable={false}
                  className={cn(
                    "absolute inset-0 size-full object-contain",
                    !sharp && "opacity-0",
                  )}
                  onLoad={(event) => {
                    const img = event.currentTarget;
                    setShown(originalUrl);
                    if (img.naturalWidth > 0)
                      setNatural({ id, w: img.naturalWidth, h: img.naturalHeight });
                  }}
                  onError={() => {
                    if (renewed.current !== id) {
                      renewed.current = id;
                      void original.renew();
                      return;
                    }
                    setBroken(originalUrl);
                  }}
                />
              )}
            </div>
            {!sharp && (
              <span
                role="status"
                className="bg-viewer/70 absolute bottom-5 left-1/2 inline-flex h-8 -translate-x-1/2 items-center gap-2 rounded-full px-3 text-xs"
              >
                <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                {t("messages.media.loadingFull")}
              </span>
            )}
          </div>
        )}
        {many && wide && (
          <>
            <Arrow side="prev" disabled={index === 0} onClick={() => go(index - 1)} />
            <Arrow
              side="next"
              disabled={index === list.length - 1}
              onClick={() => go(index + 1)}
            />
          </>
        )}
      </div>

      {many && stripRoom && (
        <div className="flex flex-none items-center justify-center gap-2 px-4 pt-3 pb-4">
          {list.map((f, i) => (
            <Thumb
              key={f.attachment.id}
              file={f}
              n={i + 1}
              current={i === index}
              media={media}
              onClick={() => go(i)}
            />
          ))}
        </div>
      )}
      {many && !wide && (
        <p className="text-viewer-fg/60 flex-none px-4 pt-2.5 pb-4.5 text-center text-xs">
          {t("messages.media.swipeHint")}
        </p>
      )}
    </Frame>
  );
}

/** Arrow is the previous or next picture, at the side of the picture. */
function Arrow({
  side,
  disabled,
  onClick,
}: Readonly<{ side: "prev" | "next"; disabled: boolean; onClick: () => void }>) {
  const { t } = useTranslation();
  const label = t(side === "prev" ? "messages.media.prev" : "messages.media.next");
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xl"
      className={cn(
        "bg-viewer-fg/12 text-viewer-fg hover:bg-viewer-fg/20 hover:text-viewer-fg dark:hover:bg-viewer-fg/20 aria-disabled:hover:bg-viewer-fg/12 aria-disabled:text-viewer-fg/35 aria-disabled:hover:text-viewer-fg/35 absolute top-1/2 size-11 -translate-y-1/2 rounded-full",
        side === "prev" ? "left-5" : "right-5",
      )}
      aria-label={label}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onClick();
      }}
    >
      {side === "prev" ? (
        <ChevronLeft className="size-5.5" />
      ) : (
        <ChevronRight className="size-5.5" />
      )}
    </Button>
  );
}

/** Thumb is a picture of the strip; the current one is outlined. */
function Thumb({
  file,
  n,
  current,
  media,
  onClick,
}: Readonly<{
  file: MediaFile;
  n: number;
  current: boolean;
  media: Media;
  onClick: () => void;
}>) {
  const { t } = useTranslation();
  const link = useLink(media, file.attachment.id, "preview", true);
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={t("messages.media.thumb", { n, name: file.attachment.filename })}
      aria-current={current || undefined}
      className={cn(
        TILE,
        "bg-viewer-fg/10 hover:bg-viewer-fg/10 dark:hover:bg-viewer-fg/10 size-14 flex-none overflow-hidden rounded-lg",
        current ? "ring-viewer-fg ring-2" : "opacity-55 hover:opacity-85",
      )}
      onClick={onClick}
    >
      {link.url && (
        <img
          src={link.url}
          alt=""
          draggable={false}
          className="size-full object-cover"
        />
      )}
    </Button>
  );
}

/**
 * PdfViewer is the picture viewer's frame for a PDF: the pages down the
 * screen, each drawn by pdf.js as it comes into view, the page the reader is
 * on and the count, zoom, Download and Close. A file pdf.js cannot read says
 * so beside Download.
 */
function PdfViewer({
  file,
  media,
  from,
  onClose,
}: Readonly<{
  file: MediaFile;
  media: Media;
  from: HTMLElement | null;
  onClose: () => void;
}>) {
  const { t } = useTranslation();
  const wide = useMediaQuery("(min-width: 640px)");
  const attachment = file.attachment;
  const link = useLink(media, attachment.id, "original", true);
  const [doc, setDoc] = useState<Readonly<{
    doc: PDFDocumentProxy;
    ratio: number;
    draw: Draw;
  }> | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [setScroller, room, scroller] = useSize<HTMLDivElement>();
  const renewed = useRef(false);
  const url = link.url;
  const renew = link.renew;

  useEffect(() => {
    if (url === undefined || url === null) return;
    let current = true;
    let task: PDFDocumentLoadingTask | null = null;
    import("../pdf")
      .then(async ({ openPdf, drawPage }) => {
        if (!current) return;
        task = openPdf(url, false);
        const opened = await task.promise;
        const first = await opened.getPage(1);
        const view = first.getViewport({ scale: 1 });
        if (current)
          setDoc({ doc: opened, ratio: view.height / view.width, draw: drawPage });
      })
      .catch(() => {
        if (!current) return;
        if (!renewed.current) {
          renewed.current = true;
          void renew();
          return;
        }
        setUnreadable(true);
      });
    return () => {
      current = false;
      if (task !== null) void task.destroy();
    };
    // The link alone starts a reading; renew is a new function each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const failed = url === null || unreadable;
  const total = doc?.doc.numPages ?? 0;
  const fitted = Math.min(820, Math.max(0, room.width - (wide ? 48 : 24))) || 620;
  const width = Math.round(fitted * zoom);

  const step = (up: boolean) => {
    const next = up
      ? (PAGE_ZOOMS.find((z) => z > zoom + 0.001) ?? zoom)
      : ([...PAGE_ZOOMS].reverse().find((z) => z < zoom - 0.001) ?? zoom);
    setZoom(next);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, () => void> = {
      "+": () => step(true),
      "=": () => step(true),
      "-": () => step(false),
      _: () => step(false),
      "0": () => setZoom(1),
    };
    const run = keys[event.key];
    if (run === undefined || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    run();
  };

  return (
    <Frame
      label={attachment.filename}
      from={from}
      onClose={onClose}
      onKeyDown={onKeyDown}
    >
      <div className="flex h-15 flex-none items-center gap-1 pr-4 pl-5 max-sm:h-14 max-sm:px-1.5">
        {!wide && (
          <BarButton label={t("common.close")} onClick={onClose}>
            <X className="size-5" />
          </BarButton>
        )}
        <Heading
          file={file}
          lead={
            wide ? (
              <span className="bg-viewer-fg/12 grid size-8 flex-none place-items-center rounded-lg">
                <FileText aria-hidden="true" className="size-4" />
              </span>
            ) : null
          }
        />
        {doc !== null && !failed && (
          <span
            aria-live="polite"
            data-slot="viewer-page"
            className="text-viewer-fg/85 px-2 text-sm whitespace-nowrap tabular-nums"
          >
            {t("messages.media.page", { n: page, total })}
          </span>
        )}
        {wide && doc !== null && !failed && (
          <ZoomGroup
            percent={Math.round(zoom * 100)}
            canOut={zoom > PAGE_ZOOMS[0]! + 0.001}
            canIn={zoom < PAGE_ZOOMS.at(-1)! - 0.001}
            onOut={() => step(false)}
            onFit={() => setZoom(1)}
            onIn={() => step(true)}
          />
        )}
        <DownloadButton attachment={attachment} media={media} />
        {wide && (
          <BarButton label={t("common.close")} onClick={onClose}>
            <X className="size-4.5" />
          </BarButton>
        )}
      </div>
      {failed && (
        <Failure
          icon={<FileX aria-hidden="true" className="size-5" />}
          text={t("messages.media.pdfError")}
          attachment={attachment}
          media={media}
        />
      )}
      {!failed && doc === null && (
        <div
          role="status"
          className="text-viewer-fg/80 m-auto flex flex-col items-center gap-2.5 text-sm"
        >
          <LoaderCircle aria-hidden="true" className="size-5.5 animate-spin" />
          {t("messages.media.pdfLoading")}
        </div>
      )}
      {!failed && doc !== null && (
        <div
          ref={setScroller}
          data-slot="viewer-pages"
          className="min-h-0 flex-1 overflow-auto p-6 max-sm:p-3"
          onScroll={(event) => {
            const box = event.currentTarget;
            const mark = box.scrollTop + box.clientHeight / 3;
            let at = 1;
            for (const node of box.querySelectorAll<HTMLElement>("[data-page]"))
              if (node.offsetTop <= mark) at = Number(node.dataset["page"]);
            setPage(at);
          }}
        >
          <div className="mx-auto flex w-fit flex-col items-center gap-4">
            {Array.from({ length: total }, (_, i) => (
              <PdfPage
                key={i + 1}
                doc={doc.doc}
                draw={doc.draw}
                n={i + 1}
                width={width}
                ratio={doc.ratio}
                root={scroller}
              />
            ))}
          </div>
        </div>
      )}
    </Frame>
  );
}

/** PdfPage is one page, its room kept from the first page's shape, drawn once near the view. */
function PdfPage({
  doc,
  draw: drawPage,
  n,
  width,
  ratio,
  root,
}: Readonly<{
  doc: PDFDocumentProxy;
  draw: Draw;
  n: number;
  width: number;
  ratio: number;
  root: HTMLElement | null;
}>) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    if (near || node === null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { root, rootMargin: "100% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [near, node, root]);

  useEffect(() => {
    if (!near) return;
    let current = true;
    let cancel = () => {};
    void doc.getPage(n).then(async (page) => {
      const target = canvas.current;
      if (!current || target === null) return;
      const draw = drawPage(page, target, width);
      cancel = draw.cancel;
      setHeight(draw.height);
      await draw.done.catch(() => {});
    });
    return () => {
      current = false;
      cancel();
    };
  }, [near, doc, drawPage, n, width]);

  return (
    <div
      ref={setNode}
      data-page={n}
      className="bg-paper shadow-float flex-none"
      style={{
        width: `${width}px`,
        height: `${height ?? Math.round(width * ratio)}px`,
      }}
    >
      <canvas ref={canvas} className="block size-full" />
    </div>
  );
}
