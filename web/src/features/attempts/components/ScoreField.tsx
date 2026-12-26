import { useId, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { ArrowBigUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import { scoreOptions } from "../gradingKeys";
import { pointsOf } from "../savedSync";

const scored = (value: number, max: number) =>
  Number.isFinite(value) && value >= 0 && value <= max;

/** keyOf is the key of a score's button: its digit, with Shift for the half above, or null for a score no key gives. */
function keyOf(value: number): { digit: number; shift: boolean } | null {
  const digit = Math.floor(value);
  if (value === digit) return { digit, shift: false };
  return value === digit + 0.5 ? { digit, shift: true } : null;
}

/** hintOf says what the keys do for a question worth `max` points, or null where there are none. */
function hintOf(max: number) {
  if (max < 1 || max > 9) return null;
  if (max > 4) return "grading.scoreKeysBox";
  return max < 2 ? "grading.scoreKeysOne" : "grading.scoreKeys";
}

/**
 * ScoreField is where a score is given (T-R11.20): a button for each score up
 * to 9 points, in halves up to 4 points, each with its key; and the box, which
 * holds the exact score and takes any typed one, above 4 points and wherever
 * the score given has no button. Above 9 points it is the box alone. A typed
 * score is given on leaving the box, and `typed` reports it as it is typed, or
 * null for text that is no score, so Enter can give it at once. Text not given
 * yet goes when another answer (`version`) takes the place of the one shown.
 */
export function ScoreField({
  version,
  max,
  points,
  disabled,
  error,
  box,
  onScore,
  onTyped,
}: Readonly<{
  version: number;
  max: number;
  points: number | null;
  disabled: boolean;
  error: string | null;
  box: Ref<HTMLInputElement>;
  onScore: (points: number) => void;
  onTyped: (typed: number | null | undefined) => void;
}>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const id = useId();
  const figure = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
    useGrouping: false,
  });
  const written = points === null ? "" : figure.format(points);
  const [text, setText] = useState(written);
  const [shown, setShown] = useState({ points, version });
  if (points !== shown.points || version !== shown.version) {
    setShown({ points, version });
    setText(written);
  }
  const choices = scoreOptions(max);
  const boxed = max > 4 || (points !== null && !choices.includes(points));
  const invalid = text.trim() !== "" && !scored(pointsOf(text), max);
  const hint = hintOf(max);

  const type = (next: string) => {
    setText(next);
    const value = pointsOf(next);
    if (next.trim() === "" || value === points) onTyped(undefined);
    else onTyped(scored(value, max) ? value : null);
  };
  const step = (by: number) => {
    const from = pointsOf(text);
    const next = Math.min(max, Math.max(0, (Number.isFinite(from) ? from : 0) + by));
    type(figure.format(next));
  };
  const settle = () => {
    if (invalid) return;
    onTyped(undefined);
    if (text.trim() === "") setText(written);
    else if (pointsOf(text) !== points) onScore(pointsOf(text));
  };

  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="text-muted-foreground mb-2 text-xs leading-[18px] font-medium">
        {t("grading.scoreLabel")}
      </legend>
      <div className="flex flex-wrap items-center gap-2 max-[767px]:gap-1.5">
        {choices.map((value) => {
          const key = keyOf(value);
          return (
            <Button
              key={value}
              type="button"
              variant={points === value ? "default" : "outline"}
              aria-pressed={points === value}
              aria-label={t("grading.score", { count: value })}
              data-score={value}
              className={cn(
                "h-11 gap-2 rounded-[9px] text-[15px] font-semibold tabular-nums",
                choices.length > 5
                  ? "min-w-11 px-2.5 max-[767px]:px-2"
                  : "min-w-16 px-3.5",
              )}
              onClick={() => onScore(value)}
            >
              {figure.format(value)}
              {key && (
                <kbd
                  aria-hidden="true"
                  className="inline-flex h-4.5 items-center gap-px rounded-[5px] border border-current px-1.25 font-sans text-[10.5px] font-medium opacity-60 max-[767px]:hidden"
                >
                  {key.shift && (
                    <ArrowBigUp className="size-2.75!" strokeWidth={2.25} />
                  )}
                  {key.digit}
                </kbd>
              )}
            </Button>
          );
        })}
        {boxed && (
          <span className="text-muted-foreground inline-flex items-center gap-2 text-[14px]">
            <Input
              ref={box}
              id={`${id}-box`}
              inputMode="decimal"
              autoComplete="off"
              aria-label={t("grading.numberScore", { max })}
              aria-invalid={invalid}
              aria-describedby={invalid ? `${id}-range` : undefined}
              className="text-foreground h-11 w-16 rounded-[9px] text-center text-[15px] font-semibold tabular-nums"
              value={text}
              onFocus={(event) => event.target.select()}
              onChange={(event) => type(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                event.preventDefault();
                step(event.key === "ArrowUp" ? 0.5 : -0.5);
              }}
              onBlur={settle}
            />
            <span aria-hidden="true">/ {figure.format(max)}</span>
          </span>
        )}
      </div>
      {invalid && (
        <p id={`${id}-range`} className="text-danger-ink text-sm">
          {t("grading.scoreRange", { max: figure.format(max) })}
        </p>
      )}
      {error !== null && (
        <p role="alert" className="text-danger-ink text-sm">
          {error}
        </p>
      )}
      {hint && (
        <p className="text-muted-foreground text-[12.5px] max-[767px]:hidden">
          {t(hint, { n: Math.floor(max) })}
        </p>
      )}
    </fieldset>
  );
}
