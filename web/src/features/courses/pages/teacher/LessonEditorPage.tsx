import {
  lazy,
  Suspense,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import {
  Link,
  Navigate,
  useBeforeUnload,
  useBlocker,
  useNavigate,
  useParams,
} from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CircleDot,
  CircleOff,
  Ellipsis,
  Eye,
  RotateCw,
  SearchX,
  Trash2,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Refusal } from "@/components/shared/form/DialogForm";
import { EditableTitle } from "@/components/shared/form/EditableTitle";
import { EmptyState } from "@/components/shared/ListState";
import { StickyAside } from "@/components/shared/StickyAside";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { KIND_ICON } from "@/features/learn/lessonIcons";
import { EmptyCard } from "@/features/learning/components/EmptyCard";
import { refusalOf } from "@/features/learning/refusals";
import type { MediaAsset } from "@/features/media/api";
import { useMediaUpload } from "@/features/media/useMediaUpload";
import { useFileDrop } from "@/hooks/useFileDrop";
import { useContentWidthAtLeast } from "@/layouts/shell/contentWidth";
import { useCrumbs } from "@/layouts/shell/crumbs";
import { PageHead } from "@/layouts/shell/PageHead";
import { ApiError } from "@/lib/api/errors";
import { notify } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  courseQuery,
  deleteLesson,
  lessonKey,
  lessonQuery,
  refreshCourse,
  updateLesson,
  type Course,
  type CourseLesson,
  type LearnStatus,
} from "../../api";
import { CourseStatusBadge } from "../../components/CourseStatusBadge";
import { LessonAside } from "../../components/LessonAside";
import { LessonKindFields, NEEDED_FIELD } from "../../components/LessonKindFields";
import { LessonEditorSkeleton } from "../../components/Skeletons";
import { TITLE_MAX } from "../../input";
import {
  bodyOf,
  changedIn,
  draftOf,
  estimateOf,
  holdsText,
  mediaKindOf,
  needOf,
  recordingLabels,
  updateOf,
  type FileNames,
  type LessonDraft,
} from "../../lessonDraft";
import { useLessonProse } from "../../useLessonProse";

const LessonPreviewDialog = lazy(() => import("../../components/LessonPreviewDialog"));

/** EDITOR_DOCK is the content width from which the side column stands beside the lesson's card. */
const EDITOR_DOCK = 900;

const HEAD_BUTTON = "shadow-card h-9 max-[767px]:h-10";

const ABOUT_THE_FIELD = new Set([
  "LESSON_INCOMPLETE",
  "LESSON_REFERENCE_NOT_OWNED",
  "TEST_NOT_PUBLISHED",
]);

type Problem = Readonly<{ on: "field" | "page"; text: string }>;

type Save = Readonly<{ sent: LessonDraft | null; status?: LearnStatus }>;

function notFound(cause: unknown): boolean {
  return cause instanceof ApiError && (cause.status === 404 || cause.status === 400);
}

function courseAddress(id: string): string {
  return `/teacher/courses/${id}`;
}

/**
 * LessonEditorPage is one lesson at /teacher/courses/:id/lessons/:lessonId:
 * its title, renamed in place, its fields, and a side column that says where
 * it sits and what it means for students. Nothing saves by itself: "Save"
 * sends what changed, "Publish" saves it and puts the lesson out, and
 * leaving with changes, or while a file is being sent, asks first. "View as
 * student" shows the lesson as it stands on the screen. The lesson is always
 * read anew, so an older copy is never edited. A reader who may only use the
 * course has no lesson to edit and is sent to the course.
 */
