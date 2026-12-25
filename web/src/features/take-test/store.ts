import { create } from "zustand";
import { useGroupPlaybackStore } from "./groupPlayback";
import { dropDraft, readDraft, writeDraft, type Unsent } from "./draft";
import {
  drain as drainEvents,
  pending as pendingEvents,
  restore as restoreEvents,
} from "@/features/integrity/buffer";
import { abandonSession } from "@/features/integrity/sendHeld";
import { ApiError } from "@/lib/api/errors";
import { releaseSession } from "./heldSession";
import {
  paperTimeSettles,
  reportablePaperTime,
  resetPaperTime,
  settlePaperTime,
} from "./activeTime";
import { keepLate, type LateOutcome } from "./lateAnswers";
import { ALL_WELL, bothFates, isWell, type DraftFate } from "./strandedDraft";
import {
  notReached,
  refusedClock,
  remainingMs,
  serverMoment,
  type PaperClock,
} from "./timeLeft";
import {
  getAttempt,
  recordAudioPlay,
  saveAnswers,
  submitAttempt,
  type Answer,
  type AssignmentMode,
  type AttemptSession,
  type IntegrityPolicy,
  type StudentQuestion,
  type StudentSection,
  type StudentGroup,
} from "./api";

/** Why the paper is no longer writable. Null while the student is working. */
export type LockReason =
  /** Opened elsewhere. This tab lost and the other one is now the attempt (§10.1, E2E 7). */
  | "superseded"
  /**
   * Time is up: the server refused a save, or it cannot be asked and the
   * device's clock says so. The client's job is to submit, not to keep typing.
   */
  | "deadline"
  /** Already submitted or voided; nothing further to do. */
  | "closed";

export type SubmitState = "idle" | "inFlight" | "done";
export type SubmitReason = "manual" | "timer_expired" | "auto_submit";

interface TakeTestState {
  attemptId: string | null;
  studentId: string | null;
  sessionId: string | null;
  // Append-only event access for the pagehide beacon (D-03).
  beaconToken: string;
  /** Already in presentation order; the server shuffled it and it must not move. */
  questions: StudentQuestion[];
  /** In test order; questions never interleave two of them (S-08's rail). */
  sections: StudentSection[];
  groups: StudentGroup[];
  testTitle: string;
  remainingAttempts: number;
  answers: Record<string, Answer>;
  /** Question ids edited since the server last confirmed them. */
  dirty: Set<string>;
  /** When each unsaved answer was last edited here, in milliseconds on the server's clock. */
  typedAt: Record<string, number>;
  /** Questions whose last answer reached the server after the time ran out: kept for the teacher, not counted. */
  lateIds: readonly string[];
  /** Questions whose last answer was never saved, on a paper that takes no more. */
  lostIds: readonly string[];
  /** Questions whose last answer here was unsaved when the student went on with the paper somewhere else. */
  replacedIds: readonly string[];
  audioPlays: Record<string, number>;
  integrity: IntegrityPolicy | null;
  /** The assignment's mode: under `flexible` the deadline is the student's close (F1). */
  mode: AssignmentMode;
  // Questions the student marked to come back to (S-06's "đánh dấu").
  flags: ReadonlySet<string>;
  // Counted away episodes before this sitting, per the server.
  focusLossCount: number;

  deadlineAt: number;
  /** serverTime minus device time at load. See remainingMs. */
  offsetMs: number;

  lock: LockReason | null;
  submitState: SubmitState;
  submitReason: SubmitReason | null;
  /** The deadline's lock is this device's own reckoning, made while the server could not be asked. */
  lockedByClock: boolean;
  /** Per the server's clock, for the screen that follows the submission. */
  submittedAt: string | null;
  flushInFlight: boolean;
  retryDelayMs: number;
  /** When the server last confirmed a save, per its clock. Null until one lands. */
  lastSavedAt: string | null;

