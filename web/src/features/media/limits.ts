import type { components } from "@/lib/api/schema";

type MediaKind = components["schemas"]["MediaKind"];

/**
 * §11.1's limits, mirrored client-side so the teacher is told before uploading.
 * A recording may be a whole listening paper (T-V11.8): 45 minutes, and the
 * 95 MB that the site's edge lets through.
 */
export const MAX_AUDIO_BYTES = 95 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
/** A lesson's video (D-90): one MP4, up to 95 MB and 30 minutes. */
export const MAX_VIDEO_BYTES = 95 * 1024 * 1024;
export const MAX_DURATION_MS = 45 * 60 * 1000;
export const MAX_VIDEO_DURATION_MS = 30 * 60 * 1000;

/** The extensions the file picker offers for audio. The server decides by magic bytes. */
export const ACCEPTED_EXTENSIONS = [".mp3", ".m4a"] as const;
export const ACCEPT_ATTRIBUTE = ".mp3,.m4a,audio/mpeg,audio/mp4";

/** IMAGE_EXTENSIONS is what the picker offers for an image (DG-63): no GIF. */
export const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"] as const;
export const IMAGE_ACCEPT_ATTRIBUTE =
  ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";

export type RejectionReason = "type" | "size" | "duration" | "unreadable";

export interface Rejection {
  reason: RejectionReason;
  /** The deck's A-05 rule: a rejection names the file and the reason together. */
  name: string;
  bytes: number;
  /** The kind the file was checked as, so the message names that kind's rule. */
  kind?: MediaKind;
  /** Filled for a duration rejection, so the message can name the length. */
  durationMs?: number;
}

const EXTENSIONS: Record<MediaKind, readonly string[]> = {
  audio: ACCEPTED_EXTENSIONS,
  image: IMAGE_EXTENSIONS,
  video: [".mp4"],
};

/** hasAcceptedExtension reports whether the name ends in an extension the kind takes; audio by default. */
export function hasAcceptedExtension(name: string, kind: MediaKind = "audio"): boolean {
  const lower = name.toLowerCase();
  return EXTENSIONS[kind].some((ext) => lower.endsWith(ext));
}

/** LIMITS names, for each kind, the line under a file field that states its limits. */
export const LIMITS = {
  audio: "media.limitsAudio",
  image: "media.limitsImage",
  video: "media.limitsVideo",
} as const satisfies Record<MediaKind, string>;

/** acceptAttribute is the file input's `accept` for a kind. */
export function acceptAttribute(kind: MediaKind): string {
  if (kind === "video") return ".mp4,video/mp4";
  return kind === "image" ? IMAGE_ACCEPT_ATTRIBUTE : ACCEPT_ATTRIBUTE;
}

/** maxBytes is the most a file of the kind may weigh. */
export function maxBytes(kind: MediaKind): number {
  if (kind === "video") return MAX_VIDEO_BYTES;
  return kind === "image" ? MAX_IMAGE_BYTES : MAX_AUDIO_BYTES;
}

/** maxDurationMs is the longest a recording or a video may run. */
export function maxDurationMs(kind: MediaKind): number {
  return kind === "video" ? MAX_VIDEO_DURATION_MS : MAX_DURATION_MS;
}

/**
 * AUDIO_AND_IMAGES are the kinds a question or a word takes: a video only goes
 * into a lesson.
 */
export const AUDIO_AND_IMAGES: readonly MediaKind[] = ["audio", "image"];

/**
 * kindOfName guesses a file's kind from its extension, among `kinds` (a
 * question's audio and image unless the host takes more), or null when none
 * of them takes it.
 */
export function kindOfName(
  name: string,
  kinds: readonly MediaKind[] = AUDIO_AND_IMAGES,
): MediaKind | null {
  return kinds.find((kind) => hasAcceptedExtension(name, kind)) ?? null;
}
