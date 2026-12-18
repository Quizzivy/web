import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck, CircleX } from "lucide-react";
import { EmptyState } from "@/components/shared/ListState";
import { Button } from "@/components/ui/button";
import { useDetailShell } from "@/layouts/detailShell";
import { ApiError } from "@/lib/api/errors";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { useLocale } from "@/lib/i18n/useLocale";
import { flashcardsQuery, flashcardSessionQuery } from "../api";
import { LoadFailed } from "../components/LoadFailed";
import { SessionRun } from "../components/SessionRun";
import { SessionSkeleton } from "../components/SessionSkeleton";
import { LEARN_PATH, lessonPath } from "../paths";
import { nextReview, todayIn } from "../practice";

interface Back {
  to: string;
  label: string;
}

function BackButton({ back }: Readonly<{ back: Back }>) {
  return (
    <Button asChild variant="outline">
      <Link to={back.to}>{back.label}</Link>
    </Button>
  );
}

function NothingDue({ back }: Readonly<{ back: Back }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const today = todayIn(useDisplayTimeZone());
  const home = useQuery(flashcardsQuery);
  const next = home.data ? nextReview(home.data.nextDue, today, locale, t) : null;
  return (
    <EmptyState
      icon={CircleCheck}
      {...(next === null ? {} : { hint: next })}
      action={<BackButton back={back} />}
    >
      {t("student.flashcards.none")}
    </EmptyState>
  );
}

function isGone(error: Error | null): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

/**
 * FlashcardsPage is a practice session (T-R10.17, the approved R10 page): a
 * detail route at most 560px wide, over every word due, or over one list's
 * (`?list=`) or one lesson's (`?lesson=`). Its way back is Learn, or the
 * lesson it came from. The words are read once and never again behind the
 * student's back; going on after 50 reads the next ones.
 */
export default function FlashcardsPage() {
  const { t } = useTranslation();
  const { setBack } = useDetailShell();
  const [params] = useSearchParams();
  const lessonId = params.get("lesson") ?? undefined;
  const listId = params.get("list") ?? undefined;
  const session = useQuery(flashcardSessionQuery({ listId, lessonId }));
  const back: Back =
    lessonId === undefined
      ? { to: LEARN_PATH, label: t("student.flashcards.backToLearn") }
      : { to: lessonPath(lessonId), label: t("student.flashcards.backToLesson") };

  useEffect(() => {
    setBack(back.to);
    return () => setBack(null);
  }, [back.to, setBack]);

  let body: ReactNode;
  if (session.isFetching) body = <SessionSkeleton />;
  else if (isGone(session.error))
    body = (
      <EmptyState
        icon={CircleX}
        hint={t("student.flashcards.goneHint")}
        action={<BackButton back={back} />}
      >
        {t("student.flashcards.gone")}
      </EmptyState>
    );
  else if (session.isError || session.data === undefined)
    body = (
      <LoadFailed onRetry={() => void session.refetch()}>
        {t("student.flashcards.failed")}
      </LoadFailed>
    );
  else if (session.data.cards.length === 0) body = <NothingDue back={back} />;
  else
    body = (
      <SessionRun
        key={`${listId}.${lessonId}.${session.dataUpdatedAt}`}
        session={session.data}
        lessonId={lessonId}
        back={back}
        onMore={() => void session.refetch()}
      />
    );

  return (
    <div className="mx-auto flex min-h-full w-full max-w-140 flex-col gap-3.5">
      <h1 className="sr-only">{t("student.flashcards.title")}</h1>
      {body}
    </div>
  );
}
