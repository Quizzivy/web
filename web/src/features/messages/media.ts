import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { MessageAttachment } from "./api";
import type { LinkCache, AttachmentVariant } from "./attachmentLinks";
import { KIND_OF } from "./attachments";

/** ViewedFile is what the viewers read of a file: its name, its type and its preview's size. */
export type ViewedFile = Pick<
  MessageAttachment,
  "id" | "filename" | "mimeType" | "preview"
>;

/**
 * MediaFile is a file the viewers open, with who sent it and when, which they
 * name in their top bar (DG-234). Both are null for a file nobody sent, as a
 * lesson's picture.
 */
export type MediaFile = Readonly<{
  attachment: ViewedFile;
  sender: Readonly<{ name: string; avatarUrl: string | null }> | null;
  at: string | null;
}>;

/** Sent is the part of a message a thread's files are read from. */
type Sent = Readonly<{
  attachment: MessageAttachment | null;
  sender: Readonly<{ name: string; avatarUrl: string | null }>;
  createdAt: string;
}>;

/** mediaFilesOf is every file among a thread's loaded messages, oldest first. */
export function mediaFilesOf(messages: readonly Sent[] | undefined): MediaFile[] {
  return (messages ?? [])
    .filter((m): m is Sent & { attachment: MessageAttachment } => m.attachment !== null)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    .map((m) => ({
      attachment: m.attachment,
      sender: { name: m.sender.name, avatarUrl: m.sender.avatarUrl },
      at: m.createdAt,
    }));
}

/** isPicture tells a file the thread draws as a picture: a PNG or JPEG with a preview. */
export function isPicture(attachment: ViewedFile): boolean {
  return KIND_OF[attachment.mimeType] === "image" && attachment.preview !== null;
}

/** Box is the most a picture may take in a bubble, in CSS pixels. */
export type Box = Readonly<{ width: number; height: number }>;

/** BUBBLE_BOX is a picture's room in a bubble on a computer; PHONE_BOX on a phone (Q4). */
export const BUBBLE_BOX: Box = { width: 280, height: 320 };
export const PHONE_BOX: Box = { width: 232, height: 280 };

/** CROP is the furthest a picture's sides may part in a bubble, 1:3 either way. */
const CROP = 3;

/**
 * fitPicture sizes a picture in a bubble from its preview's size, before it
 * loads: its proportions kept, within `box`, never larger than the preview.
 * A picture longer than 1:3 on either side is cut to 1:3 (the bubble covers
 * it; the viewer shows it whole). `cropped` says so.
 */
export function fitPicture(
  preview: Readonly<{ width: number; height: number }>,
  box: Box,
): Readonly<{ width: number; height: number; cropped: boolean }> {
  const w = Math.max(1, preview.width);
  const h = Math.max(1, preview.height);
  const cw = Math.min(w, CROP * h);
  const ch = Math.min(h, CROP * w);
  const scale = Math.min(1, box.width / cw, box.height / ch);
  return {
    width: Math.max(1, Math.round(cw * scale)),
    height: Math.max(1, Math.round(ch * scale)),
    cropped: cw < w || ch < h,
  };
}

/** ZOOMS are the steps of the picture viewer's zoom, as a share of the picture's own size. */
export const ZOOMS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
/** MAX_ZOOM is the most the picture viewer zooms in, 400%. */
export const MAX_ZOOM = 4;

/**
 * nextZoom is the zoom step after `scale` (in, or out when `up` is false), or
 * null for back to fit: zooming out never goes below the picture's fit.
 */
export function nextZoom(scale: number, fit: number, up: boolean): number | null {
  if (up) return ZOOMS.find((step) => step > scale + 0.001) ?? MAX_ZOOM;
  const down = [...ZOOMS].reverse().find((step) => step < scale - 0.001);
  return down === undefined || down <= fit + 0.001 ? null : down;
}

/** Opened is the viewer on screen: a picture or a PDF, and what to focus when it closes. */
export type Opened = Readonly<{
  kind: "image" | "pdf";
  id: string;
  from: HTMLElement | null;
}>;

/**
 * Media is what a thread gives the files in it: their links, the page's
 * Download, the thread's files in order, and the viewer. A page whose files
 * are only looked at gives no Download.
 */
export type Media = Readonly<{
  links: LinkCache;
  download: ((attachment: ViewedFile) => void) | null;
  downloading: string | null;
  files: readonly MediaFile[];
  open: (kind: Opened["kind"], id: string, from: HTMLElement | null) => void;
}>;

/** MediaContext carries a thread's Media (MediaProvider) to the files in it. */
export const MediaContext = createContext<Media | null>(null);

/** useMedia is the thread's media, or null outside a thread (the chip then stays a chip). */
export function useMedia(): Media | null {
  return useContext(MediaContext);
}

/**
 * useLink is the link to one copy of a file once `wanted`: undefined while it
 * is minted, null when the server refused it. `renew` drops the link that
 * failed and mints another; `retry` asks again after a refusal.
 */
export function useLink(
  media: Media | null,
  id: string,
  variant: AttachmentVariant,
  wanted: boolean,
): Readonly<{
  url: string | null | undefined;
  renew: () => Promise<string | null>;
  retry: () => void;
}> {
  const [state, setState] = useState<{ key: string; url: string | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${variant}:${id}:${attempt}`;
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const links = media?.links ?? null;
  useEffect(() => {
    if (!wanted || links === null) return;
    let current = true;
    links.get(id, variant).then(
      (url) => {
        if (current) setState({ key, url });
      },
      () => {
        if (current) setState({ key, url: null });
      },
    );
    return () => {
      current = false;
    };
  }, [links, id, variant, wanted, key]);
  const url = state?.key === key ? state.url : undefined;
  return {
    url,
    renew: async () => {
      if (links === null) return null;
      try {
        const fresh = await links.renew(id, variant, url ?? null);
        if (live.current) setState({ key, url: fresh });
        return fresh;
      } catch {
        if (live.current) setState({ key, url: null });
        return null;
      }
    },
    retry: () => setAttempt((n) => n + 1),
  };
}

/**
 * useNear tells once an element has come near the screen (a screen's height
 * ahead in the thread's stream), and stays true. With no
 * IntersectionObserver it is near at once.
 */
export function useNear<E extends HTMLElement>(): [(node: E | null) => void, boolean] {
  const [node, setNode] = useState<E | null>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (near || node === null) return;
    const root = node.closest<HTMLElement>('[data-slot="message-stream"]');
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
  }, [node, near]);
  return [setNode, near];
}

/**
 * TILE turns the ghost Button into a plain pressable picture: no hover ground,
 * no padding, height or text styles of a control; the picture's own frame
 * gives its size, corners and ground.
 */
export const TILE =
  "h-auto p-0 gap-0 whitespace-normal font-normal hover:bg-transparent hover:text-current dark:hover:bg-transparent";
