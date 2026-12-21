import {
  lazy,
  Suspense,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CircleAlert,
  CircleCheck,
  Copy,
  Ellipsis,
  Eye,
  Pencil,
  RotateCw,
  SearchX,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/ListState";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StickyAside } from "@/components/shared/StickyAside";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCan } from "@/features/auth/permissions";
import { AssignDialog } from "@/features/learning/components/AssignDialog";
import { CountPill } from "@/features/learning/components/CountPill";
import { EmptyCard } from "@/features/learning/components/EmptyCard";
import { refusalOf } from "@/features/learning/refusals";
import { ShareDialog, useCanShare } from "@/features/sharing";
import { useCrumbs } from "@/layouts/shell/crumbs";
import { useContentWidthAtLeast } from "@/layouts/shell/contentWidth";
import { ApiError } from "@/lib/api/errors";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { wallClock } from "@/lib/i18n/schedule";
import { useLocale } from "@/lib/i18n/useLocale";
import { notify } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  COURSES_KEY,
  addCourseClasses,
  copyCourse,
  courseClassesQuery,
  courseDetailsKey,
  courseKey,
  courseProgressQuery,
  courseQuery,
  deleteCourse,
  refreshCourse,
  type Course,
  type PaceSettings,
} from "../../api";
import { ClassesPanel } from "../../components/ClassesPanel";
import { COURSE_DOCK, CourseHead } from "../../components/CourseHead";
import { NewCourseDialog } from "../../components/NewCourseDialog";
import { PaceFields } from "../../components/PaceFields";
import { ProgressAside } from "../../components/ProgressAside";
import { PublishCourseDialog } from "../../components/PublishCourseDialog";
import { CourseSkeleton } from "../../components/Skeletons";
import { UnitsPanel } from "../../components/UnitsPanel";
import { lessonsOf, publishPlan } from "../../lessons";
import { unitsOut } from "../../pace";
import { deleteRefusal } from "../../refusals";

const CoursePreviewDialog = lazy(() => import("../../components/CoursePreviewDialog"));

const COURSES = "/teacher/courses";

const HEAD_BUTTON = "shadow-card h-9 max-[767px]:h-10";

const TAB = "h-10.5 gap-2 pb-0 text-base";

type Dialog =
  "publish" | "assign" | "preview" | "share" | "details" | "delete" | "copy" | null;

function notFound(cause: unknown): boolean {
  return cause instanceof ApiError && (cause.status === 404 || cause.status === 400);
}

/**
 * CourseDetailPage is one course at /teacher/courses/:id: its heading, its
 * units with their lessons beside how it is going, and on a second tab
 * (`?tab=classes`) the reader's classes that have it. Its buttons follow the
 * reader's access: the owner publishes, shares, edits the details and
 * deletes; Can edit does the same but for sharing and deleting, and may make
 * a copy; Can use only makes a copy. All three see it as a student does, and
 * give it to their own classes with `teaching.assignments.write` once it is
 * published. A course that is gone, or is no longer shared, leads back to
 * Courses.
 */
export default function CourseDetailPage() {
  const { t } = useTranslation();
  const { id = "" } = useParams<{ id: string }>();
  const course = useQuery(courseQuery(id));
  if (course.data !== undefined) return <CourseView key={id} course={course.data} />;
  if (course.isPending) return <CourseSkeleton />;
  if (notFound(course.error))
    return (
      <EmptyState
        icon={SearchX}
        hint={t("courses.course.goneBody")}
        action={
          <Button asChild variant="outline" className={HEAD_BUTTON}>
            <Link to={COURSES}>
              <ArrowLeft aria-hidden="true" />
              {t("courses.course.back")}
            </Link>
          </Button>
        }
      >
        {t("courses.course.goneTitle")}
      </EmptyState>
    );
  return (
    <EmptyCard
      alert
      action={
        <Button
          variant="outline"
          className={HEAD_BUTTON}
          onClick={() => void course.refetch()}
        >
          <RotateCw aria-hidden="true" />
          {t("common.retry")}
        </Button>
      }
    >
      {t("courses.course.failed")}
    </EmptyCard>
  );
}

