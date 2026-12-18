import { releaseTurn, takeTurn } from "@/features/media/playback";

/** canSpeak says this browser can read a word aloud. */
export function canSpeak(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

function englishVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis
    .getVoices()
    .filter((voice) => /^en([-_]|$)/i.test(voice.lang));
  return (
    voices.find((voice) => voice.default) ??
    voices.find((voice) => voice.localService) ??
    voices[0]
  );
}

/** speak reads an English word with the browser's own voice, in place of any word it is still reading. */
export function speak(term: string): void {
  if (!canSpeak()) return;
  const utterance = new SpeechSynthesisUtterance(term);
  const voice = englishVoice();
  if (voice !== undefined) utterance.voice = voice;
  utterance.lang = voice?.lang ?? "en-US";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

/** Pronounced is a word as it can be heard: its term, and the URL of its recording when there is one. */
export type Pronounced = Readonly<{ term: string; audioUrl: string | null }>;

/** canPronounce says the word can be heard here: it has a recording, or the browser can speak. */
export function canPronounce(word: Pronounced): boolean {
  return word.audioUrl !== null || canSpeak();
}

/**
 * pronounce plays the word's recording, pausing any other player, else reads
 * it with the browser's voice. A recording that will not play, such as one
 * whose signed URL has run out, falls back to the voice too.
 */
export function pronounce(word: Pronounced): void {
  if (word.audioUrl === null) {
    speak(word.term);
    return;
  }
  if (canSpeak()) window.speechSynthesis.cancel();
  const audio = new Audio(word.audioUrl);
  takeTurn(audio);
  audio.addEventListener("ended", () => releaseTurn(audio), { once: true });
  audio.play().catch(() => {
    releaseTurn(audio);
    speak(word.term);
  });
}