export default function LessonEditorPage() {
  const { t } = useTranslation();
  const { id = "", lessonId = "" } = useParams<{ id: string; lessonId: string }>();
  const lesson = useQuery({
    ...lessonQuery(lessonId),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const course = useQuery(courseQuery(id));
  if (lesson.data !== undefined && lesson.isFetchedAfterMount) {
    const { course: home, access } = lesson.data;
    if (access === "use") return <Navigate to={courseAddress(home.id)} replace />;
    if (home.id !== id)
      return <Navigate to={`${courseAddress(home.id)}/lessons/${lessonId}`} replace />;
    if (course.data !== undefined)
      return (
        <Editor
          key={lessonId}
          lesson={lesson.data}
          course={course.data}
          onRefresh={() => void lesson.refetch()}
        />
      );
  }
  if (notFound(lesson.error) || notFound(course.error))
    return <Gone courseId={course.data === undefined ? null : id} />;
  if ((lesson.isError && !lesson.isFetching) || (course.isError && !course.isFetching))
    return (
      <EmptyCard
        alert
        action={
          <Button
            variant="outline"
            className={HEAD_BUTTON}
            onClick={() => {
              void lesson.refetch();
              if (course.isError) void course.refetch();
            }}
          >
            <RotateCw aria-hidden="true" />
            {t("common.retry")}
          </Button>
        }
      >
        {t("courses.editor.loadFailed")}
      </EmptyCard>
    );
  return <LessonEditorSkeleton />;
}

function Gone({ courseId }: Readonly<{ courseId: string | null }>) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={SearchX}
      hint={t("courses.editor.goneBody")}
      action={
        <Button asChild variant="outline" className={HEAD_BUTTON}>
          <Link to={courseId === null ? "/teacher/courses" : courseAddress(courseId)}>
            <ArrowLeft aria-hidden="true" />
            {t(
              courseId === null ? "courses.course.back" : "courses.editor.backToCourse",
            )}
          </Link>
        </Button>
      }
    >
      {t("courses.editor.goneTitle")}
    </EmptyState>
  );
}

function useFileNames(
  lesson: CourseLesson,
  files: ReadonlyMap<string, MediaAsset>,
): FileNames {
  const { t } = useTranslation();
  const saved = useMemo(() => recordingLabels(lesson.body), [lesson.body]);
  return {
    picture: t("contentEditor.media.image"),
    recording: (assetId) =>
      saved.get(assetId.toLowerCase()) ??
      files.get(assetId.toLowerCase())?.originalFilename.replace(/\.[^.]+$/, "") ??
      t("contentEditor.media.audio"),
  };
}