function CourseView({ course }: Readonly<{ course: Course }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const navigate = useNavigate();
  const client = useQueryClient();
  const canShare = useCanShare()(course);
  useCrumbs([{ label: course.title }]);
  const classes = useQuery(courseClassesQuery(course.id));
  const names = classes.data?.items.map((one) => one.class.name);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const previewFrom = useRef<HTMLElement | null>(null);
  const assigns = useCan("teaching.assignments.write");
  const zone = useDisplayTimeZone();
  const firstPace: PaceSettings = {
    startsOn: wallClock(new Date(), zone).date,
    pace: "self_paced",
  };
  const [seen, setSeen] = useState(false);
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "classes" ? "classes" : "units";
  const tabbed = course.units.length > 0 || (names?.length ?? 0) > 0;

  const open = (next: Dialog) => {
    setError(null);
    setDialog(next);
  };
  const preview = (from: HTMLElement | null) => {
    previewFrom.current = from;
    setSeen(true);
    open("preview");
  };
  const close = (next: boolean) => {
    if (!next) setDialog(null);
  };
  const keep = (saved: Course) => {
    setDialog(null);
    client.setQueryData(courseDetailsKey(course.id), saved);
    void refreshCourse(client, course.id);
  };

  const remove = useMutation({
    mutationFn: () => deleteCourse(course.id),
    onSuccess: async () => {
      setDialog(null);
      notify.success(t("courses.course.deleted", { name: course.title }));
      await navigate(COURSES, { replace: true });
      client.removeQueries({ queryKey: courseKey(course.id) });
      void client.invalidateQueries({ queryKey: COURSES_KEY });
    },
    onError: (cause) => setError(deleteRefusal(cause, t, locale)),
  });
  const copy = useMutation({
    mutationFn: () => copyCourse(course.id),
    onSuccess: () => {
      setDialog(null);
      notify.success(t("courses.course.copied"));
      void client.invalidateQueries({ queryKey: COURSES_KEY });
    },
    onError: (cause) => setError(refusalOf(cause, t)),
  });

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <CourseHead
        course={course}
        classes={names}
        actions={
          <CourseActions
            course={course}
            canShare={canShare}
            assigns={assigns}
            moreRef={more}
            onOpen={open}
            onPreview={preview}
          />
        }
      />
      {tabbed ? (
        <Tabs
          value={tab}
          onValueChange={(next) =>
            setParams(next === "classes" ? { tab: next } : {}, { replace: true })
          }
          className="flex min-w-0 flex-col gap-4"
        >
          <TabsList aria-label={course.title} className="gap-5.5">
            <TabsTrigger value="units" className={TAB}>
              {t("courses.unit.tab")} <CountPill>{course.units.length}</CountPill>
            </TabsTrigger>
            <TabsTrigger value="classes" className={TAB}>
              {t("learning.classes.tab")}{" "}
              {names === undefined ? null : <CountPill>{names.length}</CountPill>}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="units">
            <Units course={course} />
          </TabsContent>
          <TabsContent value="classes">
            <ClassesPanel
              course={course}
              classes={classes}
              onAssign={() => open("assign")}
            />
          </TabsContent>
        </Tabs>
      ) : (
        <UnitsPanel course={course} />
      )}

      <AssignDialog
        open={dialog === "assign"}
        onOpenChange={close}
        title={t("courses.assign.title")}
        description={t("courses.assign.body")}
        assigned={new Set(classes.data?.items.map((one) => one.class.id))}
        initial={firstPace}
        fields={(value, change) => (
          <PaceFields value={value} units={unitsOut(course)} onChange={change} />
        )}
        onAssign={(classIds, settings) =>
          addCourseClasses(course.id, classIds, settings)
        }
        onAssigned={(count) => {
          setDialog(null);
          notify.success(t("learning.assign.done", { count }));
          setParams({ tab: "classes" }, { replace: true });
          void refreshCourse(client, course.id);
        }}
      />
      {seen ? (
        <Suspense fallback={null}>
          <CoursePreviewDialog
            courseId={course.id}
            open={dialog === "preview"}
            onOpenChange={close}
            returnFocus={previewFrom}
          />
        </Suspense>
      ) : null}
      <NewCourseDialog
        course={course}
        open={dialog === "details"}
        onOpenChange={close}
        returnFocus={more}
        onSaved={(saved) => {
          keep(saved);
          notify.success(t("courses.course.saved"));
        }}
      />
      <PublishCourseDialog
        course={course}
        open={dialog === "publish"}
        onOpenChange={close}
        onPublished={(saved, lessons) => {
          keep(saved);
          notify.success(
            lessons === 0
              ? t("courses.publishing.done")
              : t("courses.publishing.doneWith", { count: lessons }),
          );
        }}
      />
      {canShare ? (
        <ShareDialog
          open={dialog === "share"}
          onOpenChange={close}
          kind="course"
          resourceId={course.id}
          name={course.title}
          description={[
            t("courses.units", { count: course.units.length }),
            t("courses.lessons", { count: lessonsOf(course).length }),
          ].join(" · ")}
          onSharedChange={() => void refreshCourse(client, course.id)}
        />
      ) : null}
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(next) => {
          if (!remove.isPending) close(next);
        }}
        icon={Trash2}
        title={t("courses.course.deleteTitle", { name: course.title })}
        description={t("courses.course.deleteBody")}
        confirmLabel={t("courses.course.delete")}
        destructive
        pending={remove.isPending}
        error={error}
        returnFocus={more}
        onConfirm={() => remove.mutate()}
      />
      <ConfirmDialog
        open={dialog === "copy"}
        onOpenChange={(next) => {
          if (!copy.isPending) close(next);
        }}
        icon={Copy}
        title={t("sharing.withMe.copyTitle", { name: course.title })}
        description={t("sharing.withMe.copyBody", { owner: course.owner.name })}
        confirmLabel={t("sharing.withMe.copy")}
        pending={copy.isPending}
        error={error}
        returnFocus={more}
        onConfirm={() => copy.mutate()}
      />
    </div>
  );
}

