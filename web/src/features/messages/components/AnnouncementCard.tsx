import { useTranslation } from "react-i18next";
import { Eye, Megaphone } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MessageAttachment } from "../api";
import { Linkified } from "../linkify";
import { AttachmentMedia } from "./AttachmentMedia";
import { SendLine, type SendStatus } from "./MessageBubble";

/**
 * AnnouncementCard is a post of a class channel, centred in the stream:
 * "Announcement · {time}", the text, a file it carries (AttachmentMedia: a
 * picture, a PDF's first page, a player, DG-234), and for staff the eye
 * with `seen`, "Seen by {seen} of {of}", which the staff page words. A
 * student's channel passes none (DG-91: read receipts are the teacher's, and
 * so is the sentence). An announcement of the reader's own that is on its
 * way, or failed, says so under the card.
 */
export function AnnouncementCard({
  body,
  attachment,
  time,
  seen,
  status = "sent",
  onRetry,
  onDownload,
  downloading = false,
}: Readonly<{
  body: string | null;
  attachment: MessageAttachment | null;
  time: string;
  seen?: string | undefined;
  status?: SendStatus;
  onRetry?: () => void;
  onDownload?: ((attachment: MessageAttachment) => void) | undefined;
  downloading?: boolean;
}>) {
  const { t } = useTranslation();
  return (
    <div className="flex w-full max-w-155 flex-col items-center gap-1 self-center">
      <article
        data-slot="announcement"
        className={cn(
          "bg-card shadow-card flex w-full flex-col gap-2 rounded-xl border px-4 py-3",
          status === "sending" && "opacity-60",
        )}
      >
        <p className="text-muted-fg flex items-center gap-2 text-xs">
          <Megaphone aria-hidden="true" className="size-3.5 flex-none" />
          {t("messages.announcement", {
            time: status === "sent" ? time : t("messages.sending"),
          })}
        </p>
        {body !== null && (
          <p className="text-base leading-relaxed text-pretty [overflow-wrap:anywhere] break-words whitespace-pre-wrap">
            <Linkified body={body} linkClassName="underline underline-offset-2" />
          </p>
        )}
        {attachment !== null && (
          <AttachmentMedia
            attachment={attachment}
            sent={status === "sent"}
            action={
              onDownload === undefined || status !== "sent"
                ? null
                : {
                    kind: "download",
                    onClick: () => onDownload(attachment),
                    pending: downloading,
                  }
            }
          />
        )}
        {seen !== undefined && status === "sent" && (
          <p className="text-muted-fg flex items-center gap-2 border-t pt-2 text-xs">
            <Eye aria-hidden="true" className="size-3.5 flex-none" />
            {seen}
          </p>
        )}
      </article>
      {status === "failed" && <SendLine status="failed" time="" onRetry={onRetry} />}
    </div>
  );
}
