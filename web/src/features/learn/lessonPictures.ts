import type { ContentBlock } from "@/components/shared/content/model";
import { validateContent } from "@/components/shared/content/validation";
import type { MediaFile } from "@/features/messages/media";
import { nfc } from "@/lib/nfc";
import type { StudentLesson } from "./api";

function picturesIn(blocks: readonly ContentBlock[]): MediaFile[] {
  return blocks.flatMap((block) => {
    if (block.type === "list") return block.items.flatMap(picturesIn);
    if (block.type === "table")
      return block.rows.flat().flatMap((cell) => picturesIn(cell.content));
    if (block.type !== "image") return [];
    return [
      {
        attachment: {
          id: block.assetId,
          filename: nfc(block.alt),
          mimeType: "image/jpeg",
          preview: { width: 640, height: 480 },
        },
        sender: null,
        at: null,
      },
    ];
  });
}

/** picturesOf is each picture of a lesson once, in order, as the viewer goes through them. */
export function picturesOf(body: StudentLesson["body"]): MediaFile[] {
  const read = validateContent(body);
  if (!read.ok || read.value.format === "legacy_markdown_v1") return [];
  const seen = new Set<string>();
  return picturesIn(read.value.blocks).filter(({ attachment }) => {
    if (seen.has(attachment.id)) return false;
    seen.add(attachment.id);
    return true;
  });
}
