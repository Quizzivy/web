import { useId } from "react";
import { useTranslation } from "react-i18next";
import { FileText, Layers } from "lucide-react";
import { ContentEditor } from "@/components/shared/content/editor/ContentEditor";
import {
  ProseMediaContext,
  type ProseMediaHost,
} from "@/components/shared/content/editor/proseMedia";
import type { ProseDocument } from "@/components/shared/content/model";
import { givenName } from "@/features/assignments/studentTime";
import type { MediaAsset } from "@/features/media/api";
import type { MediaUpload } from "@/features/media/useMediaUpload";
import type { Course, CourseLesson } from "../api";
import { holdsText, mediaKindOf, written, type LessonDraft } from "../lessonDraft";
import { LISTS_KEY, readLists, readTests, TESTS_KEY } from "../references";
import { FieldError } from "./FieldError";
import { LessonMediaField } from "./LessonMediaField";
import { MinutesField } from "./MinutesField";
import { ReferencePicker } from "./ReferencePicker";

/** NEEDED_FIELD is the id of the control that gives a lesson what its kind needs, for a page that moves focus to it. */
export const NEEDED_FIELD = "lesson-needed";

const EMPTY: ProseDocument = {
  format: "semantic_v1",
  blocks: [{ type: "paragraph", content: [] }],
};

type FieldsProps = Readonly<{
  kind: CourseLesson["kind"];
  draft: LessonDraft;
  error: string | null;
  onChange: (change: Partial<LessonDraft>) => void;
}>;

function TextField({
  kind,
  draft,
  error,
  host,
  onChange,
}: FieldsProps & Readonly<{ host: ProseMediaHost }>) {
  const { t } = useTranslation();
  const id = useId();
  const reading = kind === "reading";
  const label = t(reading ? "courses.editor.body" : "courses.editor.notes");
  const described =
    [reading ? null : `${id}-hint`, reading && error !== null ? `${id}-error` : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <p className="text-sm font-medium">
        {label}
        {reading ? null : (
          <span className="text-muted-fg font-normal">
            {" "}
            · {t("courses.editor.optional")}
          </span>
        )}
      </p>
      <ProseMediaContext value={host}>
        <div className="min-w-0 [&_.content-editor-body]:max-w-[calc(72ch+2rem)]">
          <ContentEditor<ProseDocument>
            id={reading ? NEEDED_FIELD : `${id}-notes`}
            initialContent={draft.body ?? EMPTY}
            label={label}
            describedBy={described}
            profile="explanation"
            minHeight={reading ? 250 : 92}
            fontSize={reading ? 15 : 14}
            placeholder={reading ? undefined : t("courses.editor.notesPlaceholder")}
            onChange={(document) => onChange({ body: written(document) })}
          />
        </div>
      </ProseMediaContext>
      {reading && error !== null ? (
        <FieldError id={`${id}-error`}>{error}</FieldError>
      ) : null}
      {reading ? null : (
        <p id={`${id}-hint`} className="text-muted-fg text-meta">
          {t(
            kind === "video"
              ? "courses.editor.notesHintVideo"
              : "courses.editor.notesHintAudio",
          )}
        </p>
      )}
    </div>
  );
}

function ListField({
  draft,
  error,
  keeper,
  onChange,
}: FieldsProps & Readonly<{ keeper: string | null }>) {
  const { t } = useTranslation();
  const list = draft.wordList;
  return (
    <ReferencePicker
      id={NEEDED_FIELD}
      queryKey={LISTS_KEY}
      copy={{
        label: t("courses.editor.list.label"),
        placeholder: t("courses.editor.list.placeholder"),
        search: t("courses.editor.list.search"),
        failed: t("courses.editor.list.failed"),
        noMatch: (q) => t("courses.editor.list.noMatch", { q }),
        count: (count) => t("courses.words", { count }),
      }}
      value={list && { id: list.id, name: list.name, count: list.wordCount }}
      read={readLists}
      none={{
        text: t("courses.editor.list.none"),
        act: t("courses.editor.list.open"),
        to: "/teacher/vocabulary",
        icon: Layers,
      }}
      locked={keeper !== null}
      error={error}
      hint={
        keeper === null ? undefined : t("courses.course.editRest", { name: keeper })
      }
      onChange={({ id, name, count }) =>
        onChange({ wordList: { id, name, wordCount: count } })
      }
    />
  );
}

function TestField({
  draft,
  error,
  keeper,
  onChange,
}: FieldsProps & Readonly<{ keeper: string | null }>) {
  const { t } = useTranslation();
  const { test } = draft;
  return (
    <ReferencePicker
      id={NEEDED_FIELD}
      queryKey={TESTS_KEY}
      copy={{
        label: t("courses.editor.test.label"),
        placeholder: t("courses.editor.test.placeholder"),
        search: t("courses.editor.test.search"),
        failed: t("courses.editor.test.failed"),
        noMatch: (q) => t("courses.editor.test.noMatch", { q }),
        count: (count) => t("courses.questions", { count }),
      }}
      value={test && { id: test.id, name: test.title, count: test.questionCount }}
      read={readTests}
      none={{
        text: t("courses.editor.test.none"),
        act: t("courses.editor.test.open"),
        to: "/teacher/tests",
        icon: FileText,
      }}
      locked={keeper !== null}
      error={error}
      hint={
        keeper === null
          ? t("courses.editor.test.hint")
          : t("courses.course.editRest", { name: keeper })
      }
      onChange={({ id, name, count }) =>
        onChange({ test: { id, title: name, questionCount: count } })
      }
    />
  );
}

/**
 * LessonKindFields are the fields of a lesson in its card, by its kind: the
 * video or the recording first with the notes under it, a reading's text and
 * how many minutes it takes, the word list of flashcards, or the test. The
 * word list and the test of a colleague's course are its owner's to choose,
 * so they only show there. `error` is what keeps the lesson from being saved
 * or published, under the field it is about.
 */
export function LessonKindFields({
  course,
  lessonId,
  estimate,
  upload,
  dragging,
  host,
  ...fields
}: FieldsProps &
  Readonly<{
    course: Course;
    lessonId: string;
    estimate: number | null;
    upload: MediaUpload<MediaAsset>;
    dragging: boolean;
    host: ProseMediaHost;
  }>) {
  const { kind, draft, error, onChange } = fields;
  const mediaKind = mediaKindOf(kind);
  const keeper = course.access === "owner" ? null : givenName(course.owner.name);
  return (
    <section
      aria-label={draft.title}
      className="bg-card shadow-card flex min-w-0 flex-col gap-4.5 rounded-xl border p-4.5 max-[767px]:p-3.5"
    >
      {mediaKind === null ? null : (
        <LessonMediaField
          id={NEEDED_FIELD}
          kind={mediaKind}
          lessonId={lessonId}
          asset={draft.media}
          upload={upload}
          dragging={dragging}
          error={error}
          onChange={(media) => onChange({ media })}
        />
      )}
      {kind === "flashcards" ? <ListField {...fields} keeper={keeper} /> : null}
      {kind === "test" ? <TestField {...fields} keeper={keeper} /> : null}
      {holdsText(kind) ? <TextField {...fields} host={host} /> : null}
      {kind === "reading" ? (
        <MinutesField
          minutes={draft.minutes}
          estimate={estimate}
          onChange={(minutes) => onChange({ minutes })}
        />
      ) : null}
    </section>
  );
}
