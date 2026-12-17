import { useTranslation } from "react-i18next";
import {
  FileAudio,
  FileImage,
  FileText,
  FileType,
  type LucideIcon,
} from "lucide-react";
import { formatBytes } from "@/lib/bytes";
import type { MessageAttachment } from "./api";

export type Kind = "pdf" | "word" | "image" | "audio";

export const KIND_OF: Record<MessageAttachment["mimeType"], Kind> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "word",
  "application/msword": "word",
  "image/png": "image",
  "image/jpeg": "image",
  "audio/mpeg": "audio",
  "audio/mp4": "audio",
};

/** KIND_ICON is the icon of each kind of file, in a chip and in a colleague's Details. */
export const KIND_ICON: Record<Kind, LucideIcon> = {
  pdf: FileText,
  word: FileType,
  image: FileImage,
  audio: FileAudio,
};

/** ChipFile is what a chip names: a stored attachment, or a file still on its way up. */
export type ChipFile = Readonly<{
  filename: string;
  bytes: number;
  mimeType?: MessageAttachment["mimeType"] | undefined;
}>;

/**
 * useAttachmentMeta words a chip's second line, the kind and the size: "PDF · 1.2
 * MB", "Word · 340 KB".
 */
export function useAttachmentMeta() {
  const { t } = useTranslation();
  return (file: ChipFile) => {
    const size = formatBytes(file.bytes);
    if (file.mimeType === undefined) return size;
    return t("messages.chip.meta", {
      kind: t(`messages.chip.kind.${KIND_OF[file.mimeType]}`),
      size,
    });
  };
}

const local = new Map<string, string>();

/**
 * keepLocalPicture holds a picture the teacher has just uploaded as a link to
 * the file on the device, so the composer's thumbnail and the bubble on its
 * way draw it with nothing fetched (DG-234). Other kinds are not held.
 */
export function keepLocalPicture(id: string, file: Blob): void {
  if (local.has(id) || !/^image\/(png|jpeg)$/.test(file.type)) return;
  if (typeof URL.createObjectURL !== "function") return;
  local.set(id, URL.createObjectURL(file));
}

/** localPicture is the device's link to a picture kept by keepLocalPicture, or null. */
export function localPicture(id: string): string | null {
  return local.get(id) ?? null;
}
