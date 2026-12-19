import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { SlotParts } from "../outline/slot";
import type { Movable, OutlineMove } from "../outline/useOutlineMove";

/** GRIP_HELP is the id of the line that tells a screen reader how to use a grip; the units' list renders it once. */
export const GRIP_HELP = "course-outline-help";

/** Grip is the handle of a unit or a lesson: a pointer drags it, and the keyboard lifts, moves and sets it down. */
export function Grip({
  item,
  label,
  setGrip,
  listeners,
  move,
  className,
  children,
}: Readonly<{
  item: Movable;
  label: string;
  setGrip: SlotParts["setGrip"];
  listeners: SlotParts["listeners"];
  move: OutlineMove;
  className?: string;
  children: ReactNode;
}>) {
  const held = move.moving?.id === item.id;
  return (
    <button
      {...listeners}
      ref={setGrip}
      type="button"
      data-grip={item.id}
      aria-label={label}
      aria-describedby={GRIP_HELP}
      aria-pressed={held}
      onKeyDown={(event) => move.keyDown(item, event)}
      onBlur={move.blur}
      className={cn(
        "relative z-10 grid flex-none touch-none place-items-center select-none",
        held ? "cursor-grabbing" : "cursor-grab",
        className,
      )}
    >
      {children}
    </button>
  );
}
