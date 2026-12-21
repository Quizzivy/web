import type { RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Flashcard } from "../api";
import type { Pronunciation } from "../usePronunciation";

const LONG_TERM = 16;

function quoted(sentence: string): string {
  return `“${sentence}”`;
}

/**
 * SessionCard is one word of a session: its part of speech and the word, then,
 * once `turned`, the meaning and the example, announced politely. A word never
 * practised is marked "Từ mới", and "Nghe" is there on both sides.
 */
export function SessionCard({
  card,
  turned,
  pronunciation,
  player,
}: Readonly<{
  card: Flashcard;
  turned: boolean;
  pronunciation: Pronunciation | null;
  player: RefObject<HTMLAudioElement | null>;
}>) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={card.term}
      className="bg-card shadow-card relative flex min-h-75 flex-1 flex-col items-center justify-center gap-3 rounded-[1.125rem] border px-5 pt-15 pb-7 text-center min-[768px]:min-h-90 min-[768px]:flex-none"
    >
      <div className="absolute inset-x-3.5 top-3.5 flex items-center gap-2">
        {card.isNew ? (
          <span className="bg-brand-soft text-brand-ink text-meta inline-flex h-6.5 items-center rounded-full px-2.5 font-semibold">
            {t("student.flashcards.newWord")}
          </span>
        ) : null}
        {pronunciation === null ? null : (
          <>
            <Button
              variant="outline"
              className="ml-auto h-10"
              aria-label={t("student.flashcards.listenTo", { term: card.term })}
              disabled={!pronunciation.ready}
              onClick={() => pronunciation.listen(player.current)}
            >
              <Volume2 aria-hidden="true" />
              {t("student.flashcards.listen")}
            </Button>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption -- the word it reads is on the card */}
            <audio
              ref={player}
              src={pronunciation.src}
              preload="auto"
              onError={pronunciation.onError}
            />
          </>
        )}
      </div>
      {card.partOfSpeech === null ? null : (
        <p className="text-muted-fg text-base italic">
          {t(`student.flashcards.pos.${card.partOfSpeech}`)}
        </p>
      )}
      <p
        lang="en"
        className={cn(
          "max-w-full leading-[1.2] font-semibold tracking-[-0.02em] wrap-anywhere",
          card.term.length > LONG_TERM
            ? "text-h1-student min-[768px]:text-kpi"
            : "text-display",
        )}
      >
        {card.term}
      </p>
      <div aria-live="polite" className="flex w-full flex-col items-center gap-3">
        {turned ? (
          <>
            <span aria-hidden="true" className="bg-border my-1.5 h-px w-14" />
            <p className="motion-safe:animate-in motion-safe:fade-in text-xl leading-[1.4] font-semibold text-balance wrap-anywhere">
              {card.meaning ?? t("student.flashcards.noMeaning")}
            </p>
            {card.example === null ? null : (
              <p
                lang="en"
                className="text-muted-fg motion-safe:animate-in motion-safe:fade-in text-md max-w-[38ch] leading-[1.6] text-pretty wrap-anywhere"
              >
                {quoted(card.example)}
              </p>
            )}
          </>
        ) : null}
      </div>
    </section>
  );
}
