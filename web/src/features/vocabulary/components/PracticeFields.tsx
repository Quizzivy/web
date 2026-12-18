import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import type { PracticeSettings } from "../api";

const PER_DAY = [
  5, 10, 15, 20,
] as const satisfies readonly PracticeSettings["newWordsPerDay"][];

/** PracticeFields sets how a class practises a list of `words` words: new ones a day, with the days they take, and the reminder in the app. */
export function PracticeFields({
  value,
  words,
  onChange,
}: Readonly<{
  value: PracticeSettings;
  words: number;
  onChange: (value: PracticeSettings) => void;
}>) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <>
      <div className="flex flex-col gap-1.75">
        <span className="text-sm font-medium">{t("vocabulary.assign.perDay")}</span>
        <Segmented
          label={t("vocabulary.assign.perDay")}
          fill
          value={String(value.newWordsPerDay)}
          options={PER_DAY.map((count) => ({
            value: String(count),
            label: String(count),
          }))}
          onChange={(next) => {
            const newWordsPerDay = PER_DAY.find((count) => String(count) === next);
            if (newWordsPerDay !== undefined) onChange({ ...value, newWordsPerDay });
          }}
        />
        {words === 0 ? null : (
          <p aria-live="polite" className="text-muted-fg text-meta text-pretty">
            {t("vocabulary.assign.perDayHint", {
              perDay: value.newWordsPerDay,
              words,
              count: Math.ceil(words / value.newWordsPerDay),
            })}
          </p>
        )}
      </div>
      <div className="flex items-center gap-3.5">
        <label htmlFor={id} className="min-w-0 flex-1">
          <span className="text-ui block font-medium">
            {t("vocabulary.assign.reminder")}
          </span>
          <span id={`${id}-hint`} className="text-muted-fg text-meta block text-pretty">
            {t("vocabulary.assign.reminderHint")}
          </span>
        </label>
        <Switch
          id={id}
          aria-label={t("vocabulary.assign.reminder")}
          aria-describedby={`${id}-hint`}
          checked={value.dailyReminder}
          onCheckedChange={(dailyReminder) => onChange({ ...value, dailyReminder })}
        />
      </div>
    </>
  );
}
