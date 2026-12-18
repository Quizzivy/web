import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check } from "lucide-react";
import { IconTile } from "@/components/shared/IconTile";
import { Button } from "@/components/ui/button";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { useLocale } from "@/lib/i18n/useLocale";
import { flashcardsQuery } from "../api";
import { sessionPath } from "../paths";
import { nextReview, todayIn } from "../practice";
import type { SessionDeck } from "../sessionDeck";
import { SessionSkeleton } from "./SessionSkeleton";

const MAX_CARDS = 50;

/**
 * SessionDone ends a session once all its grades are saved: how many words
 * were practised and the ones forgotten on the way. With nothing left today it
 * says when the next words come. Otherwise it says how many are left and goes
 * on: with the rest of the same words (`left`), then with those of the
 * student's other lists.
 */
export function SessionDone({
  deck,
  left,
  back,
  onMore,
}: Readonly<{
  deck: SessionDeck;
  left: number;
  back: { to: string; label: string };
  onMore: () => void;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const today = todayIn(useDisplayTimeZone());
  const home = useQuery(flashcardsQuery);
  if (!home.isFetchedAfterMount) return <SessionSkeleton />;

  const now = home.isError ? undefined : home.data;
  const more = left > 0 ? left : (now?.dueToday.total ?? 0);
  const go = t("student.flashcards.more", { count: Math.min(more, MAX_CARDS) });
  const after = [
    t("student.flashcards.reviewed", { count: deck.total }),
    now === undefined ? null : nextReview(now.nextDue, today, locale, t),
    now === undefined || now.streak.current === 0
      ? null
      : t("student.learn.streak", { count: now.streak.current }),
  ];

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 py-5 text-center min-[768px]:justify-start">
      <IconTile
        icon={Check}
        tone="success"
        className="size-14 rounded-xl [&>svg]:size-5.5"
      />
      <h2 className="text-stat mt-2 font-semibold tracking-[-0.015em]">
        {more > 0
          ? t("student.flashcards.endPart", { count: deck.total })
          : t("student.flashcards.endAll")}
      </h2>
      <p className="text-muted-fg text-body max-w-[42ch] text-pretty">
        {more > 0
          ? t("student.flashcards.left", { count: more })
          : after.filter((part) => part !== null).join(" ")}
      </p>
      {deck.forgotten.length > 0 ? (
        <section
          aria-labelledby="forgotten-words"
          className="bg-card shadow-card mt-3.5 w-full rounded-xl border text-left"
        >
          <h3 id="forgotten-words" className="text-ui px-4 py-3 font-semibold">
            {t("student.flashcards.forgotten")}
          </h3>
          <ul>
            {deck.forgotten.map((word) => (
              <li
                key={word.wordId}
                className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t px-4 py-2.5"
              >
                <span lang="en" className="font-semibold wrap-anywhere">
                  {word.term}
                </span>{" "}
                <span className="text-muted-fg text-ui wrap-anywhere">
                  {word.meaning}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <div className="mt-4.5 flex w-full flex-col justify-center gap-2 min-[768px]:flex-row">
        {more === 0 ? (
          <Button asChild size="xl">
            <Link to={back.to}>{back.label}</Link>
          </Button>
        ) : (
          <>
            {left > 0 ? (
              <Button size="xl" onClick={onMore}>
                {go}
                <ArrowRight aria-hidden="true" />
              </Button>
            ) : (
              <Button asChild size="xl">
                <Link to={sessionPath()}>
                  {go}
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
            )}
            <Button asChild size="xl" variant="outline">
              <Link to={back.to}>{t("student.flashcards.later")}</Link>
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
