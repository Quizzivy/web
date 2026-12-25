import { useId, useState, type ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  Check,
  Eye,
  FileText,
  Lock,
  MessageSquareText,
  Minus,
  Pencil,
  ShieldCheck,
  Table2,
  type LucideIcon,
} from "lucide-react";
import { Callout } from "@/components/shared/Callout";
import {
  DialogShell,
  DialogShellBody,
  DialogShellFooter,
  DialogShellHeader,
} from "@/components/shared/form/DialogShell";
import { ChipsField } from "@/components/shared/form/fields/ChipsField";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useCan } from "@/features/auth/permissions";
import { fetchClasses } from "@/features/classes/api";
import type { TestVersion } from "@/features/tests/api";
import { ApiError } from "@/lib/api/errors";
import { formatMoment } from "@/lib/i18n/datetime";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import { updateAssignment, type Assignment } from "../api";
import { draftOf, type AssignmentDraft } from "../draft";
import { categoryLabel } from "../gradebook";
import { settingsBody, windowMoved, type SettingsGroup } from "../settingsBody";
import type { statusAt } from "../status";
import { windowIsValid, type RulesPatch } from "../wizardValues";
import {
  IntegrityRules,
  OrderRules,
  ResultRules,
  StudentNoteField,
} from "./wizard/RulesStep";
import {
  GradebookRules,
  TimingRules,
  WindowFields,
  type SchedulePatch,
} from "./wizard/ScheduleStep";
import { GradebookDialog } from "./GradebookDialog";

type Status = ReturnType<typeof statusAt>;
type Pill = { on: boolean; text: string };
type Row = {
  label: string;
  value: ReactNode;
  sub?: string | null;
  note?: string;
  pill?: Pill;
};

const ICONS: Record<SettingsGroup, LucideIcon> = {
  timing: FileText,
  window: CalendarClock,
  integrity: ShieldCheck,
  results: Eye,
  gradebook: Table2,
  note: MessageSquareText,
};

/**
 * COLUMNS are the tab's two stacks, by purpose (web issue 220, "Assignment
 * Settings Balance"): what students get and when, then the rules during and
 * after the test. Their order is also the one-column order below 48rem.
 */
const COLUMNS: readonly (readonly SettingsGroup[])[] = [
  ["timing", "window", "note"],
  ["integrity", "results", "gradebook"],
];

/**
 * SettingsGroups is the assignment's Settings tab: Test & timing, Window,
 * Integrity, Results, Gradebook (DG-93) and the note to students (DG-71),
 * each a card whose Edit opens the wizard's own controls for that group
 * (DG-162). Gradebook never locks and saves through GradebookDialog. Test & timing is
 * locked while the assignment is open (DG-65), and Window once it is closed,
 * since a closed assignment's close moves only through Extend or a reopening,
 * which keep the reason (DG-160): a locked card shows a Lock pill with its
 * reason in place of Edit. Both stay locked on a course's test, whose course
 * decides them (T-R10.8b). The mode is a row of Test & timing and locks with
 * it; once any attempt exists (`started`) the dialog rests the mode and says
 * why, as the server refuses the change too (F1). Editing needs
 * `teaching.assignments.write`.
 *
 * From 48rem of the tab's width the cards sit in two columns that start and
 * end together: the last card of each column grows, so the shorter column's
 * reaches the other's bottom, its rows at its top. Below, one column.
 */
