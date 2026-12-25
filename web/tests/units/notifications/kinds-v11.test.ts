import { describe, expect, it } from "vitest";
import {
  BookOpen,
  CalendarClock,
  CircleAlert,
  CircleX,
  Clock,
  RotateCcw,
  SquarePen,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
import i18n from "@/lib/i18n";
import { audienceOf, describeNotification } from "@/features/notifications/kinds";
import type { Notification, NotificationParams } from "@/features/notifications/api";
import { assignmentId, classId, id, listResponse } from "./support";

const teacherName = "Trần Minh Khoa";
const title = "Mid-term Reading Mock";
const className = "IELTS 6.5 Evening";
const closesAt = "2026-12-29T15:00:00Z";
const createdAt = "2026-12-24T12:00:00Z";
const own = { route: "studentAssignment", assignmentId } as const;
const classes = { route: "studentClasses" } as const;

function notice(
  kind: Notification["kind"],
  params: NotificationParams,
  target: Notification["target"],
): Notification {
  return { id: id(401), kind, params, target, createdAt, readAt: null };
}

function words(row: Notification, locale: "vi" | "en") {
  expect(() => listResponse({ items: [row], nextBefore: null })).not.toThrow();
  return describeNotification(row, i18n.getFixedT(locale), locale);
}

const ownPath = `/assignments/${assignmentId}`;
const told = [
  [
    notice("assignment.extended", { title, closesAt, teacherName }, own),
    "Trần Minh Khoa đã gia hạn Mid-term Reading Mock đến 22:00, 29/12/2026",
    "Trần Minh Khoa moved the close of Mid-term Reading Mock to 22:00, 29/12/2026",
    Clock,
    ownPath,
  ],
  [
    notice(
      "assignment.rescheduled",
      { title, opensAt: "2026-12-28T01:00:00Z", closesAt, teacherName },
      own,
    ),
    "Trần Minh Khoa đã đổi thời gian của Mid-term Reading Mock: mở lúc 08:00, 28/12/2026, đóng lúc 22:00, 29/12/2026",
    "Trần Minh Khoa changed the dates of Mid-term Reading Mock: opens at 08:00, 28/12/2026, closes at 22:00, 29/12/2026",
    CalendarClock,
    ownPath,
  ],
  [
    notice(
      "assignment.rescheduled",
      { title, opensAt: "2026-12-20T01:00:00Z", closesAt, teacherName },
      own,
    ),
    "Trần Minh Khoa đã đổi thời gian của Mid-term Reading Mock: đóng lúc 22:00, 29/12/2026",
    "Trần Minh Khoa changed the dates of Mid-term Reading Mock: it closes at 22:00, 29/12/2026",
    CalendarClock,
    ownPath,
  ],
  [
    notice("assignment.reopened", { title, closesAt, teacherName }, own),
    "Trần Minh Khoa đã mở lại Mid-term Reading Mock, đóng lúc 22:00, 29/12/2026",
    "Trần Minh Khoa opened Mid-term Reading Mock again. It closes at 22:00, 29/12/2026",
    RotateCcw,
    ownPath,
  ],
  [
    notice("assignment.deleted", { title, teacherName }, null),
    "Trần Minh Khoa đã xoá Mid-term Reading Mock, bạn không cần làm bài này nữa",
    "Trần Minh Khoa deleted Mid-term Reading Mock. You no longer need to do it",
    Trash2,
    null,
  ],
  [
    notice("assignment.missed", { title, closesAt, teacherName }, own),
    "Bạn chưa nộp Mid-term Reading Mock và bài đã đóng. Nếu vẫn cần làm, hãy nhắn Trần Minh Khoa",
    "You did not hand in Mid-term Reading Mock and it has closed. If you still need to do it, message Trần Minh Khoa",
    CircleAlert,
    ownPath,
  ],
  [
    notice("attempt.extended", { title, minutes: 15, teacherName }, own),
    "Trần Minh Khoa đã cho bạn thêm 15 phút làm Mid-term Reading Mock",
    "Trần Minh Khoa gave you 15 more minutes for Mid-term Reading Mock",
    Clock,
    ownPath,
  ],
  [
    notice("attempt.reset", { title, teacherName }, own),
    "Trần Minh Khoa đã cho bạn làm lại Mid-term Reading Mock, lượt trước không còn được tính",
    "Trần Minh Khoa let you take Mid-term Reading Mock again. Your last attempt no longer counts",
    RotateCcw,
    ownPath,
  ],
  [
    notice("attempt.voided", { title, teacherName }, own),
    "Trần Minh Khoa đã huỷ lượt làm Mid-term Reading Mock của bạn, lượt này không còn được tính điểm",
    "Trần Minh Khoa voided your attempt at Mid-term Reading Mock. It no longer counts",
    CircleX,
    ownPath,
  ],
  [
    notice(
      "result.changed",
      { title, previousScore: 6.5, score: 7, maxScore: 10, teacherName },
      { route: "result", attemptId: id(1002) },
    ),
    "Trần Minh Khoa đã sửa điểm Mid-term Reading Mock của bạn từ 6,5/10 thành 7/10",
    "Trần Minh Khoa changed your mark for Mid-term Reading Mock from 6.5/10 to 7/10",
    SquarePen,
    `/attempts/${id(1002)}/result`,
  ],
  [
    notice(
      "course.assigned",
      { name: "IELTS Reading Foundations", className, teacherName },
      { route: "course", courseId: id(1007) },
    ),
    "Trần Minh Khoa đã giao khoá học IELTS Reading Foundations cho lớp IELTS 6.5 Evening",
    "Trần Minh Khoa gave the course IELTS Reading Foundations to IELTS 6.5 Evening",
    BookOpen,
    `/learn/courses/${id(1007)}`,
  ],
  [
    notice("class.enrolled", { className, teacherName }, classes),
    "Trần Minh Khoa đã thêm bạn vào lớp IELTS 6.5 Evening",
    "Trần Minh Khoa added you to IELTS 6.5 Evening",
    UserPlus,
    "/classes",
  ],
  [
    notice("class.removed", { className, teacherName }, classes),
    "Trần Minh Khoa đã xoá bạn khỏi lớp IELTS 6.5 Evening",
    "Trần Minh Khoa removed you from IELTS 6.5 Evening",
    UserMinus,
    "/classes",
  ],
] as const;

describe("what a student is told since v1.1 (T-V11.14)", () => {
  it.each(told.map((row) => ({ kind: row[0].kind, row })))(
    "words $kind in both languages, naming the teacher, with its look and its page",
    ({ row: [item, vi, en, icon, to] }) => {
      expect(words(item, "vi")).toMatchObject({ text: vi, icon, to });
      expect(words(item, "en")).toMatchObject({ text: en, icon, to });
      expect(audienceOf(item.kind)).toBe("student");
    },
  );

  it("skips a row that lacks what its sentence says", () => {
    for (const [item] of told)
      for (const field of Object.keys(item.params)) {
        // The close of a missed test is in its params and not in its sentence,
        // and an extension written before v1.1 names no teacher.
        if (item.kind === "assignment.missed" && field === "closesAt") continue;
        if (item.kind === "assignment.extended" && field === "teacherName") continue;
        const params = { ...item.params, [field]: undefined };
        expect(
          describeNotification(
            { ...item, params } as Notification,
            i18n.getFixedT("vi"),
            "vi",
          ),
          `${item.kind} without ${field}`,
        ).toBeNull();
      }
  });

  it("reads an extension written before v1.1, which names no teacher", () => {
    expect(
      words(notice("assignment.extended", { title, closesAt }, own), "vi")?.text,
    ).toBe("Mid-term Reading Mock được gia hạn đến 22:00, 29/12/2026");
  });

  it("joins the units that opened to the evening's reminder, or tells them alone", () => {
    const flashcards = { route: "flashcards" } as const;
    const reminder = (params: NotificationParams, locale: "vi" | "en") =>
      words(notice("practice.reminder", params, flashcards), locale)?.text;
    expect(reminder({ count: 12, unitCount: 1, unitName: "Skimming" }, "vi")).toBe(
      "12 từ cần ôn hôm nay · Chương Skimming đã mở",
    );
    expect(reminder({ count: 0, unitCount: 1, unitName: "Skimming" }, "en")).toBe(
      "The unit Skimming is open",
    );
    expect(reminder({ count: 0, unitCount: 3, unitName: "Skimming" }, "vi")).toBe(
      "3 chương mới đã mở, có Skimming",
    );
    expect(reminder({ count: 1, unitCount: 3, unitName: "Skimming" }, "en")).toBe(
      "1 word to review today · 3 new units are open, Skimming among them",
    );
    expect(reminder({ count: 0 }, "vi")).toBeUndefined();
  });
});

type Change = NonNullable<NotificationParams["changes"]>[number];
/** Tuesday 29 December 2026, 19:00 in Ho Chi Minh City. */
const TUESDAY = "2026-12-29T12:00:00Z";
const THURSDAY = "2026-12-31T11:30:00Z";

function change(over: Partial<Change>): Change {
  return {
    change: "changed",
    startsAt: TUESDAY,
    durationMinutes: 90,
    room: null,
    previousStartsAt: null,
    previousRoom: null,
    fields: [],
    lastDate: null,
    note: null,
    ...over,
  };
}

function session(over: Partial<Change>, locale: "vi" | "en", count = 1) {
  return words(
    notice(
      "session.changed",
      { className, teacherName, count, changes: [change(over)] },
      { route: "studentWeek", date: "2026-12-29" },
    ),
    locale,
  );
}

const changes: [string, Partial<Change>, string, string][] = [
  [
    "a cancelled session",
    { change: "cancelled" },
    "huỷ buổi học thứ Ba 29/12, 19:00",
    "the session on Tue 29 Dec, 19:00 is cancelled",
  ],
  [
    "a new one with its room",
    { change: "added", room: "Phòng 3" },
    "buổi học mới thứ Ba 29/12, 19:00, phòng: Phòng 3",
    "new session on Tue 29 Dec, 19:00, room: Phòng 3",
  ],
  [
    "a restored one",
    { change: "restored" },
    "buổi học thứ Ba 29/12, 19:00 vẫn diễn ra",
    "the session on Tue 29 Dec, 19:00 takes place after all",
  ],
  [
    "one that moved, with the old time and the new",
    { startsAt: THURSDAY, previousStartsAt: TUESDAY, fields: ["time"] },
    "buổi học thứ Ba 29/12, 19:00 chuyển sang thứ Năm 31/12, 18:30",
    "the session on Tue 29 Dec, 19:00 moves to Thu 31 Dec, 18:30",
  ],
  [
    "one that moved, lasts longer and has another room",
    {
      startsAt: THURSDAY,
      previousStartsAt: TUESDAY,
      durationMinutes: 120,
      room: "A3",
      fields: ["time", "length", "room"],
    },
    "buổi học thứ Ba 29/12, 19:00 chuyển sang thứ Năm 31/12, 18:30, kéo dài 120 phút, đổi phòng: A3",
    "the session on Tue 29 Dec, 19:00 moves to Thu 31 Dec, 18:30, now lasts 120 minutes, has a new room: A3",
  ],
  [
    "one with no room any more",
    { previousStartsAt: TUESDAY, previousRoom: "A3", fields: ["room"] },
    "buổi học thứ Ba 29/12, 19:00 chưa xếp phòng",
    "the session on Tue 29 Dec, 19:00 has no room yet",
  ],
  [
    "one put back as it was",
    { previousStartsAt: TUESDAY },
    "buổi học thứ Ba 29/12, 19:00 vẫn theo lịch",
    "the session on Tue 29 Dec, 19:00 takes place as planned",
  ],
  [
    "a new weekly one",
    { change: "weekly_added", room: "A3" },
    "lịch lặp lại mới thứ Ba, 19:00 hằng tuần, từ 29/12, phòng: A3",
    "new repeating session every Tuesday, 19:00, from 29 Dec, room: A3",
  ],
  [
    "a weekly one that moved",
    {
      change: "weekly_changed",
      startsAt: THURSDAY,
      previousStartsAt: TUESDAY,
      fields: ["time"],
    },
    "từ 31/12, lịch lặp lại thứ Ba, 19:00 chuyển sang thứ Năm, 18:30",
    "from 31 Dec, the repeating session every Tuesday, 19:00 moves to Thursday, 18:30",
  ],
  [
    "a weekly one that lasts longer",
    {
      change: "weekly_changed",
      previousStartsAt: TUESDAY,
      durationMinutes: 120,
      fields: ["length"],
    },
    "từ 29/12, lịch lặp lại thứ Ba, 19:00 kéo dài 120 phút",
    "from 29 Dec, the repeating session every Tuesday, 19:00 now lasts 120 minutes",
  ],
  [
    "a weekly one that ends",
    { change: "weekly_ended", lastDate: "2026-12-22" },
    "lịch lặp lại thứ Ba, 19:00 kết thúc sau ngày 22/12",
    "the repeating session every Tuesday, 19:00 ends after 22 Dec",
  ],
  [
    "a weekly one that never met",
    { change: "weekly_ended" },
    "lịch lặp lại thứ Ba, 19:00 đã bị xoá",
    "the repeating session every Tuesday, 19:00 was removed",
  ],
];

describe("a change to the class's sessions (T-V11.4)", () => {
  it.each(changes)("words %s in both languages", (_, over, vi, en) => {
    expect(session(over, "vi")).toEqual({
      icon: CalendarClock,
      tone: "warning",
      text: `Trần Minh Khoa đã đổi lịch lớp IELTS 6.5 Evening: ${vi}`,
      to: "/week?start=2026-12-29",
    });
    expect(session(over, "en")?.text).toBe(
      `Trần Minh Khoa changed the sessions of IELTS 6.5 Evening: ${en}`,
    );
  });

  it("counts the other changes, and quotes the note as it was written", () => {
    const note = "Học bù thứ Bảy {{count}} $&";
    expect(session({ change: "cancelled", note }, "vi", 3)?.text).toBe(
      `Trần Minh Khoa đã đổi lịch lớp IELTS 6.5 Evening: huỷ buổi học thứ Ba 29/12, 19:00, và 2 thay đổi khác. Ghi chú: “${note}”`,
    );
    expect(session({ change: "cancelled" }, "en", 2)?.text).toBe(
      "Trần Minh Khoa changed the sessions of IELTS 6.5 Evening: the session on Tue 29 Dec, 19:00 is cancelled, and 1 more change",
    );
  });

  it("tells the class's teacher the same, in the calendar's week", () => {
    const row = notice(
      "session.changed_by_colleague",
      { className, teacherName, count: 1, changes: [change({ change: "cancelled" })] },
      { route: "calendar", date: "2026-12-29" },
    );
    expect(words(row, "vi")).toEqual({
      icon: CalendarClock,
      tone: "info",
      text: "Trần Minh Khoa đã đổi lịch lớp IELTS 6.5 Evening: huỷ buổi học thứ Ba 29/12, 19:00",
      to: "/teacher/calendar?week=2026-W53",
    });
    expect(audienceOf(row.kind)).toBe("teacher");
  });

  it("skips a row with no change, or with one this release does not know", () => {
    const target = { route: "studentWeek", date: "2026-12-29" } as const;
    const row = notice(
      "session.changed",
      { className, teacherName, count: 1, changes: [] },
      target,
    );
    const t = i18n.getFixedT("vi");
    expect(describeNotification(row, t, "vi")).toBeNull();
    const unknown = { ...change({}), change: "swapped" } as unknown as Change;
    expect(
      describeNotification(
        { ...row, params: { ...row.params, changes: [unknown] } },
        t,
        "vi",
      ),
    ).toBeNull();
  });
});

it("opens the class a student joined or a teacher was given", () => {
  const target = { route: "class", classId } as const;
  expect(
    words(notice("class.joined", { studentName: "Nam", className }, target), "vi")?.to,
  ).toBe(`/teacher/classes/${classId}`);
});

describe("what a teacher is told of answers that arrived late (T-V11.2)", () => {
  const params = { studentName: "Lê Hoàng Nam", title, count: 2 };
  const item = notice("attempt.late_answers", params, {
    route: "attempt",
    attemptId: id(1002),
  });

  it("names the student, the test and how many, and leads to the paper", () => {
    const look = { icon: Clock, tone: "warning", to: `/teacher/attempts/${id(1002)}` };
    expect(words(item, "vi")).toEqual({
      ...look,
      text: "Lê Hoàng Nam có 2 câu trả lời đến sau khi hết giờ ở Mid-term Reading Mock",
    });
    expect(words(item, "en")).toEqual({
      ...look,
      text: "2 answers from Lê Hoàng Nam arrived after the time ran out on Mid-term Reading Mock",
    });
    expect(audienceOf(item.kind)).toBe("teacher");
  });

  it("skips a row that lacks what its sentence says", () => {
    for (const field of Object.keys(params))
      expect(
        describeNotification(
          { ...item, params: { ...params, [field]: undefined } } as Notification,
          i18n.getFixedT("vi"),
          "vi",
        ),
      ).toBeNull();
  });
});
