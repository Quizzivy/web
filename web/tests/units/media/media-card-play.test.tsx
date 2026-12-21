import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MediaCard } from "@/features/media/components/MediaCard";
import type { LibraryAsset } from "@/features/media/api";
import { Toaster } from "@/components/ui/sonner";
import "@/lib/i18n";

/**
 * The media card is the second place a teacher starts audio, beside
 * AudioPlayer, and is held to the same rule (audio-player.test.tsx): Safari
 * honours play() only inside the gesture, so nothing may be awaited above it.
 * jsdom plays nothing, so the element's methods are the seam, as there.
 */
let play: ReturnType<typeof vi.fn>;
let pause: ReturnType<typeof vi.fn>;
let paused = true;

beforeEach(() => {
  paused = true;
  play = vi.fn(function (this: HTMLMediaElement) {
    paused = false;
    this.dispatchEvent(new Event("play"));
    return Promise.resolve();
  });
  pause = vi.fn(function (this: HTMLMediaElement) {
    if (!paused) this.dispatchEvent(new Event("pause"));
    paused = true;
  });
  Object.defineProperty(HTMLMediaElement.prototype, "play", {
    configurable: true,
    value: play,
  });
  Object.defineProperty(HTMLMediaElement.prototype, "pause", {
    configurable: true,
    value: pause,
  });
  Object.defineProperty(HTMLMediaElement.prototype, "paused", {
    configurable: true,
    get: () => paused,
  });
});

afterEach(() => vi.restoreAllMocks());

const ASSET: LibraryAsset = {
  id: "018f0000-0000-7000-8000-0000000000e1",
  kind: "audio",
  url: "https://example.test/part-1.mp3",
  mimeType: "audio/mpeg",
  bytes: 3_984_588,
  durationMs: 252_000,
  originalFilename: "part-1.mp3",
  createdAt: "2026-10-01T00:00:00Z",
  displayName: "Cambridge 15 · Test 2 · Part 1.mp3",
  defaultMaxPlays: 2,
  width: null,
  height: null,
  questionCount: 4,
  wordCount: 0,
  lessonCount: 0,
  usedInWords: [],
  usedInLessons: [],
  usageCount: 0,
  usedIn: [],
};