export function SettingsGroups({
  a,
  version,
  status,
  started = false,
}: Readonly<{
  a: Assignment;
  version: TestVersion | undefined;
  status: Status;
  started?: boolean;
}>) {
  const { t } = useTranslation();
  const write = useCan("teaching.assignments.write");
  const [editing, setEditing] = useState<SettingsGroup | null>(null);
  const rows = useRows(a, version, status === "closed");
  return (
    <>
      <div className="@container/settings">
        <div className="grid gap-3 @min-[48rem]/settings:grid-cols-2">
          {COLUMNS.map((column) => (
            <div key={column[0]} className="flex min-w-0 flex-col gap-3">
              {column.map((group) => (
                <SettingsCard
                  key={group}
                  icon={ICONS[group]}
                  title={t(`assignmentDetail.settings.${group}.title`)}
                  hint={t(`assignmentDetail.settings.${group}.hint`)}
                  locked={lockReason(group, status, a.courseLesson !== undefined)}
                  onEdit={write ? () => setEditing(group) : null}
                  rows={rows[group]}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      {editing === "gradebook" && (
        <GradebookDialog
          assignment={a}
          initial={a.gradebook}
          onClose={() => setEditing(null)}
        />
      )}
      {editing !== null && editing !== "gradebook" && (
        <SettingsEditDialog
          key={editing}
          a={a}
          version={version}
          group={editing}
          status={status}
          started={started}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function lockReason(group: SettingsGroup, status: Status, ofCourse: boolean) {
  if (ofCourse && (group === "timing" || group === "window"))
    return "lockedCourse" as const;
  if (group === "timing" && status === "open") return "locked" as const;
  if (group === "window" && status === "closed") return "lockedClosed" as const;
  return null;
}

function SettingsCard({
  icon: Icon,
  title,
  hint,
  locked,
  onEdit,
  rows,
}: Readonly<{
  icon: LucideIcon;
  title: string;
  hint: string;
  locked: ReturnType<typeof lockReason>;
  onEdit: (() => void) | null;
  rows: readonly Row[];
}>) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={title}
      className="bg-card shadow-card @container/card min-w-0 overflow-hidden rounded-xl border last:flex-1"
    >
      <div className="flex items-center gap-2.5 border-b py-3 pr-3 pl-4">
        <span className="bg-muted grid size-7 flex-none place-items-center rounded-[0.4375rem]">
          <Icon aria-hidden="true" className="size-3.75" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{title}</span>
          <span className="text-muted-fg text-meta block">{hint}</span>
        </span>
        {locked !== null ? (
          <span
            title={t(`assignmentDetail.settings.${locked}`)}
            className="text-muted-fg inline-flex flex-none items-center gap-1.25 text-xs whitespace-nowrap"
          >
            <Lock aria-hidden="true" className="size-3.25" />
            {t("assignmentDetail.settings.lockedPill")}
            <span className="sr-only">
              : {t(`assignmentDetail.settings.${locked}`)}
            </span>
          </span>
        ) : (
          onEdit !== null && (
            <Button
              variant="outline"
              size="sm"
              className="h-7.5 flex-none px-2.5"
              aria-label={t("assignmentDetail.settings.editLabel", { group: title })}
              onClick={onEdit}
            >
              <Pencil aria-hidden="true" />
              {t("assignmentDetail.settings.edit")}
            </Button>
          )
        )}
      </div>
      <dl>
        {rows.map((row, index) => (
          <div
            key={row.label}
            className={cn(
              "grid items-baseline gap-y-0.5 px-4 py-3 @min-[22rem]/card:grid-cols-[9rem_minmax(0,1fr)] @min-[22rem]/card:gap-x-4 @min-[22rem]/card:gap-y-1",
              index > 0 && "border-t",
            )}
          >
            <dt className="text-muted-fg text-sm">{row.label}</dt>
            <dd className="flex min-w-0 flex-col gap-0.5">
              <span className="text-ui flex flex-wrap items-center gap-2 font-medium [overflow-wrap:anywhere]">
                {row.pill && <SettingPill pill={row.pill} />}
                {row.value}
              </span>
              {row.sub && <span className="text-muted-fg text-meta">{row.sub}</span>}
              {row.note && (
                <span className="text-muted-fg text-meta text-pretty">{row.note}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function AssignedTo({ a }: Readonly<{ a: Assignment }>) {
  const { t } = useTranslation();
  const { classes, students } = a.targets;
  if (classes.length === 0 && students.length === 0)
    return <>{t("assignments.detail.noTargets")}</>;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {classes.map((c) => (
        <Link
          key={c.id}
          to={`/teacher/classes/${c.id}`}
          className="underline-offset-2 hover:underline"
        >
          {c.name}
        </Link>
      ))}
      {students.length > 0 && (
        <span className="text-muted-fg font-normal">
          {t("assignments.detail.extraStudents", { count: students.length })}
        </span>
      )}
    </span>
  );
}

function SettingPill({ pill }: Readonly<{ pill: Pill }>) {
  const Icon = pill.on ? Check : Minus;
  return (
    <span
      className={cn(
        "inline-flex h-5.5 items-center gap-1.25 rounded-full px-2 text-xs font-medium",
        pill.on ? "bg-success-soft text-success-ink" : "bg-muted text-muted-fg",
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      {pill.text}
    </span>
  );
}

/**
 * modeRows is the mode, with the time limit under it under strict: a flexible
 * assignment stores its minutes and does not apply them (F1).
 */
function modeRows(a: Assignment, t: TFunction): Row[] {
  if (a.mode === "flexible")
    return [
      {
        label: t("assignments.wizard.mode"),
        value: t("assignments.wizard.modeFlexible"),
        sub: t("assignmentDetail.settings.timing.modeFlexibleSub"),
      },
    ];
  return [
    {
      label: t("assignments.wizard.mode"),
      value: t("assignments.wizard.modeStrict"),
      sub: t("assignmentDetail.settings.timing.modeStrictSub"),
    },
    {
      label: t("assignments.wizard.timeLimit"),
      value: t("assignments.minutes", { count: a.durationMinutes }),
      sub: t("assignmentDetail.settings.timing.timerSub"),
    },
  ];
}

/** leavingRow is the leaving rule as applied: under flexible, recorded and told, with no limit (F1). */
function leavingRow(
  integrity: Assignment["integrity"],
  mode: Assignment["mode"],
  t: TFunction,
): Row {
  const label = t("assignments.wizard.leaving");
  if (mode === "flexible")
    return {
      label,
      value: t("assignmentDetail.settings.integrity.leavingFlexible", {
        seconds: Math.round(integrity.minAwayMs / 1000),
      }),
      sub: t("assignmentDetail.settings.integrity.leavingFlexibleSub"),
    };
  return {
    label,
    value:
      integrity.maxFocusLoss === 0
        ? t("assignments.detail.focusUnlimited")
        : t(`assignments.detail.focusLimit.${integrity.onLimitExceeded}`, {
            count: Math.max(0, integrity.maxFocusLoss),
          }),
  };
}

function useRows(
  a: Assignment,
  version: TestVersion | undefined,
  closed: boolean,
): Record<SettingsGroup, Row[]> {
  const { t } = useTranslation();
  const locale = useLocale();
  const on = (value: boolean, yes: string, no: string): Pill => ({
    on: value,
    text: value ? yes : no,
  });
  const shown = t("assignmentDetail.settings.shown");
  const hidden = t("assignmentDetail.settings.hidden");
  const release = t(
    a.review.release === "after_close"
      ? "assignments.wizard.releaseAfterClose"
      : "assignments.wizard.releaseOnSubmit",
  );
  const closedEarly =
    a.window.closedAt != null &&
    new Date(a.window.closedAt).getTime() < new Date(a.window.closesAt).getTime();
  const { integrity, review } = a;
  return {
    timing: [
      {
        label: t("assignments.detail.test"),
        value:
          version === undefined ? (
            a.testTitle
          ) : (
            <Link
              to={`/teacher/tests/${a.testId}`}
              className="underline-offset-2 hover:underline"
            >
              {a.testTitle}
            </Link>
          ),
        sub:
          version === undefined
            ? t("assignments.detail.versionOnly", { version: a.testVersion })
            : t("assignments.detail.versionMeta", {
                questions: version.questionCount,
                points: version.totalPoints,
                audio: version.audioCount,
                manual: version.manualCount,
                version: version.version,
              }),
        note: t(
          closed ? "assignments.detail.pinnedClosed" : "assignments.detail.pinned",
          {
            version: a.testVersion,
          },
        ),
      },
      ...modeRows(a, t),
      {
        label: t("assignments.detail.attempts"),
        value:
          a.maxAttempts === 1
            ? t("assignments.detail.attemptsOne")
            : t("assignments.detail.attemptsMany", { count: a.maxAttempts }),
      },
      {
        label: t("assignments.wizard.order"),
        value: [
          a.shuffleQuestions
            ? t("assignmentDetail.settings.timing.questionsShuffled")
            : t("assignmentDetail.settings.timing.questionsInOrder"),
          a.shuffleOptions
            ? t("assignmentDetail.settings.timing.optionsShuffled")
            : t("assignmentDetail.settings.timing.optionsInOrder"),
        ].join(" · "),
      },
    ],
    window: [
      {
        label: t("assignments.wizard.opens"),
        value: formatMoment(a.window.opensAt, locale),
      },
      closedEarly
        ? {
            label: t("assignments.wizard.closes"),
            value: formatMoment(a.window.closedAt ?? a.window.closesAt, locale),
            sub: t("assignmentDetail.settings.window.closedEarly", {
              planned: formatMoment(a.window.closesAt, locale),
            }),
          }
        : {
            label: t("assignments.wizard.closes"),
            value: formatMoment(a.window.closesAt, locale),
            sub: t("assignmentDetail.settings.window.closesSub"),
          },
      {
        label: t("assignmentDetail.settings.window.assignedTo"),
        value: <AssignedTo a={a} />,
        sub: t("assignmentDetail.settings.window.students", {
          count: a.targetCount ?? 0,
        }),
      },
    ],
    integrity: [
      {
        label: t("assignments.detail.fullscreen"),
        value: "",
        pill: on(
          integrity.requireFullscreen,
          t("assignments.detail.required"),
          t("assignments.detail.notRequired"),
        ),
      },
      leavingRow(integrity, a.mode, t),
      {
        label: t("assignments.detail.copyPaste"),
        value: "",
        pill: on(
          integrity.blockCopyPaste,
          t("assignments.detail.blocked"),
          t("assignments.detail.allowed"),
        ),
      },
      {
        label: t("assignments.wizard.away"),
        value: t("assignments.wizard.seconds", {
          count: Math.round(integrity.minAwayMs / 1000),
        }),
      },
    ],
    results: [
      {
        label: t("assignments.wizard.score"),
        value: review.showScore ? release : "",
        pill: on(review.showScore, shown, hidden),
      },
      {
        label: t("assignments.wizard.correct"),
        value: review.showCorrectAnswers ? release : "",
        pill: on(review.showCorrectAnswers, shown, hidden),
      },
      {
        label: t("assignments.wizard.explanations"),
        value: "",
        pill: on(review.showExplanations, shown, hidden),
      },
      {
        label: t("assignments.wizard.classAverage"),
        value: "",
        pill: on(review.showClassAverage ?? false, shown, hidden),
      },
    ],
    gradebook: [
      {
        label: t("gradebook.countsAs"),
        value: categoryLabel(a.gradebook.category, t),
        sub: t("gradebook.countsHint"),
      },
      {
        label: t("gradebook.weight"),
        value: t("gradebook.percent", { value: a.gradebook.weight }),
        sub:
          a.gradebook.weight === 0
            ? t("assignmentDetail.settings.gradebook.zeroSub")
            : t("assignmentDetail.settings.gradebook.weightSub"),
      },
    ],
    note: [
      {
        label: t("assignmentDetail.settings.note.label"),
        value: a.studentNote ?? t("assignmentDetail.settings.note.none"),
      },
    ],
  };
}

function SettingsEditDialog({
  a,
  version,
  group,
  status,
  started,
  onClose,
}: Readonly<{
  a: Assignment;
  version: TestVersion | undefined;
  group: SettingsGroup;
  status: Status;
  started: boolean;
  onClose: () => void;
}>) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [draft, setDraft] = useState<AssignmentDraft>(() =>
    draftOf(a, version ? [version] : []),
  );
  const [error, setError] = useState<string | null>(null);
  const title = t(`assignmentDetail.settings.${group}.title`);
  const save = useMutation({
    mutationFn: () => updateAssignment(a.id, settingsBody(group, a, draft, status)),
    onSuccess: async (saved) => {
      client.setQueryData(["teacher-assignment", a.id], saved);
      toast(t("assignmentDetail.settings.saved", { group: title }));
      onClose();
      await client.invalidateQueries({ queryKey: ["teacher-assignments"] });
    },
    onError: (cause) =>
      setError(cause instanceof ApiError ? cause.message : t("common.actionFailed")),
  });
  const patch = (change: RulesPatch | SchedulePatch) =>
    setDraft((current) => merge(current, change));
  const invalid = group === "window" && !windowIsValid(draft);
  return (
    <DialogShell
      open
      width={560}
      onOpenChange={(open) => {
        if (!open && !save.isPending) onClose();
      }}
    >
      <DialogShellHeader
        title={t("assignmentDetail.settings.editTitle", { group: title })}
        description={t(`assignmentDetail.settings.${group}.hint`)}
        icon={Pencil}
      />
      <DialogShellBody>
        <GroupControls
          group={group}
          a={a}
          started={started}
          draft={draft}
          onChange={patch}
          onDraft={setDraft}
        />
        {group === "window" && status !== "draft" && !invalid && (
          <TellsStudents a={a} draft={draft} />
        )}
        {error !== null && (
          <Callout tone="danger" announce>
            {error}
          </Callout>
        )}
      </DialogShellBody>
      <DialogShellFooter>
        <Button
          variant="outline"
          aria-disabled={save.isPending || undefined}
          onClick={() => {
            if (!save.isPending) onClose();
          }}
        >
          {t("common.cancel")}
        </Button>
        <Button
          disabled={invalid}
          aria-disabled={save.isPending || undefined}
          onClick={() => {
            if (save.isPending) return;
            setError(null);
            save.mutate();
          }}
        >
          {t("assignmentDetail.settings.save")}
        </Button>
      </DialogShellFooter>
    </DialogShell>
  );
}

/**
 * TellsStudents says, before a save that moves the window, how many students
 * hear of it. The count is of the students the assignment has, so it is left
 * out once the classes change with the dates.
 */
function TellsStudents({
  a,
  draft,
}: Readonly<{ a: Assignment; draft: AssignmentDraft }>) {
  const { t } = useTranslation();
  const count = Math.max(0, (a.targetCount ?? 0) - (a.submittedCount ?? 0));
  const classes = new Set(a.targets.classes.map((c) => c.id));
  const sameClasses =
    classes.size === draft.classes.length &&
    draft.classes.every((c) => classes.has(c.id));
  const told = windowMoved(a, draft) && !(sameClasses && count === 0);
  return (
    <p aria-live="polite" className="text-muted-fg text-meta empty:hidden">
      {told &&
        (sameClasses
          ? t("assignmentDetail.settings.window.tellsCount", { count })
          : t("assignmentDetail.settings.window.tells"))}
    </p>
  );
}

function merge(
  current: AssignmentDraft,
  change: RulesPatch | SchedulePatch,
): AssignmentDraft {
  const { review, integrity, ...rest } = change as RulesPatch;
  return {
    ...current,
    ...rest,
    review: review ? { ...current.review, ...review } : current.review,
    integrity: integrity ? { ...current.integrity, ...integrity } : current.integrity,
  };
}

function GroupControls({
  group,
  a,
  started,
  draft,
  onChange,
  onDraft,
}: Readonly<{
  group: SettingsGroup;
  a: Assignment;
  started: boolean;
  draft: AssignmentDraft;
  onChange: (change: RulesPatch | SchedulePatch) => void;
  onDraft: (draft: AssignmentDraft) => void;
}>): ReactNode {
  switch (group) {
    case "timing":
      return (
        <>
          <TimingRules draft={draft} onChange={onChange} modeLocked={started} />
          <OrderRules draft={draft} onChange={onChange} />
        </>
      );
    case "window":
      return (
        <>
          <WindowFields draft={draft} onChange={onChange} />
          <ClassChips a={a} draft={draft} onDraft={onDraft} />
        </>
      );
    case "integrity":
      return <IntegrityRules draft={draft} onChange={onChange} />;
    case "results":
      return <ResultRules draft={draft} onChange={onChange} />;
    case "gradebook":
      return (
        <GradebookRules
          value={draft.gradebook}
          onChange={(gradebook) => onChange({ gradebook })}
        />
      );
    case "note":
      return <StudentNoteField draft={draft} onChange={onChange} />;
  }
}

function ClassChips({
  a,
  draft,
  onDraft,
}: Readonly<{
  a: Assignment;
  draft: AssignmentDraft;
  onDraft: (draft: AssignmentDraft) => void;
}>) {
  const { t } = useTranslation();
  const classes = useQuery({
    queryKey: ["teacher-classes", "picker", { limit: 100 }],
    queryFn: ({ signal }) => fetchClasses({ limit: 100 }, signal),
    staleTime: 60_000,
  });
  const known = new Map(a.targets.classes.map((c) => [c.id, c.name]));
  for (const klass of classes.data?.items ?? []) known.set(klass.id, klass.name);
  const label = t("assignmentDetail.settings.window.assignedTo");
  const chipsId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-meta font-medium">{label}</span>
      <ChipsField
        id={chipsId}
        label={label}
        value={draft.classes.map((c) => c.id)}
        options={[...known].map(([value, name]) => ({ value, label: name }))}
        onChange={(ids) =>
          onDraft({
            ...draft,
            classes: ids.map((id) => ({ id, label: known.get(id) ?? id })),
          })
        }
      />
      {a.targets.students.length > 0 && (
        <span className="text-muted-fg text-meta">
          {t("assignmentDetail.settings.window.namedStudents", {
            count: a.targets.students.length,
          })}
        </span>
      )}
    </div>
  );
}
