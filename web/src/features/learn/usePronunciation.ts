import { useEffect, useRef, useState, type RefObject } from "react";
import { useQuery } from "@tanstack/react-query";
import { mediaUrlQuery, type Flashcard } from "./api";

/** Pronunciation is how a card is read out: the press, and the player it needs. */
export interface Pronunciation {
  /** Whether the press does something now: not while the recording's address loads. */
  ready: boolean;
  listen: () => void;
  recording: {
    ref: RefObject<HTMLAudioElement | null>;
    src: string | undefined;
    onError: () => void;
  };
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
  const player = useRef<HTMLAudioElement>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const media = useQuery(mediaUrlQuery(audioAssetId));
  const src = media.data?.url;
  const voice = "speechSynthesis" in window;
  const recorded = audioAssetId !== null && !media.isError && broken !== src;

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
    listen: () => {
      if (!ready) return;
      const element = player.current;
      if (!recorded || element === null) {
        if (voice) speak(term);
        return;
      }
      element.currentTime = 0;
      element.play().catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "NotSupportedError")
          setBroken(src ?? null);
      });
    },
    recording: {
      ref: player,
      src: recorded ? src : undefined,
      onError: () => setBroken(src ?? null),
    },
  };
}
