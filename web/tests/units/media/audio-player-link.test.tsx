import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AudioPlayer } from "@/features/media/components/AudioPlayer";
import { forgetAllPlaces, recallPlace } from "@/features/media/playback";
import "@/lib/i18n";

/**
 * jsdom plays nothing, so these tests drive the element by hand, as the
 * resume tests do. What a browser does when an element is given another
 * `src` is played out by `emptied`: it stops, stands at 0:00 and says so.
 */
let play: ReturnType<typeof vi.fn>;
const sounding = new Set<HTMLMediaElement>();

beforeEach(() => {
  sounding.clear();
  play = vi.fn(function (this: HTMLMediaElement) {
    sounding.add(this);
    return Promise.resolve();
  });
  Object.defineProperty(HTMLMediaElement.prototype, "play", {
    configurable: true,
    value: play,
  });
  Object.defineProperty(HTMLMediaElement.prototype, "pause", {
    configurable: true,
    value: vi.fn(function (this: HTMLMediaElement) {
      sounding.delete(this);
    }),
  });
  Object.defineProperty(HTMLMediaElement.prototype, "paused", {
    configurable: true,
    get(this: HTMLMediaElement) {
      return !sounding.has(this);
    },
  });
});

afterEach(() => {
  forgetAllPlaces();
  vi.restoreAllMocks();
});

const OLD = "https://files.test/listening.mp3?signature=one";
const NEW = "https://files.test/listening.mp3?signature=two";

const audio = () => document.querySelector("audio") as HTMLAudioElement;
const linkOf = () => audio().getAttribute("src");

function show() {
  const onPlay = vi.fn();
  const onResume = vi.fn();
  const onRetry = vi.fn();
  const player = (src: string) => (
    <AudioPlayer
      layout="card"
      src={src}
      label="Recording"
      durationMs={2_400_000}
      allowSeek={false}
      place="recording:r1"
      plays={{ played: 0, limit: 2 }}
      onPlay={onPlay}
      onResume={onResume}
      onRetry={onRetry}
    />
  );
  const view = render(player(OLD));
  return {
    onPlay,
    onResume,
    onRetry,
    relink: (src: string) => view.rerender(player(src)),
    unmount: () => view.unmount(),
  };
}

async function press(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

async function startAt(seconds: number) {
  await press("Phát");
  fireEvent.play(audio());
  audio().currentTime = seconds;
  fireEvent.timeUpdate(audio());
}

/** emptied is the element's own answer to another `src`. */
function emptied() {
  audio().currentTime = 0;
  fireEvent.timeUpdate(audio());
}

const refused = async () => {
  await act(async () => {
    fireEvent.error(audio());
  });
};

describe("a recording whose link is minted again while it plays (T-V11.8)", () => {
  it("plays on under the link it has, and takes the newer one once it ends", async () => {
    const { relink, onPlay } = show();
    await startAt(1_200);

    relink(NEW);
    expect(linkOf()).toBe(OLD);
    expect(screen.getByRole("button", { name: "Tạm dừng" })).toBeVisible();
    expect(screen.getByText("20:00 / 40:00")).toBeVisible();

    sounding.delete(audio());
    fireEvent.ended(audio());
    expect(linkOf()).toBe(NEW);
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it("keeps the link of a play that is paused", async () => {
    const { relink } = show();
    await startAt(1_200);
    sounding.delete(audio());
    fireEvent.pause(audio());

    relink(NEW);
    expect(linkOf()).toBe(OLD);
  });

  it("goes on from the same second under the newer link when its own fails, for no play", async () => {
    const { relink, onPlay } = show();
    await startAt(1_200);
    relink(NEW);
    play.mockClear();

    await refused();
    expect(linkOf()).toBe(NEW);
    expect(play).toHaveBeenCalledTimes(1);
    emptied();
    expect(screen.getByText("20:00 / 40:00")).toBeVisible();

    fireEvent.loadedMetadata(audio());
    expect(audio().currentTime).toBe(1_200);
    fireEvent.timeUpdate(audio());
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("stays paused under the newer link when a paused play's own fails", async () => {
    const { relink, onPlay, onResume } = show();
    await startAt(1_200);
    sounding.delete(audio());
    fireEvent.pause(audio());
    relink(NEW);
    play.mockClear();

    await refused();
    expect(linkOf()).toBe(NEW);
    expect(play).not.toHaveBeenCalled();
    emptied();
    fireEvent.loadedMetadata(audio());
    expect(audio().currentTime).toBe(1_200);

    await press("Nghe tiếp");
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it("reads Paused when the browser wants a press for the newer link", async () => {
    const { relink, onPlay } = show();
    await startAt(1_200);
    relink(NEW);
    play.mockImplementationOnce(() =>
      Promise.reject(new DOMException("refused", "NotAllowedError")),
    );
    await refused();
    expect(screen.getByRole("button", { name: "Nghe tiếp" })).toBeVisible();
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it("says so when no newer link is at hand, and goes on once one is fetched", async () => {
    const { relink, onRetry, onPlay } = show();
    await startAt(1_200);

    await refused();
    expect(screen.getByRole("alert")).toBeVisible();
    await press("Thử lại");
    expect(onRetry).toHaveBeenCalledTimes(1);
    await refused();
    relink(NEW);
    expect(linkOf()).toBe(NEW);
    fireEvent.loadedMetadata(audio());
    expect(audio().currentTime).toBe(1_200);
    await press("Nghe tiếp");
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it("keeps the place of a play left before the newer link had loaded", async () => {
    const { relink, unmount } = show();
    await startAt(1_200);
    relink(NEW);
    await refused();
    emptied();
    unmount();
    expect(recallPlace("recording:r1")).toBe(1_200);
  });
});

describe("a player with no play in progress, or given another recording", () => {
  it("takes a newer link at once before its first play", () => {
    const { relink } = show();
    relink(NEW);
    expect(linkOf()).toBe(NEW);
  });

  it("takes another recording at once, even while one plays", async () => {
    const { relink } = show();
    await startAt(30);
    relink("https://files.test/other.mp3?signature=one");
    expect(linkOf()).toBe("https://files.test/other.mp3?signature=one");
  });
});