  hydrate: (session: AttemptSession) => void;
  setAnswer: (questionId: string, answer: Answer) => void;
  toggleFlag: (questionId: string) => void;
  notePlay: (questionId: string) => void;
  /**
   * Sends what is unsaved. With `report`, a save also goes when only time on
   * the paper is waiting, with no answer and no event (F1).
   */
  flush: (report?: boolean) => Promise<boolean>;
  submit: (reason?: SubmitReason) => Promise<void>;
  /** Names questions whose answer an earlier tab left, and which does not count or may not. */
  noteFate: (fate: DraftFate) => void;
  lockNow: (reason: LockReason) => void;
  reset: (options?: { keepDraft?: boolean }) => void;
}

/** The first retry delay, doubling to RETRY_CEILING_MS. */
const RETRY_BASE_MS = 1_000;
const RETRY_CEILING_MS = 30_000;
let activeFlush: Promise<boolean> | null = null;
let generation = 0;

/** §3's builder debounce, and the same reasoning: fast enough to feel saved. */
export const FLUSH_DEBOUNCE_MS = 1_500;

/**
 * REPORT_EVERY_MS is the longest the engine goes without a save while time on
 * the paper is waiting to be reported (F1).
 */
export const REPORT_EVERY_MS = 60_000;

const initial = {
  attemptId: null,
  studentId: null,
  sessionId: null,
  beaconToken: "",
  questions: [] as StudentQuestion[],
  sections: [] as StudentSection[],
  groups: [] as StudentGroup[],
  testTitle: "",
  remainingAttempts: 0,
  answers: {} as Record<string, Answer>,
  dirty: new Set<string>(),
  typedAt: {} as Record<string, number>,
  lateIds: [] as readonly string[],
  lostIds: [] as readonly string[],
  replacedIds: [] as readonly string[],
  audioPlays: {} as Record<string, number>,
  integrity: null,
  mode: "strict" as AssignmentMode,
  flags: new Set<string>() as ReadonlySet<string>,
  focusLossCount: 0,
  deadlineAt: 0,
  offsetMs: 0,
  lock: null,
  submitState: "idle" as SubmitState,
  submitReason: null as SubmitReason | null,
  lockedByClock: false,
  submittedAt: null as string | null,
  flushInFlight: false,
  retryDelayMs: RETRY_BASE_MS,
  lastSavedAt: null,
};

