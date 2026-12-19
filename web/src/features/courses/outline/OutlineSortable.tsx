import { useState, type ReactNode } from "react";
import {
  DndContext,
  PointerSensor,
  useDndContext,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragMoveEvent,
  type DroppableContainer,
} from "@dnd-kit/core";
import type { CourseUnit } from "../api";
import { endOfUnit, landingPlace } from "./outline";
import { SlotContext, type SlotProps } from "./slot";
import type { OutlineMove } from "./useOutlineMove";

const SILENT = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
};

function takes(container: DroppableContainer, dragged: unknown): boolean {
  const data = container.data.current;
  if (data?.["kind"] === dragged) return true;
  return dragged === "lesson" && data?.["takesLessons"] === true;
}

const underPointer: CollisionDetection = ({
  active,
  droppableContainers,
  droppableRects,
  pointerCoordinates,
  collisionRect,
}) => {
  const y = pointerCoordinates?.y ?? collisionRect.top + collisionRect.height / 2;
  return droppableContainers
    .filter((container) => takes(container, active.data.current?.["kind"]))
    .flatMap((container) => {
      const rect = droppableRects.get(container.id);
      if (rect === undefined) return [];
      const value = Math.max(0, rect.top - y, y - rect.bottom);
      const after = y > rect.top + rect.height / 2;
      return [
        { id: container.id, data: { droppableContainer: container, value, after } },
      ];
    })
    .sort((a, b) => a.data.value - b.data.value);
};

type Held = Pick<DragMoveEvent, "active" | "collisions">;

function unitLanding(units: readonly CourseUnit[], { active, collisions }: Held) {
  const hit = collisions?.[0];
  const over = units.findIndex((unit) => unit.id === hit?.id);
  if (over < 0) return undefined;
  const from = units.findIndex((unit) => unit.id === active.id);
  const to = over + (hit?.data?.["after"] === true ? 1 : 0);
  return from < to ? to - 1 : to;
}

function lessonLanding(units: readonly CourseUnit[], { active, collisions }: Held) {
  const hit = collisions?.[0];
  const id = String(active.id);
  const unit = units.find((one) => one.id === hit?.id);
  if (unit !== undefined) return endOfUnit(unit, id);
  const after = hit?.data?.["after"] === true;
  return landingPlace(units, id, String(hit?.id), after) ?? undefined;
}

/**
 * OutlineSortable lets a pointer drag the units and lessons inside it by
 * their grips: what is held follows the pointer up and down, and `move` is
 * told the place under it. The keyboard is `move`'s own. It is the default
 * export so the page can fetch it lazily, which keeps `@dnd-kit` behind a
 * dynamic import (`router-chunks.test.ts`).
 */
export default function OutlineSortable({
  units,
  move,
  children,
}: Readonly<{ units: readonly CourseUnit[]; move: OutlineMove; children: ReactNode }>) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );
  const [live, setLive] = useState<HTMLElement | null>(null);
  const landing = (event: Held) =>
    event.active.data.current?.["kind"] === "unit"
      ? unitLanding(units, event)
      : lessonLanding(units, event);
  const aim = (event: DragMoveEvent) => {
    const to = landing(event);
    if (to !== undefined) move.aim(to);
  };
  return (
    <>
      <div
        ref={setLive}
        data-grip-ready=""
        className="absolute size-0 overflow-hidden [contain:layout]"
      />
      <DndContext
        sensors={sensors}
        collisionDetection={underPointer}
        accessibility={{
          ...(live === null ? {} : { container: live }),
          screenReaderInstructions: { draggable: "" },
          announcements: SILENT,
        }}
        onDragStart={({ active }) =>
          move.lift(
            {
              kind: active.data.current?.["kind"] === "unit" ? "unit" : "lesson",
              id: String(active.id),
            },
            false,
          )
        }
        onDragMove={aim}
        onDragOver={aim}
        onDragEnd={(event) => move.drop(landing(event))}
        onDragCancel={move.cancel}
      >
        <SlotContext value={sortableSlot}>{children}</SlotContext>
      </DndContext>
    </>
  );
}

function sortableSlot(props: SlotProps): ReactNode {
  return <SortableSlot {...props} />;
}

function SortableSlot({ kind, id, takesLessons = false, children }: SlotProps) {
  const data = { kind, takesLessons };
  const { active } = useDndContext();
  const drag = useDraggable({ id, data });
  const drop = useDroppable({ id, data });
  const held = active?.id === id;
  return children({
    setNode: (node) => {
      drag.setNodeRef(node);
      drop.setNodeRef(node);
    },
    setGrip: drag.setActivatorNodeRef,
    listeners: drag.listeners ?? {},
    ...(held ? { carried: drag.transform?.y ?? 0 } : {}),
  });
}
