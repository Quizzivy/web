import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { mediaUrlQuery, type Flashcard } from "./api";

/** Pronunciation is how a card is read out: the press, and what its player needs. */
export interface Pronunciation {
  /** Whether the press does something now: not while the recording's address loads. */
  ready: boolean;
  /** Reads the word out, with the card's player when it has a recording. */
  listen: (player: HTMLAudioElement | null) => void;
  src: string | undefined;
  onError: () => void;
}

function speak(term: string) {
  const words = new SpeechSynthesisUtterance(term);
  words.lang = "en-US";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(words);
}

/**
 * usePronunciation reads a word out with its recording, or with the browser's
 * own voice when it has none or the recording cannot be had. It is null when
 * the browser has no voice either. The recording's address is read before the
 * press, so `.play()` runs in the press's own tick, which iOS Safari asks for.
 */
export function usePronunciation(
  card: Pick<Flashcard, "term" | "audioAssetId">,
): Pronunciation | null {
  const { term, audioAssetId } = card;
  const [broken, setBroken] = useState<string | null>(null);
  const media = useQuery(mediaUrlQuery(audioAssetId));
  const src = media.data?.url;
  const voice = "speechSynthesis" in window;
  const refused = media.isError || (src !== undefined && broken === src);
  const recorded = audioAssetId !== null && !refused;

  useEffect(
    () => () => {
      if (voice) window.speechSynthesis.cancel();
    },
    [term, voice],
  );

  if (!recorded && !voice) return null;
  const ready = !recorded || src !== undefined;
  return {
    ready,
    listen: (player) => {
      if (!ready) return;
      if (!recorded || player === null) {
        if (voice) speak(term);
        return;
      }
      player.currentTime = 0;
      player.play().catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "NotSupportedError")
          setBroken(src ?? null);
      });
    },
    src: recorded ? src : undefined,
    onError: () => setBroken(src ?? null),
  };
}
