import { useRef, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ArrowRightLeft, CircleCheck, GripVertical, Trash2 } from "lucide-react";
import { IconTile } from "@/components/shared/IconTile";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { RowMenu } from "@/components/shared/RowMenu";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { KIND_ICON } from "@/features/learn/lessonIcons";
import { useContentWidthAtLeast } from "@/layouts/shell/contentWidth";
import { cn } from "@/lib/utils";
import type { CourseLessonRow } from "../api";
import { lessonLine } from "../lessons";
import { OutlineSlot } from "../outline/slot";
import type { OutlineMove } from "../outline/useOutlineMove";
import { Grip } from "./Grip";

const BAR_BESIDE = 520;

/** Finished is how many of a course's students finished each published lesson, by the lesson's id. */
export type Finished = Readonly<{
  students: number;
  byLesson: ReadonlyMap<string, number>;
}>;

/** LessonAction is what a lesson's menu may ask for. */
export type LessonAction = "publish" | "move" | "delete";

/**
 * LessonRow is a lesson in its unit: its kind, its title, a chip while it is
 * a draft, and how long it is or what it still lacks. With `finished` a
 * published lesson also shows how many of the students finished it. For a
 * reader who may change the course the row opens the lesson, and has a grip
 * and a menu that publishes a draft, moves it to another unit when there is
 * one, and deletes.
 */
export function LessonRow({
  courseId,
  lesson,
  finished,
  move,
  canMoveUnit,
  onAct,
}: Readonly<{
  courseId: string;
  lesson: CourseLessonRow;
  finished?: Finished | undefined;
  move: OutlineMove | null;
  canMoveUnit: boolean;
  onAct: (
    action: LessonAction,
    lesson: CourseLessonRow,
    opener: HTMLElement | null,
  ) => void;
}>) {
  const { t } = useTranslation();
  const trigger = useRef<HTMLButtonElement>(null);
  const held = move?.moving?.id === lesson.id;
  const wide = useContentWidthAtLeast(BAR_BESIDE);
  return (
    <OutlineSlot kind="lesson" id={lesson.id}>
      {({ setNode, setGrip, listeners, carried }) => (
        <div
          ref={setNode}
          data-lesson={lesson.id}
          style={
            carried === undefined
              ? undefined
              : { transform: `translateY(${carried}px)` }
          }
          className={cn(
            "relative flex flex-wrap items-center gap-3 py-2.5 pr-4",
            move === null ? "pl-4" : "pl-5",
            held &&
              "bg-card ring-ring z-20 mx-3 rounded-[0.625rem] opacity-85 shadow-lg ring-1 select-none",
            move !== null && !held && "hover:bg-hover",
          )}
        >
          {move === null ? null : (
            <Grip
              item={{ kind: "lesson", id: lesson.id }}
              label={t("courses.lesson.reorder", { title: lesson.title })}
              setGrip={setGrip}
              listeners={listeners}
              move={move}
              className={cn(
                "text-muted-fg -mx-1.5 h-7.5 w-6.5 rounded-md hover:opacity-100 focus-visible:opacity-100",
                held ? "opacity-100" : "opacity-45",
              )}
            >
              <GripVertical aria-hidden="true" className="size-3.5" />
            </Grip>
          )}
          <IconTile icon={KIND_ICON[lesson.kind]} size={30} />
          <span
            className={cn("min-w-0", wide ? "flex-[1_1_180px]" : "flex-[1_1_120px]")}
          >
            <span className="flex items-center gap-2 text-sm font-medium">
              {move === null ? (
                <span className="min-w-0 truncate">{lesson.title}</span>
              ) : (
                <Link
                  to={`/teacher/courses/${courseId}/lessons/${lesson.id}`}
                  className="min-w-0 truncate after:absolute after:inset-0"
                >
                  {lesson.title}
                </Link>
              )}
              {lesson.status === "draft" ? (
                <span className="text-muted-fg flex-none rounded-full border px-1.5 text-[0.6875rem] leading-[1.0625rem]">
                  {t("courses.draft")}
                </span>
              ) : null}
            </span>
            <span className="text-muted-fg block text-xs">{lessonLine(lesson, t)}</span>
          </span>
          <FinishedBar lesson={lesson} finished={finished} below={!wide} />
          {move === null ? null : (
            <LessonMenu
              lesson={lesson}
              canMoveUnit={canMoveUnit}
              triggerRef={trigger}
              onAct={(action) => onAct(action, lesson, trigger.current)}
            />
          )}
        </div>
      )}
    </OutlineSlot>
  );
}

function FinishedBar({
  lesson,
  finished,
  below,
}: Readonly<{
  lesson: CourseLessonRow;
  finished: Finished | undefined;
  below: boolean;
}>) {
  const { t } = useTranslation();
  const done = finished?.byLesson.get(lesson.id);
  if (finished === undefined || done === undefined || finished.students === 0)
    return null;
  const total = finished.students;
  return (
    <span className={below ? "order-2 basis-full" : "min-w-32.5 flex-[0_1_170px]"}>
      <span className="flex max-w-42.5 items-center gap-2">
        <ProgressBar
          value={done}
          max={total}
          label={t("courses.lesson.finished", { done, total, title: lesson.title })}
          className="flex-1"
        />
        <span
          aria-hidden="true"
          className="text-muted-fg min-w-11 text-right text-xs tabular-nums"
        >
          {done}/{total}
        </span>
      </span>
    </span>
  );
}

function LessonMenu({
  lesson,
  canMoveUnit,
  triggerRef,
  onAct,
}: Readonly<{
  lesson: CourseLessonRow;
  canMoveUnit: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onAct: (action: LessonAction) => void;
}>) {
  const { t } = useTranslation();
  const draft = lesson.status === "draft";
  return (
    <span className="relative z-10 ml-auto flex-none">
      <RowMenu
        triggerRef={triggerRef}
        label={t("courses.lesson.more", { title: lesson.title })}
        className="w-59"
      >
        {draft ? (
          <DropdownMenuItem onSelect={() => onAct("publish")}>
            <CircleCheck aria-hidden="true" />
            {t("courses.publish")}
          </DropdownMenuItem>
        ) : null}
        {canMoveUnit ? (
          <DropdownMenuItem onSelect={() => onAct("move")}>
            <ArrowRightLeft aria-hidden="true" />
            {t("courses.lesson.move")}
          </DropdownMenuItem>
        ) : null}
        {draft || canMoveUnit ? <DropdownMenuSeparator /> : null}
        <DropdownMenuItem variant="destructive" onSelect={() => onAct("delete")}>
          <Trash2 aria-hidden="true" />
          {t("courses.lesson.delete")}
        </DropdownMenuItem>
      </RowMenu>
    </span>
  );
}