function Units({ course }: Readonly<{ course: Course }>) {
  const readsStudents = useCan("people.students.read");
  const docked = useContentWidthAtLeast(COURSE_DOCK);
  const progress = useQuery({
    ...courseProgressQuery(course.id),
    enabled: readsStudents,
  }).data;
  const finished = useMemo(
    () =>
      progress === undefined
        ? undefined
        : {
            students: progress.students,
            byLesson: new Map(progress.lessons.map(({ id, done }) => [id, done])),
          },
    [progress],
  );
  if (!readsStudents) return <UnitsPanel course={course} />;
  return (
    <div className={cn("flex min-w-0 gap-3.5", docked ? "items-start" : "flex-col")}>
      <div className={cn("min-w-0", docked && "flex-[3_1_520px]")}>
        <UnitsPanel course={course} finished={finished} />
      </div>
      <StickyAside docked={docked} className={cn(docked && "min-w-0 flex-[1_1_260px]")}>
        <ProgressAside courseId={course.id} />
      </StickyAside>
    </div>
  );
}

function AssignButton({ onAssign }: Readonly<{ onAssign: () => void }>): ReactNode {
  const { t } = useTranslation();
  return (
    <Button className="h-9 max-[767px]:h-10" onClick={onAssign}>
      <Users aria-hidden="true" />
      {t("learning.assign.open")}
    </Button>
  );
}

function CourseActions({
  course,
  canShare,
  assigns,
  moreRef,
  onOpen,
  onPreview,
}: Readonly<{
  course: Course;
  canShare: boolean;
  assigns: boolean;
  moreRef: RefObject<HTMLButtonElement | null>;
  onOpen: (dialog: Dialog) => void;
  onPreview: (from: HTMLElement | null) => void;
}>) {
  const { t } = useTranslation();
  const owns = course.access === "owner";
  const edits = course.access !== "use";
  const plan = publishPlan(course);
  const blocked = plan.ready.length + plan.published === 0;
  return (
    <>
      <Button
        variant="outline"
        className="shadow-card h-9 max-[767px]:hidden"
        onClick={(event) => onPreview(event.currentTarget)}
      >
        <Eye aria-hidden="true" />
        {t("courses.preview.open")}
      </Button>
      {assigns && course.status === "published" ? (
        <AssignButton onAssign={() => onOpen("assign")} />
      ) : null}
      {edits && course.status === "draft" ? (
        <>
          {blocked ? (
            <span
              id="course-publish-needs"
              className="text-muted-fg text-meta inline-flex items-center gap-1.5"
            >
              <CircleAlert
                aria-hidden="true"
                className="text-warning-ink size-3.5 flex-none"
              />
              {t("courses.publishing.needs")}
            </span>
          ) : null}
          <Button
            className="h-9 max-[767px]:h-10"
            disabled={blocked}
            aria-describedby={blocked ? "course-publish-needs" : undefined}
            onClick={() => onOpen("publish")}
          >
            <CircleCheck aria-hidden="true" />
            {t("courses.publish")}
          </Button>
        </>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={moreRef}
            variant="outline"
            size="icon"
            aria-label={t("courses.course.more")}
            className="shadow-card size-9 max-[767px]:size-10"
          >
            <Ellipsis aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-54">
          <DropdownMenuItem
            className="min-[768px]:hidden"
            onSelect={() => onPreview(moreRef.current)}
          >
            <Eye aria-hidden="true" />
            {t("courses.preview.open")}
          </DropdownMenuItem>
          {canShare ? (
            <DropdownMenuItem onSelect={() => onOpen("share")}>
              <UserPlus aria-hidden="true" />
              {course.sharedWith > 0
                ? t("sharing.entry.shared", { count: course.sharedWith })
                : t("sharing.share")}
            </DropdownMenuItem>
          ) : null}
          {owns ? null : (
            <DropdownMenuItem onSelect={() => onOpen("copy")}>
              <Copy aria-hidden="true" />
              {t("sharing.withMe.copy")}
            </DropdownMenuItem>
          )}
          {edits ? (
            <DropdownMenuItem onSelect={() => onOpen("details")}>
              <Pencil aria-hidden="true" />
              {t("courses.course.edit")}
            </DropdownMenuItem>
          ) : null}
          {owns ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => onOpen("delete")}>
                <Trash2 aria-hidden="true" />
                {t("courses.course.delete")}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
