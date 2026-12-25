import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Table2, Timer, TimerOff } from "lucide-react";
import { DateTimeField } from "@/components/shared/DateTimeField";
import { NumberStepper } from "@/components/shared/form/NumberStepper";
import { Segmented } from "@/components/ui/segmented";
import { ListeningOverrun } from "@/features/assignments/components/wizard/ListeningOverrun";
import { RuleGroup, RuleRow } from "@/features/assignments/components/wizard/RuleGroup";
import type { AssignmentDraft } from "@/features/assignments/draft";
import {
  GRADEBOOK_CATEGORIES,
  WEIGHT_MAX,
  WEIGHT_STEP,
  categoryLabel,
  type GradebookValues,
} from "@/features/assignments/gradebook";
import { windowIsValid } from "@/features/assignments/wizardValues";

const PRESETS = [30, 45, 60];
const CUSTOM = "custom";

/** SchedulePatch is the part of a draft the Schedule step changes. */
export type SchedulePatch = Partial<
  Pick<
    AssignmentDraft,
    "opensAt" | "closesAt" | "mode" | "durationMinutes" | "maxAttempts" | "gradebook"
  >
>;

type Props = Readonly<{
  draft: AssignmentDraft;
  onChange: (patch: SchedulePatch) => void;
}>;

/**
 * ScheduleStep is the wizard's "When can they take it?": the window in the
 * teacher's zone, the mode, the time limit as 30, 45 or 60 minutes or a
 * custom value from 1 to 600 in steps of 5, the attempts per student
 * from 1 to 99, and how the assignment counts in the gradebook (DG-93).
 */
export function ScheduleStep({ draft, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-3.5">
      <h2 className="text-md font-semibold">{t("assignments.wizard.scheduleTitle")}</h2>
      <WindowFields draft={draft} onChange={onChange} />
      <TimingRules draft={draft} onChange={onChange} />
      <GradebookRules
        value={draft.gradebook}
        onChange={(gradebook) => onChange({ gradebook })}
      />
    </div>
  );
}

/** WindowFields is the window's opening and closing in WINDOW_ZONE, with the error a close before the opening raises. */
export function WindowFields({ draft, onChange }: Props) {
  const { t } = useTranslation();
  const opensId = useId();
  const closesId = useId();
  const errorId = useId();
  const invalid = !windowIsValid(draft);
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={opensId} className="text-meta font-medium">
            {t("assignments.wizard.opens")}
          </label>
          <DateTimeField
            id={opensId}
            label={t("assignments.wizard.opens")}
            value={draft.opensAt}
            onChange={(opensAt) => onChange({ opensAt })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={closesId} className="text-meta font-medium">
            {t("assignments.wizard.closes")}
          </label>
          <DateTimeField
            id={closesId}
            label={t("assignments.wizard.closes")}
            value={draft.closesAt}
            onChange={(closesAt) => onChange({ closesAt })}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
          />
        </div>
      </div>
      {invalid && (
        <p id={errorId} role="alert" className="text-danger-ink text-sm">
          {t("assignments.wizard.windowInvalid")}
        </p>
      )}
    </>
  );
}

/**
 * TimingRules is the mode, the time limit, as a preset or a custom value,
 * and the attempts per student. Under flexible the time limit is not asked
 * and the draft keeps its minutes, so a switch back to strict finds them
 * (F1). `modeLocked`, once the assignment has attempts, rests the mode and
 * its line says why.
 */
