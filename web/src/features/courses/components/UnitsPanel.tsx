import { lazy, Suspense, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { EmptyCard } from "@/features/learning/components/EmptyCard";
import { refusalOf } from "@/features/learning/refusals";
import { notify } from "@/lib/toast";
import {
  courseDetailsKey,
  deleteLesson,
  deleteUnit,
  refreshCourse,
  saveCourseOutline,
  updateLesson,
  type Course,
  type CourseLessonRow,
  type CourseUnit,
} from "../api";
import { missingReason } from "../lessons";
import { outlineBody } from "../outline/outline";
import { useOutlineMove, type Movable } from "../outline/useOutlineMove";
import { AddLessonDialog } from "./AddLessonDialog";
import { GRIP_HELP } from "./Grip";
import { LandingLine } from "./LandingLine";
import type { Finished, LessonAction } from "./LessonRow";
import { MoveLessonDialog } from "./MoveLessonDialog";
import { UnitCard, type UnitAction } from "./UnitCard";
import { UnitDialog } from "./UnitDialog";

const OutlineSortable = lazy(() => import("../outline/OutlineSortable"));

const OPEN_AT_FIRST = 2;

type Dialog =
  | { on: "addUnit" }
  | { on: "editUnit" | "deleteUnit" | "addLesson"; unit: CourseUnit }
  | { on: "moveLesson" | "deleteLesson"; lesson: CourseLessonRow };

/**
 * UnitsPanel is a course's units and lessons. The first two units start
 * open. A reader who may change the course adds, edits and deletes units and
 * lessons, and puts them in order by their grips, from the keyboard, or from
 * a lesson's menu. A new order shows at once and is saved whole; when it
 * cannot be saved the units go back and a toast says so. `finished` puts a bar
 * of the students who finished it on each published lesson.
 */
export function UnitsPanel({
  course,
  finished,
}: Readonly<{ course: Course; finished?: Finished | undefined }>) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const edits = course.access !== "use";
  const { units } = course;
  const [toggled, setToggled] = useState<Readonly<Record<string, boolean>>>(() =>
    Object.fromEntries(units.slice(0, OPEN_AT_FIRST).map((unit) => [unit.id, true])),
  );
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const addUnitButton = useRef<HTMLButtonElement>(null);
  const isOpen = (unitId: string) => toggled[unitId] === true;
  const show = (unitId: string) =>
    setToggled((current) => ({ ...current, [unitId]: true }));

  const key = courseDetailsKey(course.id);
  const save = useMutation({
    mutationFn: (next: CourseUnit[]) => saveCourseOutline(course.id, outlineBody(next)),
    onMutate: async (next) => {
      client.setQueryData<Course>(key, { ...course, units: next });
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<Course>(key, { ...course, units: next });
    },
    onSuccess: (saved) => client.setQueryData(key, saved),
    onError: () => {
      client.setQueryData<Course>(key, course);
      notify.error(t("courses.outline.failed"));
      void client.invalidateQueries({ queryKey: key });
    },
  });
  const reorder = (next: CourseUnit[], moved: Movable & { unitId: string }) => {
    if (moved.kind === "lesson") show(moved.unitId);
    save.mutate(next);
  };
  const move = useOutlineMove({
    units,
    busy: save.isPending,
    isOpen,
    onMove: reorder,
  });

  const publish = useMutation({
    mutationFn: (lesson: CourseLessonRow) =>
      updateLesson(lesson.id, { status: "published" }),
    onSuccess: (saved) => {
      notify.success(t("courses.lesson.publishedToast", { title: saved.title }));
      void refreshCourse(client, course.id);
    },
    onError: (cause) => {
      notify.error(refusalOf(cause, t));
      void client.invalidateQueries({ queryKey: key });
    },
  });

  const onUnit = (action: UnitAction, unit: CourseUnit, from: HTMLElement | null) => {
    opener.current = from;
    if (action === "addLesson") setDialog({ on: "addLesson", unit });
    else setDialog({ on: action === "edit" ? "editUnit" : "deleteUnit", unit });
  };
  const onLesson = (
    action: LessonAction,
    lesson: CourseLessonRow,
    from: HTMLElement | null,
  ) => {
    opener.current = from;
    if (action !== "publish") {
      setDialog({ on: action === "move" ? "moveLesson" : "deleteLesson", lesson });
    } else if (lesson.missing !== null) {
      const reason = missingReason(lesson, t);
      notify.error(t("courses.lesson.incomplete", { title: lesson.title, reason }));
    } else if (!publish.isPending) publish.mutate(lesson);
  };

  const moving = move.moving?.kind === "unit" ? move.moving : null;
  const from = units.findIndex((unit) => unit.id === moving?.id);
  const unitLine = (index: number) => {
    if (moving === null || moving.to === from) return null;
    const below = moving.to > from;
    if (index !== moving.to) return null;
    return (
      <LandingLine
        follow={moving.byKeyboard}
        className={
          below ? "absolute inset-x-0 -bottom-1.5" : "absolute inset-x-0 -top-1.5"
        }
      />
    );
  };
  const list = (
    <ul className="flex flex-col gap-2.5">
      {units.map((unit, index) => (
        <li key={unit.id} className="relative">
          <UnitCard
            courseId={course.id}
            units={units}
            index={index}
            open={isOpen(unit.id)}
            finished={finished}
            onToggle={() =>
              setToggled((current) => ({
                ...current,
                [unit.id]: current[unit.id] !== true,
              }))
            }
            move={edits ? move : null}
            onAct={onUnit}
            onLesson={onLesson}
          />
          {unitLine(index)}
        </li>
      ))}
    </ul>
  );

  if (units.length === 0)
    return (
      <>
        <EmptyCard
          action={
            edits ? (
              <Button
                ref={addUnitButton}
                variant="outline"
                className="shadow-card h-9 max-[767px]:h-10"
                onClick={() => setDialog({ on: "addUnit" })}
              >
                <Plus aria-hidden="true" />
                {t("courses.unit.add")}
              </Button>
            ) : undefined
          }
        >
          {t(edits ? "courses.unit.empty" : "courses.unit.emptyShared")}
        </EmptyCard>
        {dialogs()}
      </>
    );
  return (
    <div className="relative flex min-w-0 flex-col gap-2.5">
      {edits ? (
        <>
          <p id={GRIP_HELP} className="sr-only">
            {t("courses.outline.instructions")}
          </p>
          <p aria-live="assertive" className="sr-only" data-outline-said="">
            {move.said}
          </p>
          <Suspense fallback={list}>
            <OutlineSortable units={units} move={move}>
              {list}
            </OutlineSortable>
          </Suspense>
          <button
            ref={addUnitButton}
            type="button"
            onClick={() => {
              opener.current = addUnitButton.current;
              setDialog({ on: "addUnit" });
            }}
            className="text-muted-fg hover:bg-hover hover:text-fg flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed text-sm font-medium transition-colors"
          >
            <Plus aria-hidden="true" className="size-3.75" />
            {t("courses.unit.add")}
          </button>
        </>
      ) : (
        list
      )}
      {dialogs()}
    </div>
  );

  function dialogs() {
    if (!edits) return null;
    return (
      <PanelDialogs
        course={course}
        dialog={dialog}
        opener={opener}
        onClose={() => setDialog(null)}
        onShow={show}
      />
    );
  }
}

