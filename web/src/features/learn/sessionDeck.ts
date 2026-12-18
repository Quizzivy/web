import type { Flashcard, FlashcardGrade } from "./api";

/**
 * SessionDeck is a session as it goes: the cards still to do, the one on
 * screen first, how many words it opened with, and the words forgotten at
 * least once, in the order they were.
 */
export interface SessionDeck {
  total: number;
  cards: readonly Flashcard[];
  forgotten: readonly Flashcard[];
}

const CARDS_BEFORE_AGAIN = 3;

/** The scheduler's first intervals, which a forgotten word starts over from. */
const FORGOTTEN_INTERVALS: Flashcard["intervals"] = { hard: 1, good: 3, easy: 7 };

/** openDeck starts a session over `cards`. */
export function openDeck(cards: readonly Flashcard[]): SessionDeck {
  return { total: cards.length, cards, forgotten: [] };
}

/**
 * gradeCard takes the card on screen out of the deck, or puts it back three
 * cards later, or last, when it was forgotten. So the words left only go down
 * once a word is remembered.
 */
export function gradeCard(deck: SessionDeck, grade: FlashcardGrade): SessionDeck {
  const [card, ...rest] = deck.cards;
  if (card === undefined) return deck;
  if (grade !== "again") return { ...deck, cards: rest };
  const again = { ...card, isNew: false, intervals: FORGOTTEN_INTERVALS };
  return {
    ...deck,
    cards: [
      ...rest.slice(0, CARDS_BEFORE_AGAIN),
      again,
      ...rest.slice(CARDS_BEFORE_AGAIN),
    ],
    forgotten: deck.forgotten.some((word) => word.wordId === card.wordId)
      ? deck.forgotten
      : [...deck.forgotten, card],
  };
}