export const useTakeTestStore = create<TakeTestState>((set, get) => ({
  ...initial,

  // Applies a payload from start, resume or refetch.
  hydrate: (session) => {
    const current = get();
    if (
      current.attemptId !== null &&
      (current.attemptId !== session.attempt.id ||
        current.sessionId !== session.sessionId)
    ) {
      current.reset({ keepDraft: true });
    }
    set((state) => {
      const sameAttempt = state.attemptId === session.attempt.id;
      const recovered = sameAttempt ? NOTHING_UNSENT : adoptDraft(session);
      const dirty = sameAttempt
        ? new Set(state.dirty)
        : new Set(Object.keys(recovered.answers));
      const answers = { ...session.answers, ...recovered.answers };
      for (const questionId of sameAttempt ? state.dirty : []) {
        const local = state.answers[questionId];
        if (local !== undefined) answers[questionId] = local;
      }
      return {
        attemptId: session.attempt.id,
        studentId: session.attempt.studentId,
        dirty,
        typedAt: sameAttempt ? state.typedAt : recovered.typedAt,
        lateIds: sameAttempt ? state.lateIds : [],
        lostIds: sameAttempt ? state.lostIds : [],
        replacedIds: sameAttempt ? state.replacedIds : [],
        sessionId: session.sessionId,
        beaconToken: session.beaconToken,
        questions: session.questions,
        sections: session.sections,
        groups: session.groups ?? [],
        testTitle: session.testTitle,
        remainingAttempts: session.remainingAttempts ?? 0,
        answers,
        audioPlays: session.audioPlays,
        integrity: session.integrity,
        mode: session.mode,
        flags:
          state.attemptId === session.attempt.id
            ? state.flags
            : readFlags(session.attempt.id),
        focusLossCount:
          state.attemptId === session.attempt.id
            ? state.focusLossCount
            : (session.attempt.integrity?.focusLossCount ?? 0),
        deadlineAt: Date.parse(session.attempt.deadlineAt),
        offsetMs: Date.parse(session.serverTime) - Date.now(),
        lock: lockFor(session),
        lockedByClock: false,
      };
    });
    useGroupPlaybackStore
      .getState()
      .hydrate(session, (reason) => get().lockNow(reason));
    if (get().lock === "superseded")
      useGroupPlaybackStore.getState().lockNow("superseded");
    armReport();
  },

  toggleFlag: (questionId) => {
    const { attemptId, flags } = get();
    if (attemptId === null) return;
    const next = new Set(flags);
    if (!next.delete(questionId)) next.add(questionId);
    writeFlags(attemptId, next);
    set({ flags: next });
  },

  setAnswer: (questionId, answer) => {
    if (
      get().lock !== null ||
      get().submitState !== "idle" ||
      get().submitReason === "auto_submit"
    )
      return;
    if (get().attemptId !== null && remainingMs(get()) === 0) {
      // A sleeping device wakes past its deadline with the timer still to come.
      armDeadline();
      return;
    }
    set((state) => {
      const dirty = new Set(state.dirty);
      dirty.add(questionId);
      return {
        answers: { ...state.answers, [questionId]: answer },
        dirty,
        typedAt: { ...state.typedAt, [questionId]: Date.now() + state.offsetMs },
      };
    });
    scheduleFlush();
  },

  // Counts a play the moment it starts, then lets the server correct it. A
  // refusal takes the count back and locks the paper; it is never retried.
  notePlay: (questionId) => {
    const { attemptId, sessionId, audioPlays } = get();
    if (attemptId === null || sessionId === null) return;

    set({
      audioPlays: { ...audioPlays, [questionId]: (audioPlays[questionId] ?? 0) + 1 },
    });
    const epoch = generation;
    recordAudioPlay(attemptId, questionId, sessionId)
      .then((counted) => {
        if (generation !== epoch) return;
        set((state) => ({
          audioPlays: { ...state.audioPlays, [questionId]: counted.plays },
        }));
      })
      .catch((error: unknown) => {
        const lock = lockForError(error);
        if (lock === null || generation !== epoch) return;
        set((state) => ({
          audioPlays: {
            ...state.audioPlays,
            [questionId]: Math.max(0, (state.audioPlays[questionId] ?? 0) - 1),
          },
        }));
        get().lockNow(lock);
      });
  },

  flush: async (report = false) => {
    if (activeFlush !== null) return activeFlush;
    const state = get();
    const { attemptId, sessionId } = state;
    if (attemptId === null || sessionId === null || state.lock !== null) return false;
    const activeMs = reportablePaperTime();
    const settles = paperTimeSettles();
    if (
      state.dirty.size === 0 &&
      pendingEvents().length === 0 &&
      !(report && activeMs > 0)
    )
      return true;
    cancelScheduledFlush();
    const epoch = generation;
    const events = drainEvents(attemptId);
    const { answers } = unsent(state);
    set({ flushInFlight: true });
    const request = (async () => {
      try {
        const saved = await saveAnswers(attemptId, {
          sessionId,
          answers,
          ...(events.length === 0 ? {} : { events }),
          ...(activeMs > 0 ? { activeMs } : {}),
        });
        if (generation !== epoch) return false;
        if (paperTimeSettles() === settles) settlePaperTime(activeMs);
        set((current) => {
          const deadlineAt = serverMoment(saved.deadlineAt);
          return {
            dirty: stillDirty(current, answers),
            flushInFlight: false,
            retryDelayMs: RETRY_BASE_MS,
            offsetMs: Date.parse(saved.serverTime) - Date.now(),
            lastSavedAt: saved.savedAt,
            ...(deadlineAt === null ? {} : { deadlineAt }),
          };
        });
        if (get().dirty.size > 0 || pendingEvents().length > 0) scheduleFlush();
        armReport();
        return true;
      } catch (error) {
        if (generation !== epoch) return false;
        restoreEvents(attemptId, events);
        set((current) => ({
          flushInFlight: false,
          lock: lockForError(error) ?? current.lock,
          retryDelayMs: backedOff(current),
        }));
        if (get().lock === null) {
          // A failed report is retried as a report, so the retry sends the
          // time still waiting and, once it lands, ends the backoff.
          scheduleFlush(get().retryDelayMs, report);
          armReport();
        }
        return false;
      }
    })();
    activeFlush = request;
    try {
      return await request;
    } finally {
      if (activeFlush === request) activeFlush = null;
    }
  },

  submit: async (reason = "manual") => {
    const state = get();
    const { attemptId } = state;
    if (
      attemptId === null ||
      state.submitState !== "idle" ||
      state.lock === "superseded"
    )
      return;
    const epoch = generation;

    set({ submitState: "inFlight", submitReason: reason });
    try {
      const saved = await saveBeforeSubmit(reason, epoch);
      if (generation !== epoch) return;
      if (!saved) {
        set((current) => notHandedIn(current, reason, null));
        return;
      }
      if (!(await flushSharedBeforeSubmit(epoch))) return;
      const settled = await settleLate();
      if (generation !== epoch) return;
      if (!settled) {
        // Not sent yet, open after all, or taken over by another device.
        set((current) => notHandedIn(current, reason, null));
        return;
      }
      const attempt = await submitAttempt(attemptId, { reason });
      if (generation !== epoch) return;
      set((current) => handedIn(current, reason, attempt.submittedAt));
    } catch (error) {
      if (generation !== epoch) return;
      const lock = lockForError(error);
      if (lock === "closed") {
        set((current) => handedIn(current, reason, null));
        return;
      }
      if (notReached(error)) {
        reopen(refusedClock(error));
        set((current) => notHandedIn(current, reason, null));
        return;
      }
      set((current) => ({
        ...notHandedIn(current, reason, lock),
        retryDelayMs: backedOff(current),
      }));
    }
  },

  noteFate: (fate) => {
    if (!isWell(fate)) set((state) => told(state, fate));
  },

  lockNow: (reason) => {
    const lock = get().lock;
    if (reason === "deadline" && (lock === "closed" || lock === "superseded")) return;
    cancelScheduledFlush();
    cancelReport();
    cancelDeadline();
    set({ lock: reason, lockedByClock: false });
    if (reason === "deadline") armDeadline();
  },

  reset: (options) => {
    useGroupPlaybackStore.getState().reset(options?.keepDraft);
    if (options?.keepDraft !== true) dropOwnDraft(get().attemptId);
    ownDraft = null;
    generation += 1;
    activeFlush = null;
    activeLate = null;
    cancelScheduledFlush();
    cancelScheduledLate();
    cancelReport();
    cancelDeadline();
    resetPaperTime();
    set({ ...initial, dirty: new Set<string>(), flags: new Set<string>() });
  },
}));

