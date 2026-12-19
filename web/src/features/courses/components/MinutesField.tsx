import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { digitsOf, typedValue } from "@/components/shared/form/stepperValue";
import { Input } from "@/components/ui/input";
import { MOST_MINUTES } from "../lessonDraft";

/**
 * MinutesField is how many minutes a reading takes: the estimate from its
 * length, until the teacher types a number of their own from 1 to 240. Under
 * it is where the number comes from, and a way back to the estimate. An
 * emptied field goes back to the estimate too, once it is left.
 */
export function MinutesField({
  minutes,
  estimate,
  onChange,
}: Readonly<{
  minutes: number | null;
  estimate: number | null;
  onChange: (minutes: number | null) => void;
}>) {
  const { t } = useTranslation();
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const hint = `${id}-hint`;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {t("courses.editor.minutes")}
      </label>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        maxLength={3}
        aria-describedby={estimate === null ? undefined : hint}
        value={typed ?? String(minutes ?? estimate ?? "")}
        className="h-9.5 w-24 tabular-nums max-[767px]:h-11"
        onChange={(event) => {
          const digits = digitsOf(event.target.value);
          setTyped(digits);
          onChange(typedValue(digits, 1, MOST_MINUTES));
        }}
        onBlur={() => setTyped(null)}
      />
      {estimate === null ? null : (
        <p id={hint} className="text-muted-fg text-meta">
          {t(
            minutes === null
              ? "courses.editor.minutesEstimate"
              : "courses.editor.minutesSet",
            { count: estimate },
          )}
          {minutes === null ? null : (
            <>
              {" "}
              <button
                type="button"
                className="text-fg underline underline-offset-2"
                onClick={() => {
                  setTyped(null);
                  onChange(null);
                }}
              >
                {t("courses.editor.useEstimate")}
              </button>
            </>
          )}
        </p>
      )}
    </div>
  );
}
