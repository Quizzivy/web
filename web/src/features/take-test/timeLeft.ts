import { ApiError } from "@/lib/api/errors";
import type { LockReason } from "./store";

/**
 * remainingMs is the time left until `deadlineAt` on the SERVER's clock: the
 * device's time corrected by `offsetMs`, never Date.now() alone, and never
 * below zero.
 */
export function remainingMs(state: { deadlineAt: number; offsetMs: number }): number {
  return Math.max(0, state.deadlineAt - (Date.now() + state.offsetMs));
}

/** serverNow is the moment on the server's clock: the device's time corrected by `offsetMs`. */
export function serverNow(offsetMs: number): Date {
  return new Date(Date.now() + offsetMs);
}

/**
 * timeLeft is the time the student still has, in milliseconds on the server's
 * clock: zero once the server has refused a save because the time is up,
 * whatever this device's own deadline says.
 */
export function timeLeft(state: {
  deadlineAt: number;
  offsetMs: number;
  lock: LockReason | null;
}): number {
  return state.lock === "deadline" ? 0 : remainingMs(state);
}

/** serverMoment reads a time the server wrote, in milliseconds, or null when it is not one. */
export function serverMoment(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const at = Date.parse(value);
  return Number.isFinite(at) ? at : null;
}

/** notReached says the server refused because the attempt's deadline, moved later meanwhile, is still ahead. */
export function notReached(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === "DEADLINE_NOT_REACHED";
}

/** PaperClock is a paper's deadline and the server's clock, in milliseconds; null for one the server did not say. */
export type PaperClock = Readonly<{
  deadlineAt: number | null;
  serverTime: number | null;
}>;

/** refusedClock is what a `DEADLINE_NOT_REACHED` refusal says of the time there still is. */
export function refusedClock(error: ApiError): PaperClock {
  return {
    deadlineAt: serverMoment(error.details?.["deadlineAt"]),
    serverTime: serverMoment(error.details?.["serverTime"]),
  };
}
