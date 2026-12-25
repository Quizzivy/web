import { describe, expect, it } from "vitest";
import { en, vi } from "@tests/support/locales";
import {
  kindOfName,
  MAX_AUDIO_BYTES,
  MAX_DURATION_MS,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_MS,
} from "@/features/media/limits";

const megabytes = (bytes: number) => `${bytes / (1024 * 1024)} MB`;

describe("the sentences that name an upload's size name the limit in force", () => {
  for (const [language, locale] of Object.entries({ vi, en })) {
    it(`${language}: audio is ${megabytes(MAX_AUDIO_BYTES)}`, () => {
      for (const sentence of [
        locale.media.dropHint,
        locale.media.rejectSize,
        locale.media.limitsAudio,
        locale.questionEditor.questionMedia.audioTooBig,
      ]) {
        expect(sentence).toContain(megabytes(MAX_AUDIO_BYTES));
        expect(sentence).not.toContain(megabytes(MAX_IMAGE_BYTES));
      }
    });

    it(`${language}: audio is 45 minutes everywhere it is asked for (T-V11.8)`, () => {
      expect(MAX_DURATION_MS).toBe(45 * 60 * 1000);
      for (const sentence of [
        locale.media.dropHint,
        locale.media.limitsAudio,
        locale.questionEditor.questionMedia.limits,
        locale.questionEditor.questionMedia.audioTooLong,
        locale.courses.editor.media.limitsAudio,
      ])
        expect(sentence).toContain(language === "vi" ? "45 phút" : "45 minutes");
      expect(locale.media.rejectDuration).toContain(
        language === "vi" ? "45 phút" : "45-minute",
      );
    });

    it(`${language}: an image is ${megabytes(MAX_IMAGE_BYTES)}`, () => {
      for (const sentence of [
        locale.groups.imageLimit,
        locale.media.limitsImage,
        locale.media.rejectImageSize,
        locale.questionEditor.questionMedia.imageTooBig,
      ]) {
        expect(sentence).toContain(megabytes(MAX_IMAGE_BYTES));
        expect(sentence).not.toContain(megabytes(MAX_AUDIO_BYTES));
      }
    });

    it(`${language}: a video is ${megabytes(MAX_VIDEO_BYTES)} and 30 minutes`, () => {
      expect(MAX_VIDEO_DURATION_MS).toBe(30 * 60 * 1000);
      for (const sentence of [locale.media.limitsVideo, locale.media.rejectVideoSize])
        expect(sentence).toContain(megabytes(MAX_VIDEO_BYTES));
      expect(locale.media.limitsVideo).toContain(
        language === "vi" ? "30 phút" : "30 minutes",
      );
      expect(locale.media.limitsVideo).toBe(locale.courses.editor.media.limitsVideo);
    });

    it(`${language}: the question media line names both limits`, () => {
      const line = locale.questionEditor.questionMedia.limits;
      expect(line).toContain(megabytes(MAX_AUDIO_BYTES));
      expect(line.indexOf(megabytes(MAX_AUDIO_BYTES))).toBeLessThan(
        line.indexOf(megabytes(MAX_IMAGE_BYTES)),
      );
      expect(line).toContain(megabytes(MAX_IMAGE_BYTES));
    });
  }
});

describe("the kind a file's name names", () => {
  it("is audio or an image for a question, which takes no video", () => {
    expect(kindOfName("part-1.MP3")).toBe("audio");
    expect(kindOfName("map.webp")).toBe("image");
    expect(kindOfName("lesson.mp4")).toBeNull();
  });

  it("is a video too for a host that takes one", () => {
    const all = ["audio", "image", "video"] as const;
    expect(kindOfName("lesson.MP4", all)).toBe("video");
    expect(kindOfName("part-1.m4a", all)).toBe("audio");
    expect(kindOfName("lesson.webm", all)).toBeNull();
  });
});