const NOTHING_UNSENT: Unsent = { answers: {}, typedAt: {} };

function waiting(): number {
  return useTakeTestStore.getState().dirty.size + pendingEvents().length;
}

function unsent(state: TakeTestState): Unsent {
  const answers: Record<string, Answer> = {};
  const typedAt: Record<string, number> = {};
  for (const id of state.dirty) {
    const answer = state.answers[id];
    if (answer === undefined) continue;
    answers[id] = answer;
    if (state.typedAt[id] !== undefined) typedAt[id] = state.typedAt[id];
  }
  return { answers, typedAt };
}

/** stillDirty is what remains unsaved once `sent` is dealt with: an answer edited since is still to go. */
function stillDirty(state: TakeTestState, sent: Record<string, Answer>): Set<string> {
  const dirty = new Set(state.dirty);
  for (const [id, answer] of Object.entries(sent))
    if (state.answers[id] === answer) dirty.delete(id);
  return dirty;
}

function backedOff(state: Pick<TakeTestState, "retryDelayMs">): number {
  return Math.min(state.retryDelayMs * 2, RETRY_CEILING_MS);
}

/** lockAtDeadline is the lock a paper takes when the server cannot be reached: the deadline's, once the time is up here. */
function lockAtDeadline(state: TakeTestState): LockReason | null {
  return remainingMs(state) === 0 ? "deadline" : null;
}

/**
 * notHandedIn is the state after a hand-in that did not go in. One that fails
 * on a paper that goes on is over: only an automatic one, or one at the
 * deadline, is tried again on its own, and a paper that ends later was not
 * handed in here.
 */
