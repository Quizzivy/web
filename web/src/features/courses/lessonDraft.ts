import type {
  ContentBlock,
  ProseBlock,
  ProseDocument,
  SemanticContent,
} from "@/components/shared/content/model";
import { contentPlainText } from "@/components/shared/content/plainText";
import { holdsMedia } from "@/components/shared/content/questionContent";
import type { MediaAsset, MediaKind } from "@/features/media/api";
import type { CourseLesson, LessonKind, LessonUpdate } from "./api";

const LABEL_MAX = 200;
const WORDS_A_MINUTE = 200;

/** MOST_MINUTES is the longest a lesson may say it takes. */
export const MOST_MINUTES = 240;

/** LessonDraft is a lesson as it stands on the editor's page, saved or not. Of the last three only the one its kind uses is ever set. */
export type LessonDraft = Readonly<{
  title: string;
  body: ProseDocument | null;
  minutes: number | null;
  media: MediaAsset | null;
  wordList: CourseLesson["wordList"];
  test: CourseLesson["test"];
}>;

/** Need is what a lesson lacks to be published. */
export type Need = "body" | "video" | "recording" | "word_list" | "test";

/** mediaKindOf is the kind of file a lesson plays, or null for a lesson that plays none. */
export function mediaKindOf(kind: LessonKind): Exclude<MediaKind, "image"> | null {
  if (kind === "video") return "video";
  return kind === "listening" ? "audio" : null;
}

/** holdsText reports whether a lesson has a text: a reading's own, or the notes under a file. */
export function holdsText(kind: LessonKind): boolean {
  return kind === "reading" || mediaKindOf(kind) !== null;
}

/**
 * proseOf is a lesson's text as the editor holds it. The editor draws a
 * recording with its player, so the label that came with it stays behind;
 * recordingLabels keeps it for bodyOf.
 */
export function proseOf(body: SemanticContent | null): ProseDocument | null {
  if (body === null) return null;
  return {
    format: body.format,
    blocks: body.blocks.map((block) =>
      block.type === "audio" ? { type: "audio", assetId: block.assetId } : block,
    ),
  };
}

/** recordingLabels are the names of the recordings in a lesson's saved text, by file. */
export function recordingLabels(
  body: SemanticContent | null,
): ReadonlyMap<string, string> {
  return new Map(
    (body?.blocks ?? []).flatMap((block) =>
      block.type === "audio" ? [[block.assetId.toLowerCase(), block.label]] : [],
    ),
  );
}

/** FileNames says what a student's screen reader calls the files in a lesson's text. */
export type FileNames = Readonly<{
  picture: string;
  recording: (assetId: string) => string;
}>;

function named(block: ProseBlock, names: FileNames): ContentBlock {
  if (block.type === "image")
    return block.alt === "" ? { ...block, alt: names.picture } : block;
  if (block.type !== "audio" || "label" in block) return block;
  const assetId = "assetId" in block ? block.assetId : "";
  return {
    type: "audio",
    assetId,
    label: [...names.recording(assetId)].slice(0, LABEL_MAX).join(""),
  };
}

/**
 * bodyOf is the editor's text as a lesson is saved with it: every picture has
 * a description and every recording a label, which a lesson asks for and the
 * editor does not, so `names` gives the missing ones.
 */
export function bodyOf(
  prose: ProseDocument | null,
  names: FileNames,
): SemanticContent | null {
  if (prose === null) return null;
  return {
    format: prose.format,
    blocks: prose.blocks.map((block) => named(block, names)),
  };
}

/** written is the document, or null when it holds no text and no file, as the server keeps it. */
export function written(document: ProseDocument): ProseDocument | null {
  return contentPlainText(document).trim() === "" && !holdsMedia(document)
    ? null
    : document;
}

/** draftOf is a saved lesson as the editor opens it. */
export function draftOf(lesson: CourseLesson): LessonDraft {
  return {
    title: lesson.title,
    body: proseOf(lesson.body),
    minutes: lesson.kind === "reading" ? lesson.minutes : null,
    media: lesson.media,
    wordList: lesson.wordList,
    test: lesson.test,
  };
}

function same(key: keyof LessonDraft, base: LessonDraft, draft: LessonDraft): boolean {
  switch (key) {
    case "title":
      return draft.title.trim() === "" || draft.title === base.title;
    case "body":
    case "minutes":
      return draft[key] === base[key];
    case "media":
    case "wordList":
    case "test":
      return draft[key]?.id === base[key]?.id;
  }
}

/** changedIn names what differs between the saved lesson and the one on the screen. */
export function changedIn(base: LessonDraft, draft: LessonDraft) {
  return (Object.keys(draft) as (keyof LessonDraft)[]).filter(
    (key) => !same(key, base, draft),
  );
}

/** updateOf is the save of the fields that changed, and of no other: a field the lesson's kind does not use is refused. */
export function updateOf(
  changed: readonly (keyof LessonDraft)[],
  draft: LessonDraft,
  names: FileNames,
): LessonUpdate {
  const all = {
    title: { title: draft.title.trim() },
    body: { body: bodyOf(draft.body, names) },
    minutes: { minutes: draft.minutes },
    media: { mediaAssetId: draft.media?.id ?? null },
    wordList: { wordListId: draft.wordList?.id ?? null },
    test: { testId: draft.test?.id ?? null },
  } satisfies Record<keyof LessonDraft, LessonUpdate>;
  return Object.assign({}, ...changed.map((key) => all[key])) as LessonUpdate;
}

/** needOf is what the lesson on the screen lacks to be published, or null when it has it. */
export function needOf(kind: LessonKind, draft: LessonDraft): Need | null {
  switch (kind) {
    case "reading":
      return draft.body === null ? "body" : null;
    case "video":
      return draft.media === null ? "video" : null;
    case "listening":
      return draft.media === null ? "recording" : null;
    case "flashcards":
      return draft.wordList === null ? "word_list" : null;
    case "test":
      return draft.test === null ? "test" : null;
  }
}

/** estimateOf is how many minutes a lesson takes, counted as the server counts them: a reading's words at 200 a minute, or the length of its file. */
export function estimateOf(
  kind: LessonKind,
  { body, media }: Pick<LessonDraft, "body" | "media">,
): number | null {
  let minutes = 0;
  if (kind === "reading" && body !== null) {
    const words = contentPlainText(body).split(/\s+/u).filter(Boolean).length;
    minutes = Math.ceil(words / WORDS_A_MINUTE);
  } else if (mediaKindOf(kind) !== null) {
    minutes = Math.ceil((media?.durationMs ?? 0) / 60_000);
  }
  return minutes === 0 ? null : Math.min(minutes, MOST_MINUTES);
}