function Editor({
  lesson,
  course,
  onRefresh,
}: Readonly<{ lesson: CourseLesson; course: Course; onRefresh: () => void }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { kind } = lesson;
  const docked = useContentWidthAtLeast(EDITOR_DOCK);
  const [base, setBase] = useState(() => draftOf(lesson));
  const [draft, setDraft] = useState(base);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [added, setAdded] = useState<ReadonlyMap<string, MediaAsset>>(() => new Map());
  const [dialog, setDialog] = useState<"preview" | "delete" | null>(null);
  const [seen, setSeen] = useState(false);
  const leaving = useRef(false);
  const more = useRef<HTMLButtonElement>(null);
  const previewFrom = useRef<HTMLElement | null>(null);
  const files = useMemo(
    () =>
      new Map([
        ...added,
        ...(lesson.contentAssets ?? []).map(
          (file) => [file.id.toLowerCase(), file] as const,
        ),
      ]),
    [added, lesson.contentAssets],
  );
  const names = useFileNames(lesson, files);
  const change = (part: Partial<LessonDraft>) => {
    setDraft((now) => ({ ...now, ...part }));
    setProblem(null);
  };

  const mediaKind = mediaKindOf(kind);
  const upload = useMediaUpload({
    kind: mediaKind ?? "audio",
    onUploaded: (media) => change({ media }),
  });
  const dragging = useFileDrop(
    (dropped) => upload.dropped(dropped),
    mediaKind !== null && !upload.busy,
  );
  const prose = useLessonProse({
    files,
    onAsset: (asset) =>
      setAdded((now) => new Map(now).set(asset.id.toLowerCase(), asset)),
    onRefresh,
  });

  const measured = useDeferredValue(draft);
  const estimate = useMemo(
    () => estimateOf(kind, { body: measured.body, media: measured.media }),
    [kind, measured.body, measured.media],
  );
  const title = draft.title.trim() || t("courses.editor.untitled");
  const unitAt = course.units.findIndex((unit) => unit.id === lesson.unit.id);
  useCrumbs([{ label: course.title, to: courseAddress(course.id) }, { label: title }]);

  const changed = changedIn(base, draft);
  const dirty = changed.length > 0;
  const held = dirty || upload.busy;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      held &&
      !leaving.current &&
      nextLocation.pathname !== "/login" &&
      currentLocation.pathname !== nextLocation.pathname,
  );
  useBeforeUnload((event) => {
    if (held) event.preventDefault();
  });

  const refuse = (next: Problem) => {
    setProblem(next);
    if (next.on === "field") document.getElementById(NEEDED_FIELD)?.focus();
  };
  const save = useMutation({
    mutationFn: ({ sent, status }: Save) =>
      updateLesson(lesson.id, {
        ...(sent === null ? {} : updateOf(changedIn(base, sent), sent, names)),
        ...(status === undefined ? {} : { status }),
      }),
    onSuccess: (saved, { sent, status }) => {
      setProblem(null);
      if (sent !== null) {
        setBase({ ...sent, title: saved.title });
        setDraft((now) =>
          now.title === sent.title ? { ...now, title: saved.title } : now,
        );
      }
      client.setQueryData(lessonKey(lesson.id), saved);
      void refreshCourse(client, course.id);
      if (status === "published")
        notify.success(t("courses.lesson.publishedToast", { title: saved.title }));
    },
    onError: (cause) =>
      refuse({
        on:
          cause instanceof ApiError && ABOUT_THE_FIELD.has(cause.code)
            ? "field"
            : "page",
        text: refusalOf(cause, t),
      }),
  });
  const publish = () => {
    const need = needOf(kind, draft);
    if (need !== null) refuse({ on: "field", text: t(`courses.editor.need.${need}`) });
    else save.mutate({ sent: { ...draft, title }, status: "published" });
  };

  const remove = useMutation({
    mutationFn: () => deleteLesson(lesson.id),
    onSuccess: async () => {
      setDialog(null);
      leaving.current = true;
      notify.success(t("courses.lesson.deleted", { title: lesson.title }));
      await navigate(courseAddress(course.id), { replace: true });
      client.removeQueries({ queryKey: lessonKey(lesson.id) });
      void refreshCourse(client, course.id);
    },
  });

  const KindIcon = KIND_ICON[kind];
  return (
    <div className="flex min-w-0 flex-col gap-4.5">
      <PageHead
        title={title}
        back={{ to: courseAddress(course.id), label: course.title }}
        status={<CourseStatusBadge status={lesson.status} />}
        heading={
          <EditableTitle
            title={draft.title}
            label={t("courses.editor.titleLabel")}
            untitled={t("courses.editor.untitled")}
            maxLength={TITLE_MAX}
            onChange={(next) => change({ title: next })}
          />
        }
        actions={
          <Actions
            status={lesson.status}
            dirty={dirty}
            pending={save.isPending}
            moreRef={more}
            onPreview={(from) => {
              previewFrom.current = from;
              setSeen(true);
              setDialog("preview");
            }}
            onSave={() => save.mutate({ sent: { ...draft, title } })}
            onPublish={publish}
            onUnpublish={() => save.mutate({ sent: null, status: "draft" })}
            onDelete={() => setDialog("delete")}
          />
        }
      >
        <p className="text-muted-fg text-ui flex min-w-0 items-start gap-1.75">
          <KindIcon aria-hidden="true" className="mt-0.75 size-3.5 flex-none" />
          <span className="min-w-0 text-pretty">
            {[
              t(`courses.kind.${kind}`),
              t("courses.unit.named", { n: unitAt + 1 }),
              lesson.unit.name,
            ].join(" · ")}
          </span>
        </p>
      </PageHead>
      {problem?.on === "page" ? <Refusal>{problem.text}</Refusal> : null}
      <div className={cn("flex min-w-0 gap-4.5", docked ? "items-start" : "flex-col")}>
        <div className="min-w-0 flex-1">
          <LessonKindFields
            kind={kind}
            course={course}
            lessonId={lesson.id}
            draft={draft}
            estimate={estimate}
            upload={upload}
            dragging={dragging}
            host={prose.host}
            error={problem?.on === "field" ? problem.text : null}
            onChange={change}
          />
        </div>
        <StickyAside docked={docked} className={cn(docked && "w-75 flex-none")}>
          <LessonAside
            course={course}
            lesson={{
              id: lesson.id,
              kind,
              status: lesson.status,
              draft: { ...draft, title },
              minutes: draft.minutes ?? estimate,
            }}
          />
        </StickyAside>
      </div>

      {prose.dialogs}
      {seen ? (
        <Suspense fallback={null}>
          <LessonPreviewDialog
            lesson={{
              id: lesson.id,
              title,
              body: bodyOf(draft.body, names),
              media: draft.media,
              contentAssets: [...files.values()],
              wordList: draft.wordList,
              test: draft.test,
            }}
            marked={holdsText(kind)}
            open={dialog === "preview"}
            onOpenChange={(open) => setDialog(open ? "preview" : null)}
            returnFocus={previewFrom}
          />
        </Suspense>
      ) : null}
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => {
          if (open || remove.isPending) return;
          remove.reset();
          setDialog(null);
        }}
        icon={Trash2}
        title={t("courses.lesson.deleteTitle", { title: lesson.title })}
        description={t(
          kind === "test"
            ? "courses.lesson.deleteTestBody"
            : "courses.lesson.deleteBody",
        )}
        confirmLabel={t("courses.lesson.delete")}
        destructive
        pending={remove.isPending}
        error={remove.isError ? refusalOf(remove.error, t) : null}
        returnFocus={more}
        onConfirm={() => remove.mutate()}
      />
      <ConfirmDialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.state === "blocked") blocker.reset();
        }}
        title={t("courses.editor.leaveTitle")}
        description={t("courses.editor.leaveBody")}
        confirmLabel={t("courses.editor.leave")}
        cancelLabel={t("courses.editor.stay")}
        onConfirm={() => {
          if (blocker.state === "blocked") blocker.proceed();
        }}
      />
    </div>
  );
}