function notHandedIn(
  state: TakeTestState,
  reason: SubmitReason,
  refusedBy: LockReason | null,
): Partial<TakeTestState> {
  const lock = refusedBy ?? state.lock ?? lockAtDeadline(state);
  return {
    submitState: "idle",
    lock,
    lockedByClock:
      refusedBy === null &&
      (state.lock === null ? lock === "deadline" : state.lockedByClock),
    submitReason: lock === null && reason !== "auto_submit" ? null : reason,
  };
}

/**
 * handedIn is the state of a paper that is in. One whose last answers were
 * kept as late was closed by its deadline, whoever pressed Submit since, and a
 * paper the timer closed went in at its deadline, however late that was heard.
 */
function handedIn(
  state: TakeTestState,
  asked: SubmitReason,
  submittedAt: string | null | undefined,
): Partial<TakeTestState> {
  const reason = state.lateIds.length > 0 ? "timer_expired" : asked;
  const now = Date.now() + state.offsetMs;
  const at = reason === "timer_expired" ? Math.min(now, state.deadlineAt) : now;
  return {
    submitState: "done",
    lock: "closed",
    submitReason: reason,
    submittedAt: submittedAt ?? new Date(at).toISOString(),
  };
}

/**
 * reopen lets the student write again on a paper whose time is not up: its
 * deadline was moved later while this tab was offline, or the device's clock
 * was set forward since the server was last heard. The time left is measured on
 * the server's clock from here, and no answer was typed later than now.
 */
function reopen({ deadlineAt, serverTime }: PaperClock): void {
  useTakeTestStore.setState((state) => ({
    lock: state.lock === "deadline" ? null : state.lock,
    lockedByClock: false,
    submitReason: state.submitReason === "auto_submit" ? "auto_submit" : null,
    deadlineAt: deadlineAt ?? state.deadlineAt,
    ...(serverTime !== null && {
      offsetMs: serverTime - Date.now(),
      typedAt: Object.fromEntries(
        Object.entries(state.typedAt).map(([id, at]) => [id, Math.min(at, serverTime)]),
      ),
    }),
  }));
  const state = useTakeTestStore.getState();
  if (state.lock !== null) return;
  useGroupPlaybackStore.getState().reopen();
  armReport();
  if (state.dirty.size > 0) scheduleFlush();
}

let activeLate: Promise<boolean> | null = null;

/**
 * settleLate hands over the answers still unsaved on a paper whose time is up
 * or that has ended, to be kept apart from the ones that count. It resolves to
 * true once nothing waits, and to false when the server could not be asked, or
 * said that the paper is still open and the answers are to be saved as usual.
 */
async function settleLate(): Promise<boolean> {
  if (activeLate !== null) return activeLate;
  const request = sendLate();
  activeLate = request;
  try {
    return await request;
  } finally {
    if (activeLate === request) activeLate = null;
  }
}

async function sendLate(): Promise<boolean> {
  const state = useTakeTestStore.getState();
  const { attemptId, sessionId, lock } = state;
  if (
    attemptId === null ||
    sessionId === null ||
    state.dirty.size === 0 ||
    (lock !== "deadline" && lock !== "closed")
  )
    return true;
  cancelScheduledLate();
  const epoch = generation;
  const missed = unsent(state);
  let outcome: LateOutcome;
  try {
    outcome = await keepLate(attemptId, sessionId, missed);
  } catch {
    if (generation !== epoch) return false;
    useTakeTestStore.setState((current) => ({ retryDelayMs: backedOff(current) }));
    if (sendsAlone(useTakeTestStore.getState())) scheduleLate();
    return false;
  }
  if (generation !== epoch) return false;
  switch (outcome.kind) {
    case "open":
      reopen(outcome.clock);
      return false;
    case "superseded":
      useTakeTestStore.getState().lockNow("superseded");
      return false;
    case "kept":
      settle(missed, { ...ALL_WELL, late: outcome.questionIds, lost: outcome.lostIds });
      return true;
    case "refused":
      settle(missed, { ...ALL_WELL, lost: outcome.lostIds });
      return true;
  }
}

/**
 * sendsAlone says whether late answers go on their own rather than with the
 * hand-in that the deadline brings: the paper has ended, or the server says the
 * time is up while this device's clock, set back since, still has some left.
 */
