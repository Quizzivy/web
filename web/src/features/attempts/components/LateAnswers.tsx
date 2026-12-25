import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { Callout } from "@/components/shared/Callout";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { longSpan } from "@/features/integrity/timeline";
import { useConfirmMove } from "@/features/settings/unsavedSection";
import { failureMessage } from "@/lib/api/errors";
import { clockTime } from "@/lib/i18n/datetime";
import { useLocale } from "@/lib/i18n/useLocale";
import { rangesOf } from "@/lib/ranges";
import {
  acceptLateAnswers,
  type AdminQuestion,
  type AttemptReview,
  type LateAnswer,
} from "../api";
import { handMarked } from "../essayMark";
import { lateAnswersOf, type LateEntry } from "../lateAnswers";
import { GivenAnswer } from "./AnswerReview";

const numbersOf = (entries: readonly LateEntry[]) =>
  rangesOf(entries.map(({ number }) => number));

/** span is the first and the last of some moments, once when they read the same. */
function span(moments: readonly string[], write: (at: string) => string): string {
  const sorted = [...moments].sort((a, b) => Date.parse(a) - Date.parse(b));
  const ends = [sorted[0], sorted.at(-1)].flatMap((at) =>
    at === undefined ? [] : [write(at)],
  );
  return [...new Set(ends)].join(" – ");
}

function Fact({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4">
      <dt className="text-muted-fg">{label}</dt>
      <dd className="ml-auto text-right tabular-nums">{children}</dd>
    </div>
  );
}

/** earliest is the first of `times`, null when there is none. */
function earliest(times: readonly string[]): string | null {
  return times.reduce<string | null>(
    (first, at) => (first !== null && Date.parse(first) <= Date.parse(at) ? first : at),
    null,
  );
}

/**
 * LateFacts sets what the system recorded beside what the student's device
 * says, under a heading each: a time a device gives is not checked, and the
 * teacher weighs it against the last sign of the paper before its time ran out.
 */
function LateFacts({
  entries,
  deadlineAt,
}: Readonly<{ entries: readonly LateEntry[]; deadlineAt: string }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const write = (at: string) => clockTime(at, new Date(), locale);
  const received = entries.map(({ late }) => late.receivedAt);
  const typed = entries.flatMap(({ late }) => late.typedAt ?? []);
  const heardAt = earliest(entries.map(({ late }) => late.lastHeardAt)) ?? deadlineAt;
  const gap = (from: string, to: string) =>
    longSpan(Date.parse(to) - Date.parse(from), t);
  const firstReceived = earliest(received) ?? deadlineAt;
  return (
    <div className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
      <div className="space-y-1.5">
        <h3 className="text-muted-fg text-xs font-medium">
          {t("review.late.recorded")}
        </h3>
        <dl className="space-y-1">
          <Fact label={t("review.late.lastHeard")}>
            {t("review.late.before", {
              time: write(heardAt),
              span: gap(heardAt, deadlineAt),
            })}
          </Fact>
          <Fact label={t("review.late.deadline")}>{write(deadlineAt)}</Fact>
          <Fact label={t("review.late.received")}>
            {t("review.late.after", {
              time: span(received, write),
              span: gap(deadlineAt, firstReceived),
            })}
          </Fact>
        </dl>
      </div>
      <div className="space-y-1.5">
        <h3 className="text-muted-fg text-xs font-medium">
          {t("review.late.reported")}
        </h3>
        <dl className="space-y-1">
          <Fact label={t("review.late.typed")}>
            {typed.length === 0 ? t("review.late.notReported") : span(typed, write)}
          </Fact>
        </dl>
      </div>
    </div>
  );
}

/**
 * LateAnswersCard tells the teacher of the answers that arrived after the
 * paper's time ran out: the questions, what is and is not known of when they
 * were written, and one answer for all of them, to let them count. Accepting
 * takes the place of the answers that count and cannot be undone, so it asks
 * first, and a mark not saved yet for one of those questions is asked about
 * before that. Those already accepted read as one line, with who and when.
 */
