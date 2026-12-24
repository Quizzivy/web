import { useLayoutEffect, type RefObject } from "react";
import { useLocation, useNavigationType } from "react-router";

/** The scroll of each history entry since the page loaded, the oldest dropped first. */
const places = new Map<string, number>();
const KEPT = 100;
/** How long a page may take to grow back to the height it was left at. */
const PATIENCE_MS = 5_000;
const USER_MOVES = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

function keep(key: string, top: number) {
  places.delete(key);
  places.set(key, top);
  if (places.size > KEPT) places.delete(places.keys().next().value!);
}

/**
 * moveTo scrolls `element` to `top`. A list that is still loading is shorter
 * than it was, so it follows the content as it grows, until it is there, the
 * user moves, or it has waited long enough.
 */
function moveTo(element: HTMLElement, top: number): () => void {
  const until = performance.now() + PATIENCE_MS;
  let height = -1;
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const move of USER_MOVES) element.removeEventListener(move, stop, true);
  };
  const step = () => {
    if (element.scrollHeight !== height) {
      height = element.scrollHeight;
      element.scrollTop = top;
    }
    if (element.scrollTop >= top - 1 || performance.now() > until) stop();
    else frame = requestAnimationFrame(step);
  };
  for (const move of USER_MOVES)
    element.addEventListener(move, stop, { capture: true, passive: true });
  step();
  return stop;
}

/**
 * usePageScroll says where a console's scroller stands when the route changes:
 * at the top of a page that is opened, and where it was left on one that Back
 * or Forward returns to (T-R11.17). It also takes focus, unless something
 * inside has it, so the keyboard scrolls the new page. When a page moves
 * between its own sections it does neither.
 */
export function usePageScroll(
  scroller: RefObject<HTMLElement | null>,
  route: string | undefined,
): void {
  const { key } = useLocation();
  const returning = useNavigationType() === "POP";

  useLayoutEffect(() => {
    const element = scroller.current;
    if (element === null) return;
    if (!element.contains(document.activeElement))
      element.focus({ preventScroll: true });
    return moveTo(element, returning ? (places.get(key) ?? 0) : 0);
    // The entry and how it was reached are read as they are when the route
    // changes; a change of either alone moves nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (element === null) return;
    const note = () => keep(key, element.scrollTop);
    // After the route's own effect: an entry a filter replaced keeps the
    // place without another scroll.
    if (!places.has(key)) note();
    element.addEventListener("scroll", note, { passive: true });
    return () => element.removeEventListener("scroll", note);
  }, [key, scroller]);
}
