import { describe, expect, it } from "vitest";
import type { ProseDocument } from "@/components/shared/content/model";
import {
  bodyOf,
  estimateOf,
  needOf,
  proseOf,
  updateOf,
  written,
  type LessonDraft,
} from "@/features/courses/lessonDraft";
import { VIDEO } from "./support";

const RECORDING = "018f0000-0000-7000-8000-0000000005b1";
const PICTURE = "018f0000-0000-7000-8000-0000000005b2";

const names = { picture: "Hình ảnh", recording: () => "bai-nghe" };

function text(words: number): ProseDocument {
  return {
    format: "semantic_v1",
    blocks: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: Array(words).fill("word").join(" "), marks: [] },
        ],
      },
    ],
  };
}

const EMPTY: LessonDraft = {
  title: "Scanning",
  body: null,
  minutes: null,
  media: null,
  wordList: null,
  test: null,
};

describe("estimateOf", () => {
  it.each([
    [1, 1],
    [200, 1],
    [201, 2],
    [100_000, 240],
  ])("reads %i words in %i minutes", (words, minutes) => {
    expect(estimateOf("reading", { body: text(words), media: null })).toBe(minutes);
  });

  it("takes the length of a file, rounded up", () => {
    const media = { ...VIDEO, durationMs: 61_000 };
    expect(estimateOf("video", { body: null, media })).toBe(2);
  });

  it("has none for an empty lesson, or one that is not read or played", () => {
    expect(estimateOf("reading", { body: null, media: null })).toBeNull();
    expect(estimateOf("video", { body: text(500), media: null })).toBeNull();
    expect(estimateOf("test", { body: null, media: null })).toBeNull();
  });
});

describe("a lesson's text", () => {
  const body = {
    format: "semantic_v1" as const,
    blocks: [
      { type: "audio" as const, assetId: RECORDING, label: "Track 1" },
      { type: "image" as const, assetId: PICTURE, alt: "A map" },
    ],
  };

  it("comes back from the editor with its labels", () => {
    expect(bodyOf(proseOf(body), { ...names, recording: () => "Track 1" })).toEqual(
      body,
    );
  });

  it("names the files that have no name", () => {
    const prose: ProseDocument = {
      format: "semantic_v1",
      blocks: [
        { type: "audio", assetId: RECORDING },
        { type: "image", assetId: PICTURE, alt: "" },
      ],
    };
    expect(bodyOf(prose, names)?.blocks).toEqual([
      { type: "audio", assetId: RECORDING, label: "bai-nghe" },
      { type: "image", assetId: PICTURE, alt: "Hình ảnh" },
    ]);
  });

  it("is none when nothing is written", () => {
    const blank: ProseDocument = {
      format: "semantic_v1",
      blocks: [{ type: "paragraph", content: [] }],
    };
    expect(written(blank)).toBeNull();
    expect(written(text(1))).not.toBeNull();
  });
});

describe("updateOf", () => {
  it("sends the fields it is given and no other", () => {
    expect(updateOf(["title", "media"], { ...EMPTY, title: " New " }, names)).toEqual({
      title: "New",
      mediaAssetId: null,
    });
  });
});

describe("needOf", () => {
  it("is nothing once the lesson has what its kind needs", () => {
    expect(needOf("video", { ...EMPTY, media: VIDEO })).toBeNull();
    expect(needOf("reading", { ...EMPTY, body: text(2) })).toBeNull();
    expect(needOf("test", EMPTY)).toBe("test");
  });
});