export function LateAnswersCard({
  data,
  canAccept,
  onQuestion,
  onAccepted,
}: Readonly<{
  data: AttemptReview;
  canAccept: boolean;
  onQuestion: (index: number) => void;
  onAccepted: () => Promise<void>;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const confirmMove = useConfirmMove();
  const [asking, setAsking] = useState<readonly LateEntry[] | null>(null);
  const { waiting, accepted } = lateAnswersOf(data);
  const accept = useMutation({
    mutationFn: (entries: readonly LateEntry[]) =>
      acceptLateAnswers(
        data.attempt.id,
        entries.map(({ questionId }) => questionId),
      ),
    onSuccess: async (_, entries) => {
      setAsking(null);
      toast(t("review.late.acceptedToast", { count: entries.length }));
      await onAccepted();
    },
    onError: () => void onAccepted(),
  });
  if (waiting.length === 0 && accepted.length === 0) return null;

  const ask = () => {
    const sections = new Set(waiting.map(({ questionId }) => `grade:${questionId}`));
    confirmMove(
      () => {
        accept.reset();
        setAsking(waiting);
      },
      (section) => !sections.has(section),
    );
  };
  const asked = asking ?? waiting;
  const released = waiting.filter(({ late }) => late.resultReleased);
  const askedIds = new Set(asked.map(({ questionId }) => questionId));
  return (
    <>
      {waiting.length > 0 && (
        <Card data-slot="late-answers">
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-[1_1_18rem] space-y-1">
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <Clock
                    aria-hidden="true"
                    className="text-warning-ink size-4 shrink-0"
                  />
                  {t("review.late.title", { count: waiting.length })}
                </h2>
                <p className="text-muted-fg text-sm text-pretty">
                  {t(canAccept ? "review.late.body" : "review.late.bodyRead", {
                    count: waiting.length,
                  })}
                </p>
              </div>
              {canAccept && (
                <Button size="sm" onClick={ask}>
                  {t("review.late.accept", { count: waiting.length })}
                </Button>
              )}
            </div>
            <LateFacts entries={waiting} deadlineAt={data.attempt.deadlineAt} />
            {released.length > 0 && (
              <Callout tone="warning" size="md">
                {t("review.late.resultReleased", {
                  count: released.length,
                  questions: numbersOf(released),
                })}
              </Callout>
            )}
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <span className="text-muted-fg mr-1">{t("review.late.goTo")}</span>
              {waiting.map(({ questionId, number }) => (
                <Button
                  key={questionId}
                  variant="outline"
                  size="sm"
                  aria-label={t("takeTest.dotLabel", { n: number })}
                  onClick={() => onQuestion(number - 1)}
                  className="min-w-9 px-2 tabular-nums"
                >
                  {number}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
      {accepted.map(({ at, by, entries }) => (
        <Callout key={`${at}|${by ?? ""}`}>
          {t(by === null ? "review.late.acceptedAnonymous" : "review.late.acceptedBy", {
            count: entries.length,
            questions: numbersOf(entries),
            name: by,
            when: clockTime(at, new Date(), locale),
          })}
        </Callout>
      ))}
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open && !accept.isPending) setAsking(null);
        }}
        alert
        title={t("review.late.confirm.title", { count: asked.length })}
        description={t("review.late.confirm.body", {
          count: asked.length,
          questions: numbersOf(asked),
        })}
        confirmLabel={t("review.late.accept", { count: asked.length })}
        cancelLabel={t("common.cancel")}
        pending={accept.isPending}
        error={
          accept.isError
            ? failureMessage(accept.error, t("review.late.acceptFailed"))
            : null
        }
        onConfirm={() => accept.mutate(asked)}
      >
        <p className="text-sm">
          {[
            ...(data.questions.some((q) => askedIds.has(q.id) && handMarked(q.type))
              ? [t("review.late.confirm.byHand")]
              : []),
            t("review.late.confirm.logged"),
          ].join(" ")}
        </p>
      </ConfirmDialog>
    </>
  );
}

/**
 * LateAnswerCard is the open question's late answer, with when it was received
 * and when the device says it was typed. Once accepted it is the answer above,
 * and this says so of that one, then shows the one it replaced.
 */
export function LateAnswerCard({
  question,
  late,
}: Readonly<{ question: AdminQuestion; late: LateAnswer }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const counted = late.acceptedAt !== null;
  const write = (at: string) => clockTime(at, new Date(), locale);
  const times = (
    <p className="text-muted-fg text-xs text-pretty">
      {late.typedAt === null
        ? t("review.late.receivedOnly", { received: write(late.receivedAt) })
        : t("review.late.receivedTyped", {
            received: write(late.receivedAt),
            typed: write(late.typedAt),
          })}
    </p>
  );
  return (
    <Card data-slot="late-answer">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">
            {t(counted ? "review.late.countedAnswer" : "review.late.answer")}
          </h3>
          <Badge variant={counted ? "success" : "warning"}>
            {t(counted ? "review.late.counted" : "review.late.notCounted")}
          </Badge>
        </div>
        {counted ? (
          <>
            {times}
            <Replaced question={question} late={late} />
          </>
        ) : (
          <>
            {late.answerRemoved === true || late.answer === null ? (
              <Removed />
            ) : (
              <GivenAnswer question={question} given={late.answer} />
            )}
            {times}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Removed() {
  const { t } = useTranslation();
  return <p className="text-muted-fg text-sm italic">{t("review.answerRemoved")}</p>;
}

/** Replaced is the answer an accepted one took the place of, or that there was none. */
function Replaced({
  question,
  late,
}: Readonly<{ question: AdminQuestion; late: LateAnswer }>) {
  const { t } = useTranslation();
  if (late.answerRemoved === true) return <Removed />;
  if (late.replaced == null)
    return <p className="text-muted-fg text-sm">{t("review.late.replacedNone")}</p>;
  return (
    <div className="space-y-2">
      <h4 className="text-muted-fg text-xs font-medium">{t("review.late.replaced")}</h4>
      <GivenAnswer question={question} given={late.replaced} />
    </div>
  );
}
