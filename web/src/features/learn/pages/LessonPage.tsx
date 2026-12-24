import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { RotateCw } from "lucide-react";
import { Gone } from "@/components/shared/Gone";
import { EmptyState } from "@/components/shared/ListState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDetailBack } from "@/layouts/detailShell";
import { isGone } from "@/lib/api/errors";
import { studentLessonQuery, type StudentLesson } from "../api";
import { LessonBar } from "../components/LessonBar";
import { LessonBody } from "../components/LessonBody";
import { LessonRecording } from "../components/LessonRecording";
import { LessonSkeleton } from "../components/LessonSkeleton";
import { LessonTest } from "../components/LessonTest";
import { LessonVideo } from "../components/LessonVideo";
import { LessonWords } from "../components/LessonWords";
import { LockedLesson } from "../components/LockedLesson";
import { WayBack } from "../components/WayBack";
import { KIND_ICON } from "../lessonIcons";
import { kindLine } from "../lessonKinds";
import { lockOf } from "../lockedLesson";
import { coursePath } from "../paths";

/** Middle is what the lesson's kind needs, and the teacher's text under a video or a recording. */
function Middle({ lesson }: Readonly<{ lesson: StudentLesson }>) {
  const { media, wordList, test, body } = lesson;
  return (
    <>
      {media?.kind === "video" && (
        <LessonVideo assetId={media.assetId} title={lesson.title} />
      )}
      {media?.kind === "audio" && (
        <LessonRecording assetId={media.assetId} label={lesson.title} />
      )}
      {wordList !== null && <LessonWords words={wordList.words} done={lesson.done} />}
      {test !== null && <LessonTest test={test} />}
      {body !== null && <LessonBody body={body} />}
    </>
  );
}

/** Lesson is the page once it has the lesson: the same heading, middle and button for the five kinds. */
function Lesson({ lesson }: Readonly<{ lesson: StudentLesson }>) {
  const { t } = useTranslation();
  const course = coursePath(lesson.course.id);
  useDetailBack(course);
  const Kind = KIND_ICON[lesson.kind];
  return (
    <>
      <WayBack to={course}>{lesson.course.name}</WayBack>
      <div className="flex flex-col items-start gap-1.5">
        <Badge variant="secondary" className="text-meta">
          <Kind aria-hidden="true" />
          {kindLine({ ...lesson, words: lesson.wordList?.words }, t)}
        </Badge>
        <h1 className="text-stat min-[768px]:text-h1-student font-semibold tracking-[-0.02em] text-balance break-words">
          {lesson.title}
        </h1>
        <p className="text-muted-fg text-sm">
          {t("student.lesson.where", {
            unit: lesson.unit.no,
            lesson: lesson.lessonNo,
            lessons: lesson.lessonsInUnit,
          })}
        </p>
      </div>
      <Middle lesson={lesson} />
      <LessonBar lesson={lesson} />
    </>
  );
}

/**
 * LessonPage is one lesson as its student opens it (T-R10.16, the approved R10
 * page), a detail page at most 720px wide whose way back is its course. A
 * lesson that is not open yet says what comes first, and one that is not
 * there, or not the student's, answers as any page that does not exist.
 */
export default function LessonPage() {
  const { t } = useTranslation();
  const { lessonId = "" } = useParams<{ lessonId: string }>();
  const lesson = useQuery(studentLessonQuery(lessonId));
  const lock = lockOf(lesson.error);

  let body: ReactNode;
  if (isGone(lesson.error))
    body = (
      <Gone
        title={t("student.gone.lesson.title")}
        hint={t("student.gone.lesson.hint")}
        to="/learn"
      >
        {t("student.flashcards.backToLearn")}
      </Gone>
    );
  else if (lock !== null) body = <LockedLesson lock={lock} />;
  else if (lesson.data !== undefined)
    body = <Lesson key={lesson.data.id} lesson={lesson.data} />;
  else if (lesson.isError)
    body = (
      <div role="alert">
        <EmptyState
          action={
            <Button
              variant="outline"
              className="max-[767px]:h-10"
              onClick={() => void lesson.refetch()}
            >
              <RotateCw aria-hidden="true" />
              {t("common.retry")}
            </Button>
          }
        >
          {t("student.lesson.failed")}
        </EmptyState>
      </div>
    );
  else body = <LessonSkeleton />;

  return <div className="mx-auto flex w-full max-w-180 flex-col gap-4.5">{body}</div>;
}
