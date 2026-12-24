import type { TFunction } from "i18next";
import { bandOfKey, scoreOfKey } from "@/lib/bands";
import type { components } from "@/lib/api/schema";
import type { EssayMark } from "./essayMark";

type Criterion = components["schemas"]["RubricCriterion"];

type Keyed = Pick<
  KeyboardEvent,
  "code" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey"
> & {
  isComposing?: boolean;
  nativeEvent?: { isComposing: boolean };
};

/** bare says a keydown carries no modifier but Shift, so Ctrl+5 or Alt+5 keep their own meaning. */
function bare(event: Keyed): boolean {
  if (event.altKey || event.ctrlKey || event.metaKey) return false;
  return !(event.isComposing || event.nativeEvent?.isComposing);
}

/** bandKeyEvent reads a band key from a bare keydown. */
export function bandKeyEvent(event: Keyed): number | null {
  return bare(event) ? bandOfKey(event) : null;
}

/** scoreKeyEvent reads a score key, for a question worth `max` points, from a bare keydown. */
export function scoreKeyEvent(event: Keyed, max: number): number | null {
  return bare(event) ? scoreOfKey(event, max) : null;
}

/** moveKeyEvent reads K as one answer back and J as one on, from a keydown with no modifier. */
export function moveKeyEvent(event: Keyed & Pick<KeyboardEvent, "key">): -1 | 1 | null {
  if (!bare(event) || event.shiftKey) return null;
  const letter = event.key.toLowerCase();
  if (letter === "k") return -1;
  return letter === "j" ? 1 : null;
}

const FIELDS =
  "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox], [role=dialog], [role=menu], [role=listbox], [data-grading-ready]";
const OWN_ENTER = "a, button, summary, [role=button], [role=tab]";

/**
 * pageKey says a keydown belongs to the grading card's own keys: focus is not
 * in a field, a dialog, a menu or the ready card, and no text is being
 * composed.
 */
export function pageKey(event: KeyboardEvent): boolean {
  if (event.isComposing) return false;
  return !(event.target instanceof Element && event.target.closest(FIELDS));
}

/**
 * goesOn says a keydown is Save & next: Enter with nothing under focus that
 * Enter would work, or on the score or band already chosen, and Ctrl+Enter (or
 * Cmd+Enter) in the comment, where Enter alone makes a new line. A held key
 * goes on once.
 */
export function goesOn(event: KeyboardEvent): boolean {
  if (event.key !== "Enter" || event.repeat || event.isComposing) return false;
  if (event.defaultPrevented || event.altKey || event.shiftKey) return false;
  const target = event.target instanceof Element ? event.target : null;
  if (event.ctrlKey || event.metaKey)
    return target?.closest("[data-grading-comment]") != null || pageKey(event);
  if (!pageKey(event)) return false;
  const control = target?.closest(OWN_ENTER);
  return control == null || control.matches('[data-score][aria-pressed="true"]');
}

/**
 * scoreOptions are the scores a question worth `max` points has buttons for:
 * in halves up to 4 points and whole ones up to 9, with `max` itself last, and
 * none above, where only the box is left.
 */
export function scoreOptions(max: number): number[] {
  if (max < 0 || max > 9) return [];
  const step = max > 4 ? 1 : 0.5;
  const choices = Array.from(
    { length: Math.floor(max / step) + 1 },
    (_, index) => index * step,
  );
  if (choices.at(-1) !== max) choices.push(max);
  return choices;
}

/** markFirst is what Save & next says when the answer has no mark yet. */
export function markFirst(
  question: {
    type: string;
    points: number;
    rubric?: readonly Criterion[] | undefined;
  },
  t: TFunction,
): string {
  if (question.type === "essay")
    return t(
      question.rubric?.length ? "grading.pickCriteriaFirst" : "grading.pickBandFirst",
    );
  const keys = scoreOptions(question.points).length > 0;
  return t(keys ? "grading.pickFirstKeys" : "grading.pickFirst", {
    n: Math.floor(question.points),
  });
}

/**
 * nextCriterion is the criterion the page's band keys set: the one whose scale
 * last took focus, else the first without a band, else the last. Null when the
 * essay has no rubric, so the key sets the band itself.
 */
export function nextCriterion(
  rubric: readonly Criterion[],
  mark: EssayMark,
  active: string | null,
): string | null {
  if (rubric.length === 0) return null;
  if (active !== null && rubric.some((criterion) => criterion.id === active))
    return active;
  return (
    rubric.find((criterion) => mark.criteria[criterion.id] === undefined)?.id ??
    rubric.at(-1)!.id
  );
}

/**
 * focusAfter moves focus, after a band key set a criterion, to the next
 * criterion's scale (its chosen band, else its first), so a rubric is marked
 * with one key per criterion. The last criterion keeps focus.
 */
export function focusAfter(
  root: HTMLElement | null,
  rubric: readonly Criterion[],
  criterionId: string,
) {
  const at = rubric.findIndex((criterion) => criterion.id === criterionId);
  const next = rubric[at + 1];
  if (!root || !next) return;
  const scale = `[data-score^="${next.id}:"]`;
  (
    root.querySelector<HTMLElement>(`${scale}[aria-pressed="true"]`) ??
    root.querySelector<HTMLElement>(scale)
  )?.focus();
}
