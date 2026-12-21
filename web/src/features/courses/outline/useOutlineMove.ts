import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import type { CourseUnit } from "../api";
import {
  moveLesson,
  moveUnit,
  placeOfLesson,
  stepLesson,
  type LessonPlace,
} from "./outline";

/** Moving is the unit or the lesson being moved, the place it would land at, and whether the keyboard holds it. */
export type Moving = Readonly<{ id: string; title: string; byKeyboard: boolean }> &
  (
    | Readonly<{ kind: "lesson"; to: LessonPlace }>
    | Readonly<{ kind: "unit"; to: number }>
  );

/** Movable names one unit or one lesson of the outline. */
export type Movable = Readonly<{ kind: "lesson" | "unit"; id: string }>;

/** OutlineMove is the outline's move in progress and what its grips call. */
export type OutlineMove = Readonly<{
  moving: Moving | null;
  said: string;
  lift: (item: Movable, byKeyboard: boolean) => void;
  aim: (to: LessonPlace | number) => void;
  drop: (to?: LessonPlace | number) => void;
  cancel: () => void;
  keyDown: (item: Movable, event: KeyboardEvent<HTMLElement>) => void;
  blur: () => void;
}>;

function heldAt(moving: Moving, to: LessonPlace | number): Moving {
  if (moving.kind === "unit")
    return typeof to === "number" ? { ...moving, to } : moving;
  return typeof to === "number" ? moving : { ...moving, to };
}

/**
 * useOutlineMove moves the units and lessons of a course, whatever holds
 * them: a pointer aims at a place and drops there, and on a grip Space or
 * Enter lifts and sets down, the up and down arrows move, and Escape, Tab or
 * leaving the grip puts it back. `onMove` gets the outline as it became, and
 * is not called when nothing changed. Focus returns to the grip of what the
 * keyboard moved, also when it went to another unit. `said` is what a screen
 * reader hears, place by place.
 */
export function useOutlineMove({
  units,
  busy,
  isOpen,
  onMove,
}: Readonly<{
  units: CourseUnit[];
  busy: boolean;
  isOpen: (unitId: string) => boolean;
  onMove: (units: CourseUnit[], moved: Movable & { unitId: string }) => void;
}>): OutlineMove {
  const { t } = useTranslation();
  const [moving, setMoving] = useState<Moving | null>(null);
  const [said, setSaid] = useState("");
  const refocus = useRef<string | null>(null);

  useEffect(() => {
    if (refocus.current === null) return;
    document
      .querySelector<HTMLElement>(`[data-grip="${refocus.current}"]`)
      ?.focus({ preventScroll: true });
    refocus.current = null;
  }, [units]);

  const place = (held: Moving) => {
    if (held.kind === "unit")
      return t("courses.outline.unitAt", { place: held.to + 1, count: units.length });
    return t("courses.outline.lessonAt", {
      unit: units.findIndex((unit) => unit.id === held.to.unitId) + 1,
      place: held.to.index + 1,
    });
  };

  const lift = (item: Movable, byKeyboard: boolean) => {
    if (busy) return;
    const index = units.findIndex((unit) => unit.id === item.id);
    const at = placeOfLesson(units, item.id);
    const title =
      units[index]?.title ??
      units.flatMap((unit) => unit.lessons).find((lesson) => lesson.id === item.id)
        ?.title ??
      "";
    if (item.kind === "unit" && index >= 0)
      setMoving({ kind: "unit", id: item.id, title, byKeyboard, to: index });
    else if (at !== null)
      setMoving({ kind: "lesson", id: item.id, title, byKeyboard, to: at });
    setSaid(t("courses.outline.lifted", { title }));
  };

  const aim = (to: LessonPlace | number) => {
    if (moving === null) return;
    const next = heldAt(moving, to);
    if (JSON.stringify(next.to) === JSON.stringify(moving.to)) return;
    setMoving(next);
    setSaid(place(next));
  };

  const cancel = () => {
    if (moving === null) return;
    setMoving(null);
    setSaid(t("courses.outline.cancelled", { title: moving.title }));
  };

  const drop = (to?: LessonPlace | number) => {
    if (moving === null) return;
    const held = to === undefined ? moving : heldAt(moving, to);
    const next =
      held.kind === "unit"
        ? moveUnit(units, held.id, held.to)
        : moveLesson(units, held.id, held.to);
    setMoving(null);
    setSaid(`${t("courses.outline.dropped", { title: held.title })} ${place(held)}`);
    if (next === units) return;
    if (held.byKeyboard) refocus.current = held.id;
    onMove(next, {
      kind: held.kind,
      id: held.id,
      unitId: held.kind === "unit" ? held.id : held.to.unitId,
    });
  };

  const step = (held: Moving, by: 1 | -1) => {
    if (held.kind === "unit")
      aim(Math.min(units.length - 1, Math.max(0, held.to + by)));
    else aim(stepLesson(units, held.id, held.to, by, isOpen));
  };

  const keyDown = (item: Movable, event: KeyboardEvent<HTMLElement>) => {
    const press = event.key === " " || event.key === "Enter";
    if (moving === null || moving.id !== item.id) {
      if (!press) return;
      event.preventDefault();
      lift(item, true);
      return;
    }
    if (event.key === "Tab") {
      cancel();
      return;
    }
    if (press) drop();
    else if (event.key === "Escape") cancel();
    else if (event.key === "ArrowDown") step(moving, 1);
    else if (event.key === "ArrowUp") step(moving, -1);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return {
    moving,
    said,
    lift,
    aim,
    drop,
    cancel,
    keyDown,
    blur: () => {
      if (moving?.byKeyboard === true) cancel();
    },
  };
}
