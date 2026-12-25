import type { TFunction } from "i18next";
import {
  BookOpen,
  CalendarClock,
  CircleAlert,
  CircleCheck,
  CircleX,
  ClipboardList,
  Clock,
  FileCheck,
  Flag,
  FileText,
  FolderInput,
  Hand,
  Layers,
  LayoutDashboard,
  MessageSquare,
  RotateCcw,
  Sparkles,
  SquarePen,
  Trash2,
  UserMinus,
  UserPlus,
  UserRoundCog,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { ADMIN_PATHS } from "@/app/adminPaths";
import { isoWeekOf } from "@/features/calendar/week";
import { FLAGGED } from "@/features/integrity/tones";
import { coursePath, sessionPath } from "@/features/learn/paths";
import { threadPath } from "@/features/messages/api";
import { studentThreadPath } from "@/features/messages/studentApi";
import { formatDateTime } from "@/lib/i18n/datetime";
import type { Locale } from "@/lib/i18n";
import type {
  Notification,
  NotificationEvent,
  NotificationKind,
  NotificationParams,
  NotificationTarget,
} from "./api";
import { hasCount, hasMoment, hasText, literalSentence } from "./sentence";
import { sessionSentence } from "./sessionChanges";

/** NotificationTone names the semantic soft and ink colours a reader draws. */
export type NotificationTone = "neutral" | "info" | "success" | "warning" | "danger";
/** NotificationView supplies plain text, a look and a safe optional local destination. */
export type NotificationView = Readonly<{
  icon: LucideIcon;
  tone: NotificationTone;
  text: string;
  to: string | null;
}>;
/** KIND_LOOK is the exhaustive shared look per kind, with submitted papers awaiting grading as its default. */
export const KIND_LOOK: Record<
  NotificationKind,
  Readonly<{ icon: LucideIcon; tone: NotificationTone }>
> = {
  "attempt.submitted": { icon: SquarePen, tone: "warning" },
  "attempt.flagged": { icon: Flag, tone: FLAGGED.tone },
  "attempt.late_answers": { icon: Clock, tone: "warning" },
  "assignment.closing": { icon: Clock, tone: "warning" },
  "class.joined": { icon: UserPlus, tone: "neutral" },
  "assignment.opened": { icon: ClipboardList, tone: "info" },
  "assignment.due_soon": { icon: Clock, tone: "warning" },
  "assignment.extended": { icon: Clock, tone: "info" },
  "assignment.rescheduled": { icon: CalendarClock, tone: "info" },
  "assignment.reopened": { icon: RotateCcw, tone: "info" },
  "assignment.deleted": { icon: Trash2, tone: "neutral" },
  "assignment.missed": { icon: CircleAlert, tone: "warning" },
  "attempt.extended": { icon: Clock, tone: "info" },
  "attempt.reset": { icon: RotateCcw, tone: "info" },
  "attempt.voided": { icon: CircleX, tone: "warning" },
  "result.ready": { icon: CircleCheck, tone: "success" },
  "result.changed": { icon: SquarePen, tone: "info" },
  "course.assigned": { icon: BookOpen, tone: "info" },
  "class.enrolled": { icon: UserPlus, tone: "neutral" },
  "class.removed": { icon: UserMinus, tone: "neutral" },
  "session.changed": { icon: CalendarClock, tone: "warning" },
  "session.changed_by_colleague": { icon: CalendarClock, tone: "info" },
  "ai.allowance_warning": { icon: Sparkles, tone: "warning" },
  "ai.credit_request": { icon: Hand, tone: "warning" },
  "ai.credit_request.decided": { icon: Sparkles, tone: "info" },
  "content.transferred": { icon: FolderInput, tone: "info" },
  "class.teacher_changed": { icon: UserRoundCog, tone: "info" },
  "content.shared": { icon: UsersRound, tone: "info" },
  "test.published_by_collaborator": { icon: FileText, tone: "info" },
  "message.received": { icon: MessageSquare, tone: "info" },
  "message.from_teacher": { icon: MessageSquare, tone: "neutral" },
  "summary.weekly": { icon: LayoutDashboard, tone: "neutral" },
  "practice.reminder": { icon: Layers, tone: "info" },
};
/**
 * TEACHER_EVENTS lists the teacher's switches in the deck's order (Settings
 * › Notifications): A student submits, An attempt is flagged, New message,
 * An assignment is about to close, Weekly summary; and before the summary,
 * Work with colleagues, which the deck does not draw (T-V11.5).
 */
export const TEACHER_EVENTS = [
  "attempt.submitted",
  "attempt.flagged",
  "message.received",
  "assignment.closing",
  "content.shared",
  "summary.weekly",
] as const satisfies readonly NotificationEvent[];
/**
 * STUDENT_EVENTS lists the student's switches in the deck's order: Test due
 * soon, Result ready, Messages from teachers, Daily practice reminder; and
 * two the deck does not draw (T-V11.4, T-V11.5): New tests and changes, before
 * the reminder of the same tests, and Class sessions, before the messages.
 * `message.received` is both lists' (the contract's "New message" for a
 * teacher, "Messages from teachers" for a student).
 */
export const STUDENT_EVENTS = [
  "assignment.opened",
  "assignment.due_soon",
  "result.ready",
  "session.changed",
  "message.received",
  "practice.reminder",
] as const satisfies readonly NotificationEvent[];

const teacherKinds = new Set<NotificationKind>([
  "attempt.submitted",
  "attempt.flagged",
  "attempt.late_answers",
  "assignment.closing",
  "class.joined",
  "session.changed_by_colleague",
  "ai.allowance_warning",
  "ai.credit_request",
  "ai.credit_request.decided",
  "content.transferred",
  "class.teacher_changed",
  "content.shared",
  "test.published_by_collaborator",
  "message.received",
  "summary.weekly",
]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function idPath(prefix: string, id: string | undefined, suffix = "") {
  return id && uuid.test(id) ? `${prefix}/${id}${suffix}` : null;
}

const localDate = /^\d{4}-\d{2}-\d{2}$/;
function dayPath(date: string | undefined, path: (day: string) => string) {
  return date !== undefined && localDate.test(date) ? path(date) : null;
}

/** audienceOf names the console that reads a supported kind. */
export function audienceOf(kind: NotificationKind): "teacher" | "student" {
  return teacherKinds.has(kind) ? "teacher" : "student";
}

/** notificationPath resolves only known local routes with the contract's UUID identifiers. */
export function notificationPath(target: NotificationTarget | null): string | null {
  if (!target) return null;
  switch (target.route) {
    case "assignment":
      return idPath("/teacher/assignments", target.assignmentId);
    case "attempt":
      return idPath("/teacher/attempts", target.attemptId);
    case "grading":
      return "/teacher/grading";
    case "class":
      return idPath("/teacher/classes", target.classId);
    case "classes":
      return "/teacher/classes";
    case "calendar":
      return dayPath(target.date, (day) => `/teacher/calendar?week=${isoWeekOf(day)}`);
    case "result":
      return idPath("/attempts", target.attemptId, "/result");
    case "studentAssignment":
      return idPath("/assignments", target.assignmentId);
    case "studentClasses":
      return "/classes";
    case "studentWeek":
      return dayPath(target.date, (day) => `/week?start=${day}`);
    case "sharedWithMe":
      return "/teacher/shared-with-me";
    case "test":
      return idPath("/teacher/tests", target.testId);
    case "dashboard":
      return "/teacher";
    case "course":
      return target.courseId !== undefined && uuid.test(target.courseId)
        ? coursePath(target.courseId)
        : null;
    case "flashcards":
      return sessionPath();
    case "aiUsage":
      return "/teacher/settings/ai";
    case "aiCredits":
      return ADMIN_PATHS.ai;
    case "messages":
      return messagesPath(target);
    case "studentMessages":
      return studentMessagesPath(target);
    default:
      return null;
  }
}

/**
 * messagesPath is the staff thread a target names: with a student, with a
 * colleague (F2's `colleagueId`), or Messages when it names neither.
 */
function messagesPath(target: NotificationTarget) {
  const { studentId, colleagueId } = target;
  if (colleagueId !== undefined)
    return uuid.test(colleagueId)
      ? threadPath({ kind: "colleague", id: colleagueId })
      : null;
  if (studentId === undefined) return "/teacher/messages";
  return uuid.test(studentId) ? threadPath({ kind: "direct", id: studentId }) : null;
}

/** studentMessagesPath is the student's thread a target names: a class's channel, a teacher's direct thread, or Messages. */
function studentMessagesPath(target: NotificationTarget) {
  const { classId, teacherId } = target;
  if (classId !== undefined)
    return uuid.test(classId)
      ? studentThreadPath({ kind: "class", id: classId })
      : null;
  if (teacherId !== undefined)
    return uuid.test(teacherId)
      ? studentThreadPath({ kind: "direct", id: teacherId })
      : null;
  return "/messages";
}

function timedSentence(
  key: string,
  params: NotificationParams,
  t: TFunction,
  locale: Locale,
) {
  if (!hasText(params.title) || !hasMoment(params.closesAt)) return null;
  return literalSentence(
    key,
    { title: params.title, when: formatDateTime(params.closesAt, locale) },
    t,
  );
}
/** byTeacher words what a teacher did to a student's test: `teacherName`, `title` and, with `at`, when it closes. */
function byTeacher(key: string, p: NotificationParams, t: TFunction, at?: Locale) {
  if (!hasText(p.teacherName) || !hasText(p.title)) return null;
  const named = { teacherName: p.teacherName, title: p.title };
  if (at === undefined) return literalSentence(key, named, t);
  if (!hasMoment(p.closesAt)) return null;
  return literalSentence(key, { ...named, when: formatDateTime(p.closesAt, at) }, t);
}
function points(value: number, locale: Locale) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}
function credits(value: number, locale: Locale) {
  return new Intl.NumberFormat(locale).format(value);
}
function sharedKey(kind: NotificationParams["contentKind"]) {
  switch (kind) {
    case "test":
      return "notifications.kind.sharedTest";
    case "question_set":
      return "notifications.kind.sharedSet";
    case "word_list":
      return "notifications.kind.sharedList";
    case "course":
      return "notifications.kind.sharedCourse";
    default:
      return null;
  }
}
/** Sentence words one kind; `writtenAt` is when the notice was written, for a time that may have passed by then. */
type Sentence = (
  params: NotificationParams,
  t: TFunction,
  locale: Locale,
  writtenAt: string,
) => string | null;
const sentences: Record<NotificationKind, Sentence> = {
  "attempt.submitted": (p, t) => {
    if (!hasText(p.title) || !hasCount(p.toGrade)) return null;
    if (p.toGrade > 0)
      return literalSentence(
        "notifications.kind.toGrade",
        { title: p.title, count: p.toGrade },
        t,
      );
    return hasCount(p.count)
      ? literalSentence(
          "notifications.kind.submitted",
          { title: p.title, count: p.count },
          t,
        )
      : null;
  },
  // Under a flexible assignment the server writes the item again with the new
  // `focusLost` (F1): it reads that count each time, in the same look.
  "attempt.flagged": (p, t) =>
    hasText(p.studentName) && hasCount(p.focusLost)
      ? literalSentence(
          "notifications.kind.flagged",
          {
            studentName: p.studentName,
            count: p.focusLost,
          },
          t,
        )
      : null,
  "attempt.late_answers": (p, t) =>
    hasText(p.studentName) && hasText(p.title) && hasCount(p.count)
      ? literalSentence(
          "notifications.kind.lateAnswers",
          { studentName: p.studentName, title: p.title, count: p.count },
          t,
        )
      : null,
  "assignment.closing": (p, t) =>
    hasText(p.title) && hasCount(p.notSubmitted)
      ? literalSentence(
          "notifications.kind.closing",
          { title: p.title, count: p.notSubmitted },
          t,
        )
      : null,
  "class.joined": (p, t) =>
    hasText(p.studentName) && hasText(p.className)
      ? literalSentence(
          "notifications.kind.joined",
          {
            studentName: p.studentName,
            className: p.className,
          },
          t,
        )
      : null,
  "assignment.opened": (p, t, locale) =>
    timedSentence("notifications.kind.opened", p, t, locale),
  "assignment.due_soon": (p, t, locale) =>
    timedSentence("notifications.kind.dueSoon", p, t, locale),
  "assignment.extended": (p, t, locale) =>
    hasText(p.teacherName)
      ? byTeacher("notifications.kind.extendedBy", p, t, locale)
      : timedSentence("notifications.kind.extended", p, t, locale),
  "assignment.rescheduled": (p, t, locale, writtenAt) => {
    if (
      !hasText(p.teacherName) ||
      !hasText(p.title) ||
      !hasMoment(p.opensAt) ||
      !hasMoment(p.closesAt)
    )
      return null;
    const named = {
      teacherName: p.teacherName,
      title: p.title,
      when: formatDateTime(p.closesAt, locale),
    };
    return Date.parse(p.opensAt) > Date.parse(writtenAt)
      ? literalSentence(
          "notifications.kind.rescheduled",
          { ...named, opens: formatDateTime(p.opensAt, locale) },
          t,
        )
      : literalSentence("notifications.kind.rescheduledOpen", named, t);
  },
  "assignment.reopened": (p, t, locale) =>
    byTeacher("notifications.kind.reopened", p, t, locale),
  "assignment.deleted": (p, t) => byTeacher("notifications.kind.deleted", p, t),
  "assignment.missed": (p, t) => byTeacher("notifications.kind.missed", p, t),
  "attempt.extended": (p, t) =>
    hasText(p.teacherName) && hasText(p.title) && hasCount(p.minutes)
      ? literalSentence(
          "notifications.kind.moreTime",
          { teacherName: p.teacherName, title: p.title, count: p.minutes },
          t,
        )
      : null,
  "attempt.reset": (p, t) => byTeacher("notifications.kind.reset", p, t),
  "attempt.voided": (p, t) => byTeacher("notifications.kind.voided", p, t),
  "result.ready": (p, t) =>
    hasText(p.title)
      ? literalSentence("notifications.kind.resultReady", { title: p.title }, t)
      : null,
  "result.changed": (p, t, locale) =>
    hasText(p.teacherName) &&
    hasText(p.title) &&
    typeof p.previousScore === "number" &&
    typeof p.score === "number" &&
    typeof p.maxScore === "number"
      ? literalSentence(
          "notifications.kind.resultChanged",
          {
            teacherName: p.teacherName,
            title: p.title,
            before: `${points(p.previousScore, locale)}/${points(p.maxScore, locale)}`,
            after: `${points(p.score, locale)}/${points(p.maxScore, locale)}`,
          },
          t,
        )
      : null,
  "course.assigned": (p, t) =>
    hasText(p.teacherName) && hasText(p.name) && hasText(p.className)
      ? literalSentence(
          "notifications.kind.courseAssigned",
          { teacherName: p.teacherName, name: p.name, className: p.className },
          t,
        )
      : null,
  "class.enrolled": (p, t) => inClass("notifications.kind.enrolled", p, t),
  "class.removed": (p, t) => inClass("notifications.kind.removed", p, t),
  "session.changed": sessionSentence,
  "session.changed_by_colleague": sessionSentence,
  "ai.allowance_warning": (p, t, locale) =>
    hasCount(p.used) && hasCount(p.allowance)
      ? literalSentence(
          "notifications.kind.aiWarning",
          { used: credits(p.used, locale), allowance: credits(p.allowance, locale) },
          t,
        )
      : null,
  "ai.credit_request": (p, t, locale) =>
    hasText(p.teacherName) && hasCount(p.credits)
      ? literalSentence(
          "notifications.kind.aiRequest",
          { teacherName: p.teacherName, credits: credits(p.credits, locale) },
          t,
        )
      : null,
  "ai.credit_request.decided": (p, t, locale) => {
    if (
      !hasCount(p.credits) ||
      (p.decision !== "approved" && p.decision !== "declined")
    )
      return null;
    const key =
      p.decision === "approved"
        ? "notifications.kind.aiApproved"
        : "notifications.kind.aiDeclined";
    return literalSentence(key, { credits: credits(p.credits, locale) }, t);
  },
  "content.transferred": (p, t) =>
    hasText(p.teacherName) && hasCount(p.count)
      ? literalSentence(
          "notifications.kind.transferred",
          { teacherName: p.teacherName, count: p.count },
          t,
        )
      : null,
  "class.teacher_changed": (p, t) => {
    if (!hasText(p.className)) return null;
    if (p.teacherName === undefined)
      return literalSentence(
        "notifications.kind.teacherReceived",
        { className: p.className },
        t,
      );
    return hasText(p.teacherName)
      ? literalSentence(
          "notifications.kind.teacherChanged",
          { className: p.className, teacherName: p.teacherName },
          t,
        )
      : null;
  },
  "content.shared": (p, t) => {
    if (!hasText(p.sharerName) || !hasText(p.name)) return null;
    const key = sharedKey(p.contentKind);
    return key === null
      ? null
      : literalSentence(key, { sharerName: p.sharerName, name: p.name }, t);
  },
  "test.published_by_collaborator": (p, t) =>
    hasText(p.editorName) && hasText(p.title) && hasCount(p.version) && p.version > 0
      ? literalSentence(
          "notifications.kind.coPublished",
          { editorName: p.editorName, title: p.title, version: p.version },
          t,
        )
      : null,
  "message.received": (p, t) => messageSentence(p, t),
  "message.from_teacher": (p, t) => messageSentence(p, t),
  "summary.weekly": (p, t) =>
    hasCount(p.count) && hasCount(p.toGrade) && hasCount(p.flagged)
      ? literalSentence(
          "notifications.kind.weekly",
          { count: p.count, toGrade: p.toGrade, flagged: p.flagged },
          t,
        )
      : null,
  "practice.reminder": (p, t) => practiceSentence(p, t),
};

function inClass(key: string, p: NotificationParams, t: TFunction) {
  return hasText(p.teacherName) && hasText(p.className)
    ? literalSentence(key, { teacherName: p.teacherName, className: p.className }, t)
    : null;
}

/** practiceSentence words the evening's reminder: the words due, the course units that opened that day, or both. */
function practiceSentence(p: NotificationParams, t: TFunction) {
  if (!hasCount(p.count)) return null;
  const words =
    p.count > 0
      ? literalSentence("notifications.kind.practice", { count: p.count }, t)
      : null;
  if (!hasCount(p.unitCount) || p.unitCount === 0 || !hasText(p.unitName)) return words;
  const units =
    p.unitCount > 1
      ? literalSentence(
          "notifications.kind.unitsOpened",
          { count: p.unitCount, unitName: p.unitName },
          t,
        )
      : literalSentence("notifications.kind.unitOpened", { unitName: p.unitName }, t);
  return words === null ? units : `${words} · ${units}`;
}

/**
 * messageSentence words a message item: the sender and the newest message's
 * excerpt, as the Student deck's bell draws one (`Giàu Bùi: "…"`), with the
 * count in front only when more than one is new. The excerpt lives only in
 * the reader's own bell. A class's channel (a student's
 * `message.from_teacher` with `className`) is a class announcement and names
 * the class.
 */
function messageSentence(p: NotificationParams, t: TFunction) {
  if (!hasText(p.senderName) || !hasText(p.excerpt) || !hasCount(p.count)) return null;
  if (p.count === 0) return null;
  const many = p.count > 1;
  const values = many
    ? { senderName: p.senderName, excerpt: p.excerpt, count: p.count }
    : { senderName: p.senderName, excerpt: p.excerpt };
  if (p.className === undefined) {
    const key = many ? "notifications.kind.messageMany" : "notifications.kind.message";
    return literalSentence(key, values, t);
  }
  if (!hasText(p.className)) return null;
  const key = many
    ? "notifications.kind.classMessageMany"
    : "notifications.kind.classMessage";
  return literalSentence(key, { ...values, className: p.className }, t);
}

/** known refuses a kind the contract does not list (a later release's, or `__proto__`). */
function known(kind: string): kind is NotificationKind {
  return Object.hasOwn(KIND_LOOK, kind);
}

/** describeNotification returns a complete localised row or null for an unknown kind or missing sentence input, preserving grading fallback for readers who cannot grade. */
export function describeNotification(
  notification: Notification,
  t: TFunction,
  locale: Locale,
  options?: Readonly<{ canGrade?: boolean }>,
): NotificationView | null {
  const kind = notification.kind;
  if (!known(kind)) return null;
  const text = sentences[kind](notification.params, t, locale, notification.createdAt);
  if (text === null) return null;
  const submitted = notification.kind === "attempt.submitted";
  const waiting = submitted && (notification.params.toGrade ?? 0) > 0;
  const look =
    submitted && !waiting
      ? { icon: FileCheck, tone: "neutral" as const }
      : KIND_LOOK[kind];
  const to =
    waiting && options?.canGrade !== false
      ? "/teacher/grading"
      : notificationPath(notification.target);
  return { ...look, text, to };
}
