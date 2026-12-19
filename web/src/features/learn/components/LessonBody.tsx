import { use, useMemo, useState, type ReactNode } from "react";
import { ContentView } from "@/components/shared/content/ContentView";
import type { ContentBlock } from "@/components/shared/content/model";
import { linkCache } from "@/features/messages/attachmentLinks";
import { MediaProvider } from "@/features/messages/components/MediaProvider";
import { nfc } from "@/lib/nfc";
import type { StudentLesson } from "../api";
import { LessonFilesContext } from "../lessonFiles";
import { picturesOf } from "../lessonPictures";
import { LessonPicture } from "./LessonPicture";
import { LessonRecording } from "./LessonRecording";

/**
 * LessonBody is a lesson's text as the teacher wrote it: a reading, or the
 * notes under a video or a recording. A press on a picture opens it in the
 * product's viewer, which goes through every picture of the lesson.
 */
export function LessonBody({ body }: Readonly<{ body: StudentLesson["body"] }>) {
  const link = use(LessonFilesContext);
  const [links] = useState(() => linkCache((assetId) => link(assetId)));
  const files = useMemo(() => picturesOf(body), [body]);
  const asset = (
    node: Extract<ContentBlock, { type: "image" | "audio" }>,
  ): ReactNode =>
    node.type === "image" ? (
      <LessonPicture assetId={node.assetId} alt={nfc(node.alt)} />
    ) : (
      <LessonRecording assetId={node.assetId} label={nfc(node.label)} />
    );
  return (
    <MediaProvider links={links} download={null} downloading={null} files={files}>
      <ContentView document={body} renderAsset={asset} className="text-title" />
    </MediaProvider>
  );
}
