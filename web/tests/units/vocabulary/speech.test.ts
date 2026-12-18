import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canPronounce, pronounce } from "@/features/vocabulary/speech";

const spoken: { text: string; lang: string; voice: string | undefined }[] = [];
const played: string[] = [];
let plays = true;
let voices: { lang: string; name: string; default: boolean; localService: boolean }[];

class Utterance {
  voice?: { name: string };
  lang = "";
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}

beforeEach(() => {
  spoken.length = 0;
  played.length = 0;
  plays = true;
  voices = [
    { lang: "vi-VN", name: "Linh", default: true, localService: true },
    { lang: "en-GB", name: "Daniel", default: false, localService: true },
  ];
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => voices,
    cancel: vi.fn(),
    speak: (one: Utterance) =>
      spoken.push({ text: one.text, lang: one.lang, voice: one.voice?.name }),
  });
  vi.stubGlobal(
    "Audio",
    class extends EventTarget {
      readonly src: string;
      constructor(src: string) {
        super();
        this.src = src;
      }
      pause() {}
      play() {
        played.push(this.src);
        return plays ? Promise.resolve() : Promise.reject(new Error("expired"));
      }
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

describe("pronouncing a word", () => {
  it("plays its recording when it has one", () => {
    pronounce({ term: "fare", audioUrl: "https://media.test/fare.mp3" });

    expect(played).toEqual(["https://media.test/fare.mp3"]);
    expect(spoken).toEqual([]);
  });

  it("reads it in an English voice when it has none, whatever the browser's own language", () => {
    pronounce({ term: "fare", audioUrl: null });

    expect(spoken).toEqual([{ text: "fare", lang: "en-GB", voice: "Daniel" }]);
  });

  it("reads it when the recording will not play", async () => {
    plays = false;

    pronounce({ term: "fare", audioUrl: "https://media.test/gone.mp3" });

    await vi.waitFor(() => expect(spoken.map((one) => one.text)).toEqual(["fare"]));
  });

  it("is not offered with neither a recording nor a voice", () => {
    vi.stubGlobal("SpeechSynthesisUtterance", undefined);

    expect(canPronounce({ term: "fare", audioUrl: null })).toBe(false);
    expect(canPronounce({ term: "fare", audioUrl: "https://media.test/a.mp3" })).toBe(
      true,
    );
  });
});
