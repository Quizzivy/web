function drawable(value: number) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** barHeights rounds each valid value relative to the largest and returns zero when none is positive. */
export function barHeights(values: readonly number[]): number[] {
  const drawn = values.map(drawable);
  const top = Math.max(0, ...drawn);
  return drawn.map((value) => (top > 0 ? Math.round((value / top) * 100) : 0));
}

/**
 * domainHeights scales each value over `[low, high]`, clamped to 0..100; a
 * null value, or one that is not a number, has no height.
 */
export function domainHeights(
  values: readonly (number | null)[],
  [low, high]: readonly [number, number],
): number[] {
  const span = high - low;
  return values.map((value) =>
    value === null || !Number.isFinite(value) || span <= 0
      ? 0
      : Math.min(100, Math.max(0, Math.round(((value - low) / span) * 100))),
  );
}

/** labelShown selects the last label of each cadence, treating a cadence below one as one. */
export function labelShown(index: number, every: number): boolean {
  const step = Math.max(1, Math.floor(every) || 1);
  return index % step === step - 1;
}

/**
 * labelShownFromEnd is `labelShown` counted back from `last`: the last label,
 * and each one a cadence before it.
 */
export function labelShownFromEnd(index: number, last: number, every: number): boolean {
  const step = Math.max(1, Math.floor(every) || 1);
  return (last - index) % step === 0;
}

/**
 * stackHeights scales each stack of parts against the tallest stack's total,
 * so a part's height is its share of the column. An invalid part counts as zero.
 */
export function stackHeights(stacks: readonly (readonly number[])[]): number[][] {
  const drawn = stacks.map((stack) => stack.map(drawable));
  const top = Math.max(
    0,
    ...drawn.map((stack) => stack.reduce((sum, part) => sum + part, 0)),
  );
  return drawn.map((stack) =>
    stack.map((part) => (top > 0 ? Math.round((part / top) * 10_000) / 100 : 0)),
  );
}