function Actions({
  status,
  dirty,
  pending,
  moreRef,
  onPreview,
  onSave,
  onPublish,
  onUnpublish,
  onDelete,
}: Readonly<{
  status: LearnStatus;
  dirty: boolean;
  pending: boolean;
  moreRef: RefObject<HTMLButtonElement | null>;
  onPreview: (from: HTMLElement | null) => void;
  onSave: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onDelete: () => void;
}>) {
  const { t } = useTranslation();
  const StateIcon = dirty ? CircleDot : Check;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5">
      <span
        role="status"
        className="text-muted-fg text-meta mr-1 inline-flex items-center gap-1.5 max-[767px]:w-full"
      >
        <StateIcon aria-hidden="true" className="size-3.5 flex-none" />
        {t(dirty ? "courses.editor.unsaved" : "courses.editor.saved")}
      </span>
      <Button
        variant="outline"
        className={cn(HEAD_BUTTON, "max-[767px]:hidden")}
        onClick={(event) => onPreview(event.currentTarget)}
      >
        <Eye aria-hidden="true" />
        {t("courses.preview.open")}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={moreRef}
            variant="outline"
            size="icon"
            aria-label={t("courses.editor.more")}
            className="shadow-card size-9 max-[767px]:size-10"
          >
            <Ellipsis aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem
            className="min-[768px]:hidden"
            onSelect={() => onPreview(moreRef.current)}
          >
            <Eye aria-hidden="true" />
            {t("courses.preview.open")}
          </DropdownMenuItem>
          {status === "published" ? (
            <>
              <DropdownMenuItem disabled={pending} onSelect={onUnpublish}>
                <CircleOff aria-hidden="true" />
                {t("courses.editor.unpublish")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : (
            <DropdownMenuSeparator className="min-[768px]:hidden" />
          )}
          <DropdownMenuItem variant="destructive" onSelect={onDelete}>
            <Trash2 aria-hidden="true" />
            {t("courses.lesson.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {status === "draft" ? (
        <Button
          variant="outline"
          className={HEAD_BUTTON}
          disabled={pending}
          onClick={onPublish}
        >
          {t("courses.publish")}
        </Button>
      ) : null}
      <Button
        className="h-9 max-[767px]:h-10"
        disabled={!dirty || pending}
        onClick={onSave}
      >
        {t("common.save")}
      </Button>
    </div>
  );
}
