import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FileText } from "lucide-react";
import { LessonBody } from "@/features/learn/components/LessonBody";
import { LessonCard } from "@/features/learn/components/LessonCard";
import { LessonRecording } from "@/features/learn/components/LessonRecording";
import { LessonVideo } from "@/features/learn/components/LessonVideo";
import { LessonWords } from "@/features/learn/components/LessonWords";
import { LessonFilesContext } from "@/features/learn/lessonFiles";
import type { CourseLesson } from "../api";
import { filesOf, useLessonFiles } from "../useLessonFiles";

/** SeenLesson is what a preview of a lesson needs: saved or not, what the lesson would show. */
export type SeenLesson = Pick<
  CourseLesson,
  "id" | "title" | "body" | "media" | "contentAssets" | "wordList" | "test"
>;

/**
 * LessonSeen is a lesson as its student reads it, with the student's own
 * parts: the video or the recording, the words to practise, the text. A test
 * says which one it is and how many questions it has; `testAct` is the way
 * into it. Its host keys it by the lesson.
 */
export function LessonSeen({
  lesson,
  testAct,
}: Readonly<{ lesson: SeenLesson; testAct?: ReactNode }>) {
  const { t } = useTranslation();
  const link = useLessonFiles(lesson.id, filesOf(lesson));
  const { media, wordList, test, body } = lesson;
  return (
    <LessonFilesContext value={link}>
      {media?.kind === "video" ? (
        <LessonVideo assetId={media.id} title={lesson.title} />
      ) : null}
      {media?.kind === "audio" ? (
        <LessonRecording assetId={media.id} label={lesson.title} />
      ) : null}
      {wordList === null ? null : (
        <LessonWords words={wordList.wordCount} done={false} />
      )}
      {test === null ? null : (
        <LessonCard icon={FileText} tone="neutral" title={test.title} aside={testAct}>
          {t("courses.questions", { count: test.questionCount })}
        </LessonCard>
      )}
      {body === null ? null : <LessonBody body={body} />}
    </LessonFilesContext>
  );
}
