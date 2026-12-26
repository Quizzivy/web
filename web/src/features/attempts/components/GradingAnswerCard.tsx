import {
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, CornerDownLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { AdminQuestion, ReviewAnswer } from "../api";
import { markBand, type EssayMark } from "../essayMark";
import {
  bandKeyEvent,
  focusAfter,
  goesOn,
  moveKeyEvent,
  nextCriterion,
  pageKey,
  scoreKeyEvent,
  scoreOptions,
} from "../gradingKeys";
import "../gradingMessages";
import { AnswerReview } from "./AnswerReview";
import { EssayBands } from "./BandScale";
import { ScoreField } from "./ScoreField";

type GradedQuestion = Parameters<typeof AnswerReview>[0]["question"] &
  Pick<AdminQuestion, "points"> & { sampleAnswer?: string | null | undefined };

/**
 * GradingAnswerCard is the one card an answer is graded on, in the queue and
 * on the paper's own page (T-R11.20): the question with what the student
 * answered, the sample answer, the score, the comment with the ready-made
 * ones, and Previous and Save & next. The page's keys are its own: a digit is
 * the score and Shift+digit the half point above, or an essay's band by the
 * same rule; K and J move without saving; Enter saves and goes on, and in the
 * comment Ctrl+Enter does. A key that is not a score of the question does
 * nothing. Each page says through `onScore`, `onBand` and `onNext` when a
 * mark is written: the queue writes a chosen score at once, the paper's page,
 * which also opens graded papers, only when it goes on. `onNext` names a
 * score typed in the box and not given yet.
 *
 * An answer worth more than 9 points opens with focus in its box. When a save
 * settles with focus lost to the page, focus goes back to the score last
 * given. `opened` says the teacher moved here from another answer, so the card
 * is brought to them.
 *
 * When another answer (`version`) takes the place of the one shown, what was
 * typed in the box and which score was last given go with the old one, and
 * focus leaves its score for the card, so that Enter gives nothing by itself.
 */
export function GradingAnswerCard({
  head,
  shared,
  question,
  version,
  answer,
  notes,
  suggestion,
  points,
  mark,
  comment,
  busy,
  finishReady = false,
  fieldError,
  notice,
  position,
  first,
  tools,
  opened = false,
  className,
  onScore,
  onTyping,
  onBand,
  onComment,
  onMove,
  onNext,
}: Readonly<{
  head: ReactNode;
  /** The passage or recording the question belongs to. */
  shared?: ReactNode;
  question: GradedQuestion;
  /** Which answer to the question this is: its `answerVersion`. */
  version: number;
  answer: Omit<ReviewAnswer, "answerVersion"> | undefined;
  /** What else the page knows of the answer, below the sample. */
  notes?: ReactNode;
  /** The AI's score box, directly above the score. */
  suggestion?: ReactNode;
  points: number | null;
  mark: EssayMark;
  comment: string;
  busy: boolean;
  finishReady?: boolean;
  /** A refused save's message for these marks. */
  fieldError: string | null;
  notice?: ReactNode;
  position: string;
  first: boolean;
  tools?: ReactNode;
  opened?: boolean;
  className?: string;
  onScore: (points: number) => void;
  /** Whether the box holds text that is not given yet. */
  onTyping?: (typing: boolean) => void;
  onBand: (mark: EssayMark) => void;
  onComment: (comment: string) => void;
  onMove: (delta: -1 | 1) => void;
  onNext: (typed?: number) => void;
}>) {
  const { t } = useTranslation();
  const id = useId();
  const card = useRef<HTMLElement>(null);
  const boxOnly =
    question.type !== "essay" && scoreOptions(question.points).length === 0;
  const box = useRef<HTMLInputElement>(null);
  const typed = useRef<number | null | undefined>(undefined);
  const wasBusy = useRef(busy);
  const lastScore = useRef<string | null>(null);
  const essay = question.type === "essay";
  const rubric = useMemo(() => question.rubric ?? [], [question.rubric]);
  const [active, setActive] = useState<{ version: number; criterion: string | null }>({
    version,
    criterion: null,
  });
  const activeCriterion = active.version === version ? active.criterion : null;
  const answered = useRef(version);

  const giveScore = (value: number) => {
    lastScore.current = String(value);
    onScore(value);
  };
  const giveBand = (band: number) => {
    const criterion = nextCriterion(rubric, mark, activeCriterion);
    lastScore.current = `${criterion ?? "band"}:${band}`;
    if (criterion === null) onBand({ ...mark, band });
    else {
      onBand({ ...mark, criteria: { ...mark.criteria, [criterion]: band } });
      focusAfter(card.current, rubric, criterion);
    }
  };
  const goOn = () => {
    const score = typed.current;
    if (score === null) {
      box.current?.focus();
      return;
    }
    typed.current = undefined;
    onTyping?.(false);
    onNext(score);
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const typing = event.target === box.current && event.key === "Enter";
    if (goesOn(event) || (typing && !event.repeat && !event.isComposing)) {
      event.preventDefault();
      goOn();
      return;
    }
    if (!pageKey(event)) return;
    const move = moveKeyEvent(event);
    const score = essay ? bandKeyEvent(event) : scoreKeyEvent(event, question.points);
    if (move === null && score === null) return;
    // An essay's band waits for a save in flight; a score or a move does not.
    if (busy && !(essay && score !== null)) return;
    event.preventDefault();
    if (move !== null) onMove(move);
    else if (essay) giveBand(score!);
    else {
      giveScore(score!);
      focusScore(card.current, score!);
    }
  });
  useEffect(() => {
    const handle = (event: KeyboardEvent) => onKey(event);
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, []);

  const open = useEffectEvent(() => {
    if (opened) {
      const top = card.current?.getBoundingClientRect().top ?? 0;
      if (top < 0 || top > window.innerHeight / 2)
        card.current?.scrollIntoView({ block: "start" });
    }
    if (boxOnly) box.current?.focus({ preventScroll: true });
    else if (opened && adrift(card.current))
      card.current?.focus({ preventScroll: true });
  });
  useEffect(() => open(), []);

  useEffect(() => {
    if (answered.current === version) return;
    answered.current = version;
    typed.current = undefined;
    lastScore.current = null;
    if (adrift(card.current) || onScoreOf(card.current))
      card.current?.focus({ preventScroll: true });
  }, [version]);

  useEffect(() => {
    const settled = wasBusy.current && !busy;
    wasBusy.current = busy;
    if (!settled || !adrift(card.current)) return;
    if (boxOnly) box.current?.focus();
    else focusScore(card.current, lastScore.current);
  }, [busy, boxOnly]);

  const accepted = (question.blanks ?? []).flatMap((blank) =>
    blank.acceptedAnswers.map((text) => ({ key: `${blank.id}:${text}`, text })),
  );
  const snippets = question.points === 1 ? "short" : "essay";
  return (
    <section
      ref={card}
      tabIndex={-1}
      className={cn(
        "bg-card shadow-card flex min-w-0 scroll-mt-20 flex-col overflow-hidden rounded-xl border outline-none",
        className,
      )}
      aria-label={t("grading.answerCard")}
    >
      <div className="space-y-4.5 px-5 py-4.5 max-[767px]:px-4 min-[768px]:min-h-0 min-[768px]:flex-[1_1_auto] min-[768px]:overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {head}
        </div>
        {shared}
        <div>
          <p className="text-muted-foreground mb-1.5 text-xs leading-[18px] font-medium">
            {t("grading.prompt")}
          </p>
          {/* The line height is important: a rich prompt is `.semantic-content`,
              whose own 1.75 is unlayered and beats any utility (F-28). */}
          <div
            className={cn(
              "[&>div>div:first-child]:text-[15px] [&>div>div:first-child]:leading-[1.6]! [&>div>div:first-child]:[text-wrap:pretty]",
              question.type === "short_answer" &&
                "[&>div>div:last-child]:bg-muted [&>div>div:last-child]:rounded-[10px] [&>div>div:last-child]:border-0",
            )}
          >
            <AnswerReview
              question={question}
              answer={answer}
              marks={false}
              shortAnswerPresentation={{ label: t("grading.studentAnswer") }}
            />
          </div>
        </div>
        {accepted.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <span className="text-muted-foreground text-xs">
              {t("grading.accepted")}
            </span>
            {accepted.map(({ key, text }) => (
              <span
                key={key}
                className="bg-success-soft text-success-ink rounded-md px-2 py-0.5 text-xs"
              >
                {text}
              </span>
            ))}
          </div>
        )}
        {question.sampleAnswer && (
          <div className="bg-info-soft text-info-ink rounded-lg p-3">
            <h3 className="text-xs font-medium">{t("review.sampleAnswer")}</h3>
            <p className="mt-1 text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">
              {question.sampleAnswer}
            </p>
          </div>
        )}
        {notes}
        {suggestion}
        {essay ? (
          <EssayBands
            rubric={rubric}
            mark={mark}
            error={fieldError}
            onChange={(next, score) => {
              lastScore.current = score;
              onBand(next);
            }}
            onActive={(criterion) => setActive({ version, criterion })}
          />
        ) : (
          <ScoreField
            version={version}
            max={question.points}
            points={points}
            disabled={busy}
            error={fieldError}
            box={box}
            onScore={giveScore}
            onTyped={(score) => {
              typed.current = score;
              onTyping?.(score !== undefined);
            }}
          />
        )}
        <fieldset disabled={busy} className="space-y-2">
          <label
            htmlFor={`${id}-comment`}
            className="text-muted-foreground block w-full text-xs leading-[18px] font-medium"
          >
            {t("grading.comment")}
          </label>
          <Textarea
            id={`${id}-comment`}
            data-grading-comment=""
            rows={2}
            value={comment}
            placeholder={t("grading.commentPlaceholder")}
            onChange={(event) => onComment(event.target.value)}
            className="bg-background min-h-16 resize-y rounded-[9px] px-3 py-2.5 text-[14px]! leading-[1.5]"
          />
          <div className="flex flex-wrap gap-1.5">
            {[0, 1, 2, 3].map((index) => {
              const text = t(`grading.snippets.${snippets}.${index}`);
              return (
                <Button
                  key={index}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-muted-foreground bg-card! hover:border-ring hover:bg-card! hover:text-foreground h-auto! rounded-full! px-2.5 py-0.75 text-[12.5px]! leading-[normal] font-normal shadow-none"
                  onClick={() => onComment(`${comment.trim()} ${text}.`.trim())}
                >
                  {text}
                </Button>
              );
            })}
          </div>
        </fieldset>
        {notice}
      </div>
      <div
        data-slot="grading-bar"
        className="mt-auto flex flex-wrap items-center justify-between gap-2.5 border-t px-5 py-3 max-[767px]:px-4"
      >
        <span className="text-muted-foreground text-[12.5px]">
          {position}
          <span className="ml-2.5 hidden items-center gap-1 min-[768px]:inline-flex">
            <kbd className="rounded border px-1.25 font-sans text-[11px]">
              {t("grading.previousKey")}
            </kbd>{" "}
            <kbd className="rounded border px-1.25 font-sans text-[11px]">
              {t("grading.nextKey")}
            </kbd>{" "}
            {t("grading.toMove")}
          </span>
        </span>
        <div className="flex flex-wrap gap-2">
          {tools}
          <Button
            variant="outline"
            size="md"
            disabled={busy || first}
            onClick={() => onMove(-1)}
          >
            <ArrowLeft aria-hidden="true" />
            {t("takeTest.previous")}
          </Button>
          <Button
            size="md"
            className="px-4"
            disabled={busy}
            aria-disabled={essay && markBand(rubric, mark) === null && !finishReady}
            // The box keeps focus, so what was typed goes with the press.
            onMouseDown={(event) => event.preventDefault()}
            onClick={goOn}
          >
            {t(finishReady ? "review.finish" : "grading.saveNext")}
            <ArrowRight aria-hidden="true" className="min-[768px]:hidden" />
            <kbd
              aria-hidden="true"
              className="hidden h-4.5 items-center rounded-[5px] border border-current px-1.25 opacity-60 min-[768px]:inline-flex"
            >
              <CornerDownLeft className="size-2.75!" />
            </kbd>
          </Button>
        </div>
      </div>
    </section>
  );
}

/** adrift says focus is on the page around the card or on nothing, as after the control that held it went away. */
function adrift(card: HTMLElement | null): boolean {
  const active = document.activeElement;
  return active === null || active.contains(card);
}

/** onScoreOf says focus is on one of the card's score or band buttons. */
function onScoreOf(card: HTMLElement | null): boolean {
  const active = document.activeElement;
  return card?.contains(active) === true && active?.matches("[data-score]") === true;
}

/**
 * focusScore puts focus on the button of the score just given, else the one
 * chosen, else the card, never on a score that is not the answer's: Enter goes
 * on from there.
 */
function focusScore(card: HTMLElement | null, score: number | string | null) {
  const last =
    score === null
      ? null
      : card?.querySelector<HTMLElement>(`[data-score="${CSS.escape(String(score))}"]`);
  const chosen = card?.querySelector<HTMLElement>('[data-score][aria-pressed="true"]');
  (last ?? chosen ?? card)?.focus();
}
