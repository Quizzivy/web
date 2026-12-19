import { createContext, use, type HTMLAttributes, type ReactNode } from "react";

/** SlotParts is what a drag library hangs on a row: its element, its grip, the grip's listeners and how far the pointer has carried it. */
export type SlotParts = Readonly<{
  setNode?: (node: HTMLElement | null) => void;
  setGrip?: (node: HTMLElement | null) => void;
  listeners?: HTMLAttributes<HTMLElement>;
  carried?: number;
}>;

/** SlotProps names a row to the drag library. `takesLessons` is a unit with no lesson showing, which takes one dropped anywhere on it. */
export type SlotProps = Readonly<{
  kind: "lesson" | "unit";
  id: string;
  takesLessons?: boolean;
  children: (parts: SlotParts) => ReactNode;
}>;

const NOTHING: SlotParts = {};

/** SlotContext draws the wrapper of a row. It adds nothing until the drag library has loaded and OutlineSortable puts its own in place. */
export const SlotContext = createContext<(props: SlotProps) => ReactNode>((props) =>
  props.children(NOTHING),
);

/** OutlineSlot wraps every row of the outline, so that a drag library can take hold of it once it is there. */
export function OutlineSlot(props: SlotProps): ReactNode {
  return use(SlotContext)(props);
}
