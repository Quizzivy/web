import { useTranslation } from "react-i18next";
import { DateField } from "@/components/shared/form/fields/DateField";
import { Labelled } from "@/components/shared/form/Labelled";
import { Segmented } from "@/components/ui/segmented";
import type { PaceSettings } from "../api";
import { dayAfterWeeks, PACES, shortDay } from "../pace";

/** PaceFields sets when a class starts a course of `units` units and at what pace, with the day the last unit opens when one opens a week. */
export function PaceFields({
  value,
  units,
  onChange,
}: Readonly<{
  value: PaceSettings;
  units: number;
  onChange: (value: PaceSettings) => void;
}>) {
  const { t } = useTranslation();
  const weekly = value.pace === "unit_per_week";
  return (
    <>
      <Labelled label={t("courses.assign.start")}>
        {(field) => (
          <DateField
            {...field}
            label={t("courses.assign.start")}
            value={value.startsOn}
            onChange={(startsOn) => {
              if (startsOn !== "") onChange({ ...value, startsOn });
            }}
          />
        )}
      </Labelled>
      <div className="flex flex-col gap-1.75">
        <span className="text-sm font-medium">{t("courses.assign.pace")}</span>
        <Segmented
          label={t("courses.assign.pace")}
          fill
          value={value.pace}
          options={PACES.map((pace) => ({
            value: pace,
            label: t(`courses.assign.paces.${pace}`),
          }))}
          onChange={(next) => {
            const pace = PACES.find((one) => one === next);
            if (pace !== undefined) onChange({ ...value, pace });
          }}
        />
        <p aria-live="polite" className="text-muted-fg text-meta text-pretty">
          {t(weekly ? "courses.assign.weekHint" : "courses.assign.selfHint")}
          {weekly && units > 1
            ? ` ${t("courses.assign.lastUnit", {
                n: units,
                date: shortDay(dayAfterWeeks(value.startsOn, units - 1)),
              })}`
            : ""}
        </p>
      </div>
    </>
  );
}
