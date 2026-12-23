import { useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { RowMenu } from "@/components/shared/RowMenu";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import type { CourseLessonRow, CourseUnit } from "../api";
import { placeOfLesson } from "../outline/outline";
import { OutlineSlot } from "../outline/slot";
import type { OutlineMove } from "../outline/useOutlineMove";
import { releaseLabel } from "../releaseLabel";
import { Grip } from "./Grip";
import { LandingLine } from "./LandingLine";
import { LessonRow, type Finished, type LessonAction } from "./LessonRow";

/** UnitAction is what a unit's menu and its foot may ask for. */
export type UnitAction = "addLesson" | "edit" | "delete";

type LessonActs = (
  action: LessonAction,
  lesson: CourseLessonRow,
  opener: HTMLElement | null,
) => void;

function landingIn(
  units: readonly CourseUnit[],
  unit: CourseUnit,
  move: OutlineMove | null,
) {
  const moving = move?.moving;
  if (moving?.kind !== "lesson" || moving.to.unitId !== unit.id) return null;
  const from = placeOfLesson(units, moving.id);
  if (from?.unitId === unit.id && from.index === moving.to.index) return null;
  return { index: moving.to.index, follow: moving.byKeyboard, held: moving.id };
}

/**
 * UnitCard is a unit of a course: its number, its name, how many lessons it
 * has and when it opens, over its lessons once it is pressed open. For a
 * reader who may change the course (`move` is given) the number is the
 * unit's grip, a menu edits and deletes it, and "Add lesson" is at its foot.
 */
export function UnitCard({
  courseId,
  units,
  index,
  open,
  finished,
  onToggle,
  move,
  onAct,
  onLesson,
}: Readonly<{
  courseId: string;
  units: readonly CourseUnit[];
  index: number;
  open: boolean;
  finished?: Finished | undefined;
  onToggle: () => void;
  move: OutlineMove | null;
  onAct: (action: UnitAction, unit: CourseUnit, opener: HTMLElement | null) => void;
  onLesson: LessonActs;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const unit = units[index];
  if (unit === undefined) return null;
  const release = releaseLabel(unit, index, t, locale);
  const held = move?.moving?.id === unit.id;
  const Chevron = open ? ChevronUp : ChevronDown;
  const landing = landingIn(units, unit, move);
  const others = unit.lessons.filter((lesson) => lesson.id !== landing?.held);
  const lineAt = (lesson: CourseLessonRow) =>
    landing !== null && others[landing.index]?.id === lesson.id;
  const line = (
    <LandingLine
      key={landing?.index}
      follow={landing?.follow === true}
      className="mr-4 ml-5"
    />
  );
  const label = (
    <>
      <release.icon aria-hidden="true" className="size-3.25 flex-none" />
      {release.text}
    </>
  );
  return (
    <OutlineSlot
      kind="unit"
      id={unit.id}
      takesLessons={!open || unit.lessons.length === 0}
    >
      {({ setNode, setGrip, listeners, carried }) => (
        <section
          ref={setNode}
          aria-labelledby={id}
          data-unit={unit.id}
          style={
            carried === undefined
              ? undefined
              : { transform: `translateY(${carried}px)` }
          }
          className={cn(
            "bg-card shadow-card relative rounded-xl border",
            held && "ring-ring z-20 shadow-lg ring-1 select-none",
          )}
        >
          <div className="relative flex items-center gap-3 px-4 py-3.5">
            {move === null ? (
              <UnitNumber n={index + 1} />
            ) : (
              <Grip
                item={{ kind: "unit", id: unit.id }}
                label={`${index + 1}. ${t("courses.unit.reorder", { title: unit.title })}`}
                setGrip={setGrip}
                listeners={listeners}
                move={move}
                className="group/grip rounded-seg"
              >
                <UnitNumber n={index + 1} held={held} />
              </Grip>
            )}
            <span className="min-w-0 flex-1">
              <h2 id={id} className="text-ui font-semibold wrap-anywhere">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={onToggle}
                  className="text-left after:absolute after:inset-0 after:rounded-xl"
                >
                  {unit.title}
                </button>
              </h2>
              <span className="text-muted-fg text-meta block">
                {t("courses.lessons", { count: unit.lessons.length })}
              </span>
              <span className="text-muted-fg mt-0.75 hidden items-center gap-1.25 text-xs max-[767px]:flex">
                {label}
              </span>
            </span>
            <span className="text-muted-fg inline-flex items-center gap-1.25 text-xs whitespace-nowrap max-[767px]:hidden">
              {label}
            </span>
            {move === null ? null : (
              <span className="relative z-10 flex-none">
                <RowMenu
                  triggerRef={trigger}
                  label={t("courses.unit.more", { n: index + 1 })}
                  className="w-54"
                >
                  <DropdownMenuItem
                    onSelect={() => onAct("edit", unit, trigger.current)}
                  >
                    <Pencil aria-hidden="true" />
                    {t("courses.unit.edit")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onAct("delete", unit, trigger.current)}
                  >
                    <Trash2 aria-hidden="true" />
                    {t("courses.unit.delete")}
                  </DropdownMenuItem>
                </RowMenu>
              </span>
            )}
            <Chevron aria-hidden="true" className="text-muted-fg size-4 flex-none" />
          </div>
          {open ? (
            <>
              {unit.lessons.length === 0 ? (
                <p className="text-muted-fg text-meta border-t px-4 py-3">
                  {t("courses.unit.noLessons")}
                </p>
              ) : (
                <ul aria-labelledby={id}>
                  {unit.lessons.map((lesson) => (
                    <li key={lesson.id} className="border-t">
                      {lineAt(lesson) ? line : null}
                      <LessonRow
                        courseId={courseId}
                        lesson={lesson}
                        finished={finished}
                        move={move}
                        canMoveUnit={units.length > 1}
                        onAct={onLesson}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {landing !== null && landing.index === others.length ? line : null}
              {move === null ? null : (
                <div className="border-t px-3 py-2">
                  <Button
                    ref={add}
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-muted-fg text-meta rounded-seg h-7.5 gap-1.5 px-2.5 max-[767px]:h-9"
                    onClick={() => onAct("addLesson", unit, add.current)}
                  >
                    <Plus aria-hidden="true" className="size-3.5" />
                    {t("courses.lesson.add")}
                  </Button>
                </div>
              )}
            </>
          ) : null}
          {!open && landing !== null ? (
            <LandingLine
              follow={landing.follow}
              className="absolute inset-x-4 bottom-1.5"
            />
          ) : null}
        </section>
      )}
    </OutlineSlot>
  );
}

function UnitNumber({ n, held }: Readonly<{ n: number; held?: boolean }>) {
  return (
    <span className="bg-muted rounded-seg text-meta grid size-7 flex-none place-items-center font-semibold tabular-nums">
      {held === true ? null : (
        <span className="group-hover/grip:hidden group-focus-visible/grip:hidden">
          {n}
        </span>
      )}
      {held === undefined ? null : (
        <GripVertical
          aria-hidden="true"
          className={cn(
            "text-muted-fg size-3.5",
            !held && "hidden group-hover/grip:block group-focus-visible/grip:block",
          )}
        />
      )}
    </span>
  );
}
