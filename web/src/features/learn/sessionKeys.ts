import { useEffect, useRef } from "react";
import type { FlashcardGrade } from "./api";

/** GRADES are the four grades in the order they are shown, which keys 1 to 4 give. */
export const GRADES: readonly FlashcardGrade[] = ["again", "hard", "good", "easy"];

/** SessionKeys is what each key of a session does. */
export interface SessionKeys {
  flip: () => void;
  grade: (grade: FlashcardGrade) => void;
  undo: () => void;
  listen: () => void;
}

const ELSEWHERE =
  'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="menu"]';

function actionOf(event: KeyboardEvent, keys: SessionKeys): (() => void) | null {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.repeat ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey
  )
    return null;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest(ELSEWHERE)) return null;
  if (event.key === " ") return target?.closest("button, a") ? null : keys.flip;
  if (event.key.toLowerCase() === "z") return keys.undo;
  if (event.key.toLowerCase() === "r") return keys.listen;
  const grade = GRADES[Number(event.key) - 1];
  return grade === undefined ? null : () => keys.grade(grade);
}

/**
 * useSessionKeys listens for a session's keys while `on`: Space turns the
 * card, 1 to 4 grade it, Z takes the last grade back and R reads the word. A
 * key typed into a field, a menu or a dialog is left alone, and so is Space
 * on a button or a link, which it presses.
 */
export function useSessionKeys(on: boolean, keys: SessionKeys): void {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });
  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      const action = actionOf(event, latest.current);
      if (action === null) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on]);
}