function renderCard(props: { active?: boolean; onPlay?: (id: string) => void } = {}) {
  return render(
    <MediaCard
      asset={ASSET}
      active={props.active ?? false}
      onPlay={props.onPlay ?? vi.fn()}
      onExpired={vi.fn()}
      onRename={vi.fn()}
      onReplace={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
}

describe("the media card's play button", () => {
  it("calls play() in the same synchronous tick as the click", () => {
    renderCard();

    fireEvent.click(
      screen.getByRole("button", { name: "Phát Cambridge 15 · Test 2 · Part 1.mp3" }),
    );
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("tells the page which file plays only after play() has run", () => {
    const order: string[] = [];
    play.mockImplementation(function (this: HTMLMediaElement) {
      order.push("play");
      paused = false;
      return Promise.resolve();
    });
    renderCard({ onPlay: (id) => order.push(`onPlay ${id}`) });

    fireEvent.click(screen.getByRole("button", { name: /^Phát / }));
    expect(order).toEqual(["play", `onPlay ${ASSET.id}`]);
  });

  it("pauses on the second click and offers play again", () => {
    renderCard({ active: true });

    fireEvent.click(screen.getByRole("button", { name: /^Phát / }));
    fireEvent.click(screen.getByRole("button", { name: /^Tạm dừng / }));

    expect(pause).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /^Phát / })).toBeVisible();
  });

  it("pauses when another card becomes the one playing", () => {
    const { rerender } = renderCard({ active: true });
    fireEvent.click(screen.getByRole("button", { name: /^Phát / }));
    pause.mockClear();

    rerender(
      <MediaCard
        asset={ASSET}
        active={false}
        onPlay={vi.fn()}
        onExpired={vi.fn()}
        onRename={vi.fn()}
        onReplace={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(pause).toHaveBeenCalledTimes(1);
  });

  it("never loads or plays the file before the click", () => {
    renderCard();

    expect(document.querySelector("audio")?.getAttribute("preload")).toBe("none");
    expect(play).not.toHaveBeenCalled();
    expect(pause).not.toHaveBeenCalled();
  });

  it("does not pause an idle card, which would start loading its file", () => {
    const { rerender } = renderCard({ active: true });
    rerender(
      <MediaCard
        asset={ASSET}
        active={false}
        onPlay={vi.fn()}
        onExpired={vi.fn()}
        onRename={vi.fn()}
        onReplace={vi.fn()}
        onDelete={vi.fn()}
      />,
    );

    expect(pause).not.toHaveBeenCalled();
  });
});

const IMAGE: LibraryAsset = {
  ...ASSET,
  id: "018f0000-0000-7000-8000-0000000000e2",
  kind: "image",
  url: "https://example.test/map.png?sig=1",
  mimeType: "image/png",
  durationMs: null,
  displayName: "Directions map.png",
  defaultMaxPlays: null,
  width: 1200,
  height: 800,
};

function imageCard(asset: LibraryAsset, onExpired: () => void) {
  return (
    <MediaCard
      asset={asset}
      active={false}
      onPlay={vi.fn()}
      onExpired={onExpired}
      onRename={vi.fn()}
      onReplace={vi.fn()}
      onDelete={vi.fn()}
    />
  );
}

describe("the media card's thumbnail", () => {
  it("asks for a fresh URL once when its signed URL fails, then once per new URL", () => {
    const onExpired = vi.fn();
    const { rerender } = render(imageCard(IMAGE, onExpired));

    fireEvent.error(document.querySelector("img")!);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByText("1200 × 800")).toBeVisible();

    rerender(imageCard(IMAGE, onExpired));
    expect(onExpired).toHaveBeenCalledTimes(1);

    rerender(
      imageCard({ ...IMAGE, url: "https://example.test/map.png?sig=2" }, onExpired),
    );
    fireEvent.error(document.querySelector("img")!);
    expect(onExpired).toHaveBeenCalledTimes(2);
  });
});

const VIDEO: LibraryAsset = {
  ...ASSET,
  id: "018f0000-0000-7000-8000-0000000000e3",
  kind: "video",
  url: "https://example.test/skimming.mp4?sig=1",
  mimeType: "video/mp4",
  bytes: 41_943_040,
  durationMs: 360_000,
  displayName: "Skimming and scanning.mp4",
  defaultMaxPlays: null,
  questionCount: 0,
  lessonCount: 2,
};

function videoCard(
  props: { active?: boolean; asset?: LibraryAsset; onPlay?: (id: string) => void } = {},
  onExpired: () => void = vi.fn(),
) {
  return (
    <MediaCard
      asset={props.asset ?? VIDEO}
      active={props.active ?? false}
      onPlay={props.onPlay ?? vi.fn()}
      onExpired={onExpired}
      onRename={vi.fn()}
      onReplace={vi.fn()}
      onDelete={vi.fn()}
    />
  );
}

describe("the media card of a video", () => {
  it("shows the first frame, loads only the metadata and plays nothing before the click", () => {
    render(videoCard());

    const video = document.querySelector("video")!;
    expect(video).toHaveAttribute("src", `${VIDEO.url}#t=0.1`);
    expect(video).toHaveAttribute("preload", "metadata");
    expect(video).not.toHaveAttribute("controls");
    expect(screen.getByText("6:00 · 40 MB")).toBeVisible();
    expect(screen.getByText("Dùng trong 2 bài học")).toBeVisible();
    expect(play).not.toHaveBeenCalled();
  });

  it("plays in the click's own tick, then hands over to the browser's controls", () => {
    const onPlay = vi.fn();
    render(videoCard({ onPlay }));

    fireEvent.click(
      screen.getByRole("button", { name: "Phát Skimming and scanning.mp4" }),
    );

    expect(play).toHaveBeenCalledTimes(1);
    expect(onPlay).toHaveBeenCalledWith(VIDEO.id);
    expect(document.querySelector("video")).toHaveAttribute("controls");
    expect(screen.queryByRole("button", { name: /^Phát / })).toBeNull();
  });

  it("tells the page when its own controls start it again", () => {
    const onPlay = vi.fn();
    render(videoCard({ onPlay }));

    fireEvent.play(document.querySelector("video")!);

    expect(onPlay).toHaveBeenCalledWith(VIDEO.id);
  });

  it("pauses when another card becomes the one playing", () => {
    const { rerender } = render(videoCard({ active: true }));
    fireEvent.click(screen.getByRole("button", { name: /^Phát / }));
    pause.mockClear();

    rerender(videoCard({ active: false }));

    expect(pause).toHaveBeenCalledTimes(1);
  });

  it("says when the browser blocks the playback", async () => {
    play.mockImplementation(() =>
      Promise.reject(new DOMException("blocked", "NotAllowedError")),
    );
    render(
      <>
        {videoCard()}
        <Toaster />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Phát / }));

    expect(
      await screen.findByText(/Trình duyệt chưa phát được âm thanh/),
    ).toBeVisible();
  });

  it("asks for a fresh URL once when its signed URL fails, and shows the video is missing", () => {
    const onExpired = vi.fn();
    const { rerender } = render(videoCard({}, onExpired));

    fireEvent.error(document.querySelector("video")!);
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(document.querySelector("video")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Phát / })).toBeNull();

    rerender(videoCard({}, onExpired));
    expect(onExpired).toHaveBeenCalledTimes(1);

    rerender(
      videoCard(
        { asset: { ...VIDEO, url: "https://example.test/skimming.mp4?sig=2" } },
        onExpired,
      ),
    );
    expect(document.querySelector("video")).toHaveAttribute(
      "src",
      "https://example.test/skimming.mp4?sig=2#t=0.1",
    );
  });
});