function sendsAlone(state: TakeTestState): boolean {
  return (
    state.lock === "closed" || (state.lock === "deadline" && remainingMs(state) > 0)
  );
}

/** settle takes answers off what is unsaved once it is known what becomes of them. */
function settle(missed: Unsent, fate: DraftFate): void {
  useTakeTestStore.setState((state) => ({
    dirty: stillDirty(state, missed.answers),
    ...told(state, fate),
    retryDelayMs: RETRY_BASE_MS,
  }));
}

/** told is what the paper says became of its answers once `fate` is added to it. */
function told(
  state: TakeTestState,
  fate: DraftFate,
): Pick<TakeTestState, "lateIds" | "lostIds" | "replacedIds"> {
  const { late, lost, replaced } = bothFates(
    { late: state.lateIds, lost: state.lostIds, replaced: state.replacedIds },
    fate,
  );
  return {
    lateIds: [...new Set(late)],
    lostIds: [...new Set(lost)],
    replacedIds: [...new Set(replaced)],
  };
}

/**
 * The next try at handing over late answers with no hand-in to carry them. A
 * hand-in that was under way goes on with them; one that ended without this tab
 * only leaves its answers.
 */
let pendingLate: ReturnType<typeof setTimeout> | undefined;

function scheduleLate(delayMs = useTakeTestStore.getState().retryDelayMs) {
  cancelScheduledLate();
  pendingLate = setTimeout(() => {
    pendingLate = undefined;
    const { submit, submitReason } = useTakeTestStore.getState();
    void (submitReason === null ? settleLate() : submit(submitReason));
  }, delayMs);
}

function cancelScheduledLate() {
  if (pendingLate !== undefined) {
    clearTimeout(pendingLate);
    pendingLate = undefined;
  }
}

/**
 * reconnected sends what waits as soon as the device is back online, rather
 * than when the next retry comes due.
 */
export function reconnected(): void {
  const { attemptId, dirty, lock, submitState } = useTakeTestStore.getState();
  if (attemptId === null || submitState !== "idle") return;
  if (lock === null) {
    if (dirty.size > 0) scheduleFlush(0);
    return;
  }
  useTakeTestStore.setState({ retryDelayMs: RETRY_BASE_MS });
  if (dirty.size > 0 && sendsAlone(useTakeTestStore.getState())) scheduleLate(0);
  armDeadline();
}

/** The deadline, armed as a single timeout rather than polled. */
let deadlineTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * The longest single wait for the deadline, re-measured on the clock after
 * each. A timeout stands still while the device sleeps, so one long wait would
 * end that much after the deadline; and a flexible paper's can be weeks away,
 * where a timeout above 2^31-1 ms fires at once.
 */
export const DEADLINE_STEP_MS = 30_000;

export function armDeadline() {
  trustClockAgain();
  cancelDeadline();
  const state = useTakeTestStore.getState();
  if (
    state.attemptId === null ||
    (state.lock !== null && state.lock !== "deadline") ||
    state.submitState !== "idle"
  )
    return;
  const wait = Math.max(
    remainingMs(state),
    state.submitReason === null || state.submitReason === "manual"
      ? 0
      : state.retryDelayMs,
  );
  deadlineTimer = setTimeout(
    () => {
      deadlineTimer = undefined;
      if (wait > DEADLINE_STEP_MS) {
        armDeadline();
        return;
      }
      void useTakeTestStore
        .getState()
        .submit(state.submitReason === "auto_submit" ? "auto_submit" : "timer_expired");
    },
    Math.min(wait, DEADLINE_STEP_MS),
  );
}

/**
 * trustClockAgain lifts a lock this device set by its own clock once that clock
 * says there is time left: it was set forward meanwhile and has been put right.
 * If it is wrong now, the server refuses the next save.
 */
function trustClockAgain() {
  const state = useTakeTestStore.getState();
  if (state.lock === "deadline" && state.lockedByClock && remainingMs(state) > 0)
    reopen({ deadlineAt: null, serverTime: Date.now() + state.offsetMs });
}

