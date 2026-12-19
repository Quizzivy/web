import { afterEach, describe, expect, it } from "vitest";
import i18n from "i18next";
import { courseSchema, lessonSchema, unitSchema } from "@/features/courses/input";
import { lessonLine, publishPlan } from "@/features/courses/lessons";
import { releaseLabel } from "@/features/courses/releaseLabel";
import { course, lesson, unit } from "./support";

const t = i18n.t.bind(i18n);

afterEach(() => i18n.changeLanguage("vi"));

describe("when a unit opens", () => {
  const open = unit(1, "One", []);
  const after = unit(2, "Two", [], { releaseRule: "after_previous" });
  const dated = unit(3, "Three", [], {
    releaseRule: "on_date",
    releaseOn: "2026-10-05",
  });

  it("is said in Vietnamese", async () => {
    await i18n.changeLanguage("vi");
    expect(releaseLabel(open, 0, t, "vi").text).toBe("Mở ngay");
    expect(releaseLabel(after, 1, t, "vi").text).toBe("Sau Chương 1");
    expect(releaseLabel(dated, 2, t, "vi").text).toBe("Mở Th 2, 5 thg 10");
  });

  it("is said in English", async () => {
    await i18n.changeLanguage("en");
    expect(releaseLabel(open, 0, t, "en").text).toBe("Open now");
    expect(releaseLabel(after, 1, t, "en").text).toBe("After Unit 1");
    expect(releaseLabel(dated, 2, t, "en").text).toBe("Opens Mon 5 Oct");
  });

  it("is with the course for a first unit that follows nothing", () => {
    expect(releaseLabel(after, 0, t, "vi").text).toBe("Mở ngay");
  });
});

describe("a lesson's line", () => {
  it("says its kind with its minutes, words or questions", () => {
    expect(lessonLine(lesson(1, "a"), t)).toBe("Bài đọc · 8 phút");
    expect(
      lessonLine(
        lesson(1, "a", { kind: "flashcards", minutes: null, wordCount: 18 }),
        t,
      ),
    ).toBe("Thẻ từ · 18 từ");
    expect(
      lessonLine(lesson(1, "a", { kind: "test", minutes: null, questionCount: 10 }), t),
    ).toBe("Bài kiểm tra · 10 câu hỏi");
    expect(lessonLine(lesson(1, "a", { minutes: null }), t)).toBe("Bài đọc");
  });

  it("says what it still lacks, by kind", () => {
    const lacks = (kind: "video" | "listening" | "test", missing: "media" | "test") =>
      lessonLine(lesson(1, "a", { kind, missing, minutes: null }), t);
    expect(lacks("video", "media")).toBe("Video · chưa có video");
    expect(lacks("listening", "media")).toBe("Bài nghe · chưa có tệp âm thanh");
    expect(lacks("test", "test")).toBe("Bài kiểm tra · chưa chọn đề");
  });
});

describe("what a course dialog sends", () => {
  it("trims the title and turns an empty description into none", () => {
    expect(
      courseSchema.parse({ title: "  Writing ", level: null, description: "  " }),
    ).toEqual({ title: "Writing", level: null, description: null });
    expect(
      courseSchema.safeParse({ title: " ", level: "b1", description: "" }).success,
    ).toBe(false);
  });

  it("sends a unit's date only with the rule that reads one, and asks for it then", () => {
    expect(
      unitSchema.parse({ title: "One", releaseRule: "open", releaseOn: "2026-10-05" }),
    ).toEqual({ title: "One", releaseRule: "open" });
    expect(
      unitSchema.safeParse({ title: "One", releaseRule: "on_date", releaseOn: "" })
        .success,
    ).toBe(false);
  });

  it("asks for a lesson's title", () => {
    expect(lessonSchema.safeParse({ kind: "video", title: "" }).success).toBe(false);
  });
});

it("publishing sorts the lessons into ready, unfinished and already out", () => {
  const plan = publishPlan(
    course({
      units: [
        unit(1, "One", [
          lesson(1, "out"),
          lesson(2, "ready", { status: "draft" }),
          lesson(3, "not yet", { status: "draft", missing: "body" }),
        ]),
      ],
    }),
  );
  expect(plan.ready.map((one) => one.title)).toEqual(["ready"]);
  expect(plan.unfinished.map((one) => one.title)).toEqual(["not yet"]);
  expect(plan.published).toBe(1);
});
