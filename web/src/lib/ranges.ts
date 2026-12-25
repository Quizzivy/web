/**
 * rangesOf writes ascending whole numbers the way a reader scans them, with a
 * run of three or more as its two ends: "1–4, 7, 8".
 */
export function rangesOf(numbers: readonly number[]): string {
  const runs: number[][] = [];
  for (const n of numbers) {
    const run = runs.at(-1);
    if (run !== undefined && run.at(-1) === n - 1) run.push(n);
    else runs.push([n]);
  }
  return runs
    .map((run) => (run.length > 2 ? `${run[0]}–${run.at(-1)}` : run.join(", ")))
    .join(", ");
}

/** placesOf is where each of `ids` stands in `all`, counted from one and in that order; an id not in it is left out. */
export function placesOf(
  all: readonly Readonly<{ id: string }>[],
  ids: Iterable<string>,
): number[] {
  const wanted = new Set(ids);
  return all.flatMap(({ id }, index) => (wanted.has(id) ? [index + 1] : []));
}