export function cancelDeadline() {
  if (deadlineTimer !== undefined) {
    clearTimeout(deadlineTimer);
    deadlineTimer = undefined;
  }
}

useTakeTestStore.subscribe((state, previous) => {
  if (state.lock !== previous.lock) onLock(state);
  if (
    state.attemptId !== null &&
    state.studentId !== null &&
    (state.answers !== previous.answers ||
      state.dirty !== previous.dirty ||
      state.lock !== previous.lock ||
      state.deadlineAt !== previous.deadlineAt)
  ) {
    persistPending(state);
    if (state.attemptId !== previous.attemptId && state.dirty.size > 0) scheduleFlush();
  }
  if (
    state.attemptId !== null &&
    state.attemptId === previous.attemptId &&
    state.deadlineAt !== previous.deadlineAt
  )
    useGroupPlaybackStore.getState().adoptDeadline(state.deadlineAt);
  if (
    state.deadlineAt !== previous.deadlineAt ||
    state.offsetMs !== previous.offsetMs ||
    (state.submitState === "idle" && previous.submitState === "inFlight")
  ) {
    armDeadline();
  }
});

/**
 * onLock does what a lock ends. A paper that has ended, or went on elsewhere,
 * takes no more saves, so the events still held go out on their own: those of a
 * tab that was offline until after the deadline would otherwise be lost. What
 * was typed on a paper that went on elsewhere stays on the page, where the
 * student can compare it, and is named as left behind.
 */
function onLock(state: TakeTestState): void {
  if (state.lock === null) return;
  useGroupPlaybackStore.getState().lockNow(state.lock);
  const over = state.lock === "closed" || state.lock === "superseded";
  if (over) cancelDeadline();
  if (state.attemptId === null) return;
  if (state.lock === "closed") releaseSession(state.attemptId);
  if (over && state.sessionId !== null)
    void abandonSession(state.attemptId, state.sessionId);
  if (state.submitState === "idle" && state.dirty.size > 0 && sendsAlone(state))
    scheduleLate(0);
  if (state.lock === "superseded" && state.dirty.size > 0)
    useTakeTestStore
      .getState()
      .noteFate({ ...ALL_WELL, replaced: Object.keys(unsent(state).answers) });
}

const FLAGS_PREFIX = "quizzivy.flags.";

function readFlags(attemptId: string): ReadonlySet<string> {
  try {
    const raw = sessionStorage.getItem(FLAGS_PREFIX + attemptId);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return new Set(
      Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [],
    );
  } catch {
    return new Set();
  }
}

function writeFlags(attemptId: string, flags: ReadonlySet<string>): void {
  try {
    sessionStorage.setItem(FLAGS_PREFIX + attemptId, JSON.stringify([...flags]));
  } catch {
    // In memory only, like the event buffer: worse on a reload, no reason to stop.
  }
}

/**
 * One pending flush at a time, rescheduled by whichever came last.
 *
 * Module-level rather than in the store because it is a handle to a timer, not
 * state anything renders -- and because two components mounting the same
 * attempt must share it, or a second copy would double every request.
 */
let pendingFlush: ReturnType<typeof setTimeout> | undefined;

export function scheduleFlush(delayMs: number = FLUSH_DEBOUNCE_MS, report = false) {
  cancelScheduledFlush();
  pendingFlush = setTimeout(() => {
    pendingFlush = undefined;
    void useTakeTestStore.getState().flush(report);
  }, delayMs);
}

export function cancelScheduledFlush() {
  if (pendingFlush !== undefined) {
    clearTimeout(pendingFlush);
    pendingFlush = undefined;
  }
}

/**
 * The report timer: REPORT_EVERY_MS after the paper loads and after each
 * acknowledged save, a save goes with the time on the paper when some has
 * accrued and nothing else is on its way; otherwise it waits another round,
 * a hand-in on its way included. A locked paper has nothing to report to.
 */
let pendingReport: ReturnType<typeof setTimeout> | undefined;

