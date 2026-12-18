import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { CloudOff, Undo2, X } from "lucide-react";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  mediaUrlQuery,
  type Flashcard,
  type FlashcardGrade,
  type FlashcardSession,
} from "../api";
import { gradeCard, openDeck, type SessionDeck } from "../sessionDeck";
import { useSessionKeys } from "../sessionKeys";
import { usePronunciation } from "../usePronunciation";
import { useReviewQueue } from "../useReviewQueue";
import { GradeButtons } from "./GradeButtons";
import { SessionCard } from "./SessionCard";
import { SessionDone } from "./SessionDone";
import { SessionSkeleton } from "./SessionSkeleton";

function Unsaved() {
  const { t } = useTranslation();
  return (
    <p
      role="status"
      className="text-muted-fg flex items-center justify-center gap-2 text-sm"
    >
      <CloudOff aria-hidden="true" className="size-3.75 flex-none" />
      {t("student.flashcards.unsaved")}
    </p>
  );
}

/**
 * SessionRun goes through one session's cards: turn the card, then grade it.
 * The button that turns and the grades share one place, at the bottom edge of
 * a phone. The last grade waits in the page, so "Hoàn tác" takes it back and
 * shows its card again, turned; every earlier one is sent as it goes. The end
 * waits until all of them are saved.
 */
export function SessionRun({
  session,
  lessonId,
  back,
  onMore,
}: Readonly<{
  session: FlashcardSession;
  lessonId: string | undefined;
  back: { to: string; label: string };
  onMore: () => void;
}>) {
  const [deck, setDeck] = useState(() => openDeck(session.cards));
  const { queue, state } = useReviewQueue();
  const card = deck.cards[0];
  const ended = card === undefined;

  useEffect(() => {
    if (ended) queue.release();
  }, [ended, queue]);

  if (card !== undefined)
    return (
      <Practice
        deck={deck}
        card={card}
        onDeck={setDeck}
        review={(grade) =>
          queue.hold({
            reviewId: crypto.randomUUID(),
            wordId: card.wordId,
            grade,
            ...(lessonId === undefined ? {} : { lessonId }),
          })
        }
        takeBack={queue.takeBack}
        canUndo={state.held}
        retrying={state.retrying}
        leaveTo={back.to}
      />
    );
  if (state.held || state.unsaved > 0)
    return state.retrying ? (
      <div className="flex flex-1 flex-col justify-center">
        <Unsaved />
      </div>
    ) : (
      <SessionSkeleton />
    );
  return (
    <SessionDone deck={deck} left={session.remaining} back={back} onMore={onMore} />
  );
}

function Practice({
  deck,
  card,
  onDeck,
  review,
  takeBack,
  canUndo,
  retrying,
  leaveTo,
}: Readonly<{
  deck: SessionDeck;
  card: Flashcard;
  onDeck: (deck: SessionDeck) => void;
  review: (grade: FlashcardGrade) => void;
  takeBack: () => boolean;
  canUndo: boolean;
  retrying: boolean;
  leaveTo: string;
}>) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const wide = useMediaQuery("(min-width: 768px)");
  const [turned, setTurned] = useState(false);
  const [before, setBefore] = useState<SessionDeck | null>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const show = useRef<HTMLButtonElement>(null);
  const drawn = useRef(deck);
  const player = useRef<HTMLAudioElement>(null);
  const pronunciation = usePronunciation(card);
  const nextAudio = deck.cards[1]?.audioAssetId ?? null;

  useEffect(() => {
    if (nextAudio !== null) client.query(mediaUrlQuery(nextAudio)).catch(() => {});
  }, [client, nextAudio]);

  useEffect(() => {
    if (turned) question.current?.focus({ preventScroll: true });
    else if (drawn.current !== deck) show.current?.focus({ preventScroll: true });
    drawn.current = deck;
  }, [turned, deck]);

  const flip = () => setTurned(true);
  const grade = (given: FlashcardGrade) => {
    if (!turned) return;
    review(given);
    setBefore(deck);
    onDeck(gradeCard(deck, given));
    setTurned(false);
  };
  const undo = () => {
    if (before === null || !takeBack()) return;
    onDeck(before);
    setBefore(null);
    setTurned(true);
  };
  useSessionKeys(true, {
    flip,
    grade,
    undo,
    listen: () => pronunciation?.listen(player.current),
  });

  const left = deck.cards.length;
  return (
    <>
      <div className="text-muted-fg flex min-h-11 items-center gap-3.5 text-sm tabular-nums lg:min-h-9">
        {wide ? (
          <Button asChild variant="ghost" size="icon-lg" className="text-fg -ml-2">
            <Link to={leaveTo} aria-label={t("student.flashcards.leave")}>
              <X aria-hidden="true" className="size-4.5" />
            </Link>
          </Button>
        ) : null}
        <ProgressBar
          value={deck.total - left}
          max={deck.total}
          label={t("student.flashcards.title")}
          className="flex-1"
        />
        <span className="whitespace-nowrap">
          {t("student.flashcards.toGo", { count: left })}
        </span>
        {canUndo && before !== null ? (
          <Button variant="outline" className="text-fg px-3" onClick={undo}>
            <Undo2 aria-hidden="true" />
            {t("student.flashcards.undo")}
          </Button>
        ) : null}
      </div>
      <SessionCard
        card={card}
        turned={turned}
        pronunciation={pronunciation}
        player={player}
      />
      {retrying ? <Unsaved /> : null}
      <div className="flex flex-col gap-2 pb-1">
        {turned ? (
          <GradeButtons
            intervals={card.intervals}
            question={question}
            onGrade={grade}
          />
        ) : (
          <Button
            ref={show}
            className="text-md h-15 w-full rounded-xl font-semibold"
            onClick={flip}
          >
            {t("student.flashcards.show")}
          </Button>
        )}
        {wide ? (
          <p className="text-muted-fg text-meta text-center">
            {turned
              ? t("student.flashcards.gradeKeys")
              : t("student.flashcards.spaceKey")}
          </p>
        ) : null}
      </div>
    </>
  );
}
