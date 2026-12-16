/** Band is how a graded percentage is drawn: good from 80, low under 60, plain between. */
export type Band = "good" | "low" | "plain";

/** GOOD_FROM is the lowest percentage drawn as good. */
export const GOOD_FROM = 80;

/** LOW_UNDER is the percentage under which a grade is drawn as low. */
export const LOW_UNDER = 60;

/**
 * band is the deck's band of a graded percentage (R9: bands are the web's,
 * never the server's): 80 and above is good, under 60 is low, and anything
 * else is plain, so 79.9 is plain and 59.9 low.
 */
export function band(percent: number): Band {
  if (percent >= GOOD_FROM) return "good";
  if (percent < LOW_UNDER) return "low";
  return "plain";
}