function armReport() {
  cancelReport();
  pendingReport = setTimeout(() => {
    pendingReport = undefined;
    const state = useTakeTestStore.getState();
    if (state.attemptId === null || state.lock !== null) return;
    // A hand-in on its way may be refused and the paper go on, so the minute
    // waits another round rather than ending with it.
    if (
      state.submitState !== "idle" ||
      activeFlush !== null ||
      pendingFlush !== undefined ||
      state.flushInFlight ||
      reportablePaperTime() === 0
    ) {
      armReport();
      return;
    }
    void state.flush(true);
  }, REPORT_EVERY_MS);
}

function cancelReport() {
  if (pendingReport !== undefined) {
    clearTimeout(pendingReport);
    pendingReport = undefined;
  }
}

/**
 * An attempt that arrives already finished is read-only from the first render,
 * and so is one in progress whose payload says this tab's session was superseded.
 */
function lockFor(session: AttemptSession): LockReason | null {
  if (session.attempt.status !== "in_progress") return "closed";
  return session.superseded === true ? "superseded" : null;
}

function lockForError(error: unknown): LockReason | null {
  if (!(error instanceof ApiError)) return null;
  switch (error.code) {
    case "SESSION_SUPERSEDED":
      return "superseded";
    case "DEADLINE_PASSED":
      return "deadline";
    case "ATTEMPT_CLOSED":
      return "closed";
    default:
      return null;
  }
}

/** Non-reactive reads, for the timer and the pagehide flush. */
export const takeTestStore = {
  getState: () => useTakeTestStore.getState(),
  flush: () => useTakeTestStore.getState().flush(),
};

export { getAttempt, remainingMs };

/**
 * The draft this tab wrote last, or took over when the paper loaded, as text.
 * Another tab of the browser may hold the same session with answers of its own
 * still to be sent, so a tab removes no draft but this one.
 */
let ownDraft: string | null = null;

function adoptDraft(session: AttemptSession): Unsent {
  if (session.attempt.status !== "in_progress" || session.superseded === true)
    return NOTHING_UNSENT;
  const draft = readDraft(
    session.attempt.id,
    session.attempt.studentId,
    session.sessionId,
  );
  ownDraft = draft?.raw ?? null;
  return draft ?? NOTHING_UNSENT;
}

function dropOwnDraft(attemptId: string | null): void {
  if (attemptId !== null && ownDraft !== null) dropDraft(attemptId, ownDraft);
  ownDraft = null;
}

/**
 * persistPending keeps the unsaved answers in this browser until the server
 * has them, a paper that ended included: they are still to be handed over as
 * late.
 */
function persistPending(state: TakeTestState) {
  if (state.attemptId === null || state.studentId === null || state.sessionId === null)
    return;
  if (state.lock === "superseded" || state.dirty.size === 0) {
    dropOwnDraft(state.attemptId);
    return;
  }
  ownDraft = writeDraft(state.attemptId, {
    studentId: state.studentId,
    sessionId: state.sessionId,
    deadlineAt: state.deadlineAt,
    ...unsent(state),
    offsetMs: state.offsetMs,
  });
}

/**
 * saveBeforeSubmit saves what a hand-in must carry, and resolves to whether it
 * may go on: not when another device has the paper, nor while an answer, or an
 * event an automatic hand-in rests on, is still to be saved. A paper that
 * locked on the way goes on, for its hand-in to say how it ended. A manual
 * hand-in reports the time on the paper first; at the deadline the server
 * would refuse that save, so the timer goes straight on.
 */
async function saveBeforeSubmit(reason: SubmitReason, epoch: number): Promise<boolean> {
  const { flush } = useTakeTestStore.getState();
  let saved = await flush(reason === "manual");
  let left = Infinity;
  while (saved && generation === epoch && waiting() > 0 && waiting() < left) {
    left = waiting();
    saved = await flush();
  }
  const { lock, dirty } = useTakeTestStore.getState();
  if (lock !== null) return lock !== "superseded";
  return (
    saved ||
    (dirty.size === 0 && (reason !== "auto_submit" || pendingEvents().length === 0))
  );
}

async function flushSharedBeforeSubmit(epoch: number): Promise<boolean> {
  await useGroupPlaybackStore.getState().flush();
  if (generation !== epoch) return false;
  if (useTakeTestStore.getState().lock === "superseded") {
    useTakeTestStore.setState({ submitState: "idle" });
    return false;
  }
  return true;
}