export function TimingRules({
  draft,
  onChange,
  modeLocked = false,
}: Props & Readonly<{ modeLocked?: boolean }>) {
  const { t } = useTranslation();
  const [custom, setCustom] = useState(!PRESETS.includes(draft.durationMinutes));
  const minutes = (count: number) => t("assignments.wizard.minutes", { count });
  const modeHintId = useId();
  const flexible = draft.mode === "flexible";
  const modeHint = () => {
    if (modeLocked) return t("assignments.wizard.modeLockedAttempts");
    return t(
      flexible
        ? "assignments.wizard.modeFlexibleHint"
        : "assignments.wizard.modeStrictHint",
    );
  };
  const attemptsHint = () => {
    if (draft.maxAttempts <= 1) return t("assignments.wizard.attemptsOne");
    return t(
      flexible
        ? "assignments.wizard.attemptsManyFlexible"
        : "assignments.wizard.attemptsMany",
    );
  };
  return (
    <RuleGroup icon={Timer} title={t("assignments.wizard.timeAndAttempts")}>
      <RuleRow
        label={t("assignments.wizard.mode")}
        hint={modeHint()}
        hintId={modeHintId}
        locked={modeLocked}
      >
        <Segmented
          fill
          size="lg"
          label={t("assignments.wizard.mode")}
          value={draft.mode}
          options={[
            {
              value: "strict",
              label: t("assignments.wizard.modeStrict"),
              icon: Timer,
              disabled: modeLocked,
              describedBy: modeHintId,
            },
            {
              value: "flexible",
              label: t("assignments.wizard.modeFlexible"),
              icon: TimerOff,
              disabled: modeLocked,
              describedBy: modeHintId,
            },
          ]}
          onChange={(value) =>
            onChange({ mode: value === "flexible" ? "flexible" : "strict" })
          }
        />
      </RuleRow>
      {!flexible && (
        <TimeLimitRow
          draft={draft}
          onChange={onChange}
          custom={custom}
          onCustom={setCustom}
          minutes={minutes}
        />
      )}
      <RuleRow inline label={t("assignments.wizard.attempts")} hint={attemptsHint()}>
        <NumberStepper
          label={t("assignments.wizard.attempts")}
          value={draft.maxAttempts}
          min={1}
          max={99}
          onChange={(maxAttempts) => onChange({ maxAttempts })}
        />
      </RuleRow>
    </RuleGroup>
  );
}

/**
 * TimeLimitRow is the strict time limit: a preset, or a custom value from 1
 * to 600 minutes. It says so when the test's recordings outlast it.
 */
function TimeLimitRow({
  draft,
  onChange,
  custom,
  onCustom,
  minutes,
}: Props &
  Readonly<{
    custom: boolean;
    onCustom: (custom: boolean) => void;
    minutes: (count: number) => string;
  }>) {
  const { t } = useTranslation();
  return (
    <RuleRow
      label={t("assignments.wizard.timeLimit")}
      hint={t("assignments.wizard.timeLimitHint")}
    >
      <span className="flex flex-col gap-2">
        <Segmented
          fill
          size="lg"
          label={t("assignments.wizard.timeLimit")}
          value={custom ? CUSTOM : String(draft.durationMinutes)}
          options={[
            ...PRESETS.map((value) => ({
              value: String(value),
              label: minutes(value),
            })),
            { value: CUSTOM, label: t("assignments.wizard.custom") },
          ]}
          onChange={(value) => {
            if (value === CUSTOM) {
              onCustom(true);
              return;
            }
            onCustom(false);
            onChange({ durationMinutes: Number(value) });
          }}
        />
        {custom && (
          <span className="flex flex-wrap items-center gap-2.5">
            <NumberStepper
              label={t("assignments.wizard.timeLimit")}
              value={draft.durationMinutes}
              min={1}
              max={600}
              step={5}
              format={minutes}
              onChange={(durationMinutes) => onChange({ durationMinutes })}
            />
            <span className="text-muted-fg text-meta">
              {t("assignments.wizard.customRange")}
            </span>
          </span>
        )}
        <ListeningOverrun draft={draft} />
      </span>
    </RuleRow>
  );
}

/**
 * GradebookRules is the "Gradebook" group of the wizard and of its Settings
 * dialog (DG-93): what the assignment counts as, test or homework, and its
 * weight from 0 to 100 in steps of 5, drawn with "%". A weight of 0 keeps the
 * column in the gradebook and out of the final grade, as the line says.
 */
export function GradebookRules({
  value,
  onChange,
}: Readonly<{
  value: GradebookValues;
  onChange: (value: GradebookValues) => void;
}>) {
  const { t } = useTranslation();
  return (
    <RuleGroup icon={Table2} title={t("gradebook.title")}>
      <RuleRow label={t("gradebook.countsAs")} hint={t("gradebook.countsHint")}>
        <Segmented
          fill
          size="lg"
          label={t("gradebook.countsAs")}
          value={value.category}
          options={GRADEBOOK_CATEGORIES.map((category) => ({
            value: category,
            label: categoryLabel(category, t),
          }))}
          onChange={(category) =>
            onChange({
              ...value,
              category: category === "homework" ? "homework" : "test",
            })
          }
        />
      </RuleRow>
      <RuleRow inline label={t("gradebook.weight")} hint={t("gradebook.weightHint")}>
        <NumberStepper
          label={t("gradebook.weight")}
          value={value.weight}
          min={0}
          max={WEIGHT_MAX}
          step={WEIGHT_STEP}
          format={(weight) => t("gradebook.percent", { value: weight })}
          onChange={(weight) => onChange({ ...value, weight })}
        />
      </RuleRow>
    </RuleGroup>
  );
}