function PanelDialogs({
  course,
  dialog,
  opener,
  onClose,
  onShow,
}: Readonly<{
  course: Course;
  dialog: Dialog | null;
  opener: { current: HTMLElement | null };
  onClose: () => void;
  onShow: (unitId: string) => void;
}>) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const navigate = useNavigate();
  const refresh = () => refreshCourse(client, course.id);
  const unit = dialog !== null && "unit" in dialog ? dialog.unit : null;
  const lesson = dialog !== null && "lesson" in dialog ? dialog.lesson : null;
  const closeOn = (next: boolean) => {
    if (!next) onClose();
  };
  const done = (said: string) => {
    onClose();
    notify.success(said);
    void refresh();
  };
  const remove = useMutation({
    mutationFn: () => {
      if (lesson !== null) return deleteLesson(lesson.id);
      return deleteUnit(unit?.id ?? "");
    },
    onSuccess: () =>
      done(
        lesson === null
          ? t("courses.unit.deleted", { title: unit?.title })
          : t("courses.lesson.deleted", { title: lesson.title }),
      ),
  });
  const error = remove.isError ? refusalOf(remove.error, t) : null;
  const closeRemove = (next: boolean) => {
    if (next || remove.isPending) return;
    remove.reset();
    onClose();
  };
  return (
    <>
      <UnitDialog
        key={unit?.id ?? "new"}
        courseId={course.id}
        unit={dialog?.on === "editUnit" ? dialog.unit : undefined}
        open={dialog?.on === "addUnit" || dialog?.on === "editUnit"}
        onOpenChange={closeOn}
        returnFocus={opener}
        onSaved={(saved) => {
          if (unit === null) onShow(saved.id);
          done(
            unit === null
              ? t("courses.unit.added", { title: saved.title })
              : t("courses.unit.saved"),
          );
        }}
      />
      {dialog?.on === "addLesson" ? (
        <AddLessonDialog
          open
          unit={dialog.unit}
          onOpenChange={closeOn}
          returnFocus={opener}
          onAdded={(id) => {
            onShow(dialog.unit.id);
            void refresh();
            void navigate(`/teacher/courses/${course.id}/lessons/${id}`);
          }}
        />
      ) : null}
      {dialog?.on === "moveLesson" ? (
        <MoveLessonDialog
          open
          units={course.units}
          lesson={dialog.lesson}
          onOpenChange={closeOn}
          returnFocus={opener}
          onMoved={(to) => {
            onShow(to.id);
            done(t("courses.lesson.moved", { unit: to.title }));
          }}
        />
      ) : null}
      {dialog?.on === "deleteUnit" ? (
        <ConfirmDialog
          open
          onOpenChange={closeRemove}
          icon={Trash2}
          title={t("courses.unit.deleteTitle", { title: dialog.unit.title })}
          description={
            dialog.unit.lessons.length === 0
              ? t("courses.unit.deleteEmpty")
              : t("courses.unit.deleteBody", { count: dialog.unit.lessons.length })
          }
          confirmLabel={t("courses.unit.delete")}
          destructive
          pending={remove.isPending}
          error={error}
          returnFocus={opener}
          onConfirm={() => remove.mutate()}
        />
      ) : null}
      {dialog?.on === "deleteLesson" ? (
        <ConfirmDialog
          open
          onOpenChange={closeRemove}
          icon={Trash2}
          title={t("courses.lesson.deleteTitle", { title: dialog.lesson.title })}
          description={t(
            dialog.lesson.kind === "test"
              ? "courses.lesson.deleteTestBody"
              : "courses.lesson.deleteBody",
          )}
          confirmLabel={t("courses.lesson.delete")}
          destructive
          pending={remove.isPending}
          error={error}
          returnFocus={opener}
          onConfirm={() => remove.mutate()}
        />
      ) : null}
    </>
  );
}
