import { useId, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Lock } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { formatDayLabel } from "@/lib/i18n/schedule";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import type { StudentCourseUnit } from "../api";
import { LessonStateRow } from "./LessonStateRow";

function unitState(unit: StudentCourseUnit, locale: Locale, t: TFunction): string {
  if (unit.state === "locked")
    return unit.opensOn === null
      ? t("student.course.unitAfter", { unit: unit.no - 1 })
      : t("student.course.unitOpens", { date: formatDayLabel(unit.opensOn, locale) });
  if (unit.state === "done") return t("student.course.unitDone", { count: unit.total });
  const progress = t("student.course.unitProgress", {
    done: unit.done,
    total: unit.total,
  });
  const added = unit.lessons.filter((lesson) => lesson.isNew).length;
  return added === 0
    ? progress
    : `${progress}, ${t("student.course.unitAdded", { count: added })}`;
}

function Badge({ unit }: Readonly<{ unit: StudentCourseUnit }>) {
  const current = unit.lessons.some((lesson) => lesson.state === "current");
  let tone = "bg-muted text-muted-fg";
  if (unit.state === "done") tone = "bg-success-soft text-success-ink";
  else if (current) tone = "bg-brand-soft text-brand-ink";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-7.5 flex-none place-items-center rounded-[0.5rem] text-sm font-semibold",
        tone,
      )}
    >
      {unit.state === "done" && <Check className="size-[15px]" />}
      {unit.state === "locked" && <Lock className="size-[15px]" />}
      {unit.state === "open" && unit.no}
    </span>
  );
}

/**
 * UnitCard is one unit of the student's course: its number, what is done of it
 * or what it waits for, and its lessons. An open unit starts unfolded; a
 * finished and a closed one start folded, and unfold to the same rows.
 */
export function UnitCard({ unit }: Readonly<{ unit: StudentCourseUnit }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const [open, setOpen] = useState(unit.state === "open");
  const list = useId();
  return (
    <li className="bg-card shadow-card rounded-xl border">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={list}
          onClick={() => setOpen((shown) => !shown)}
          className={cn(
            "hover:bg-muted flex min-h-15 w-full items-center gap-3 rounded-t-[11px] px-4 py-2.5 text-left",
            !open && "rounded-b-[11px]",
          )}
        >
          <Badge unit={unit} />
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block text-base leading-[1.4] font-semibold break-words",
                unit.state === "locked" && "text-muted-fg",
              )}
            >
              {unit.title}
            </span>{" "}
            <span className="text-muted-fg text-meta block font-normal text-pretty">
              {t("student.course.unitLine", {
                unit: unit.no,
                state: unitState(unit, locale, t),
              })}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn("text-muted-fg size-[17px] flex-none", open && "rotate-180")}
          />
        </button>
      </h2>
      <ul id={list} hidden={!open}>
        {unit.lessons.map((lesson) => (
          <LessonStateRow
            key={lesson.id}
            lesson={lesson}
            waits={unit.state !== "locked"}
          />
        ))}
      </ul>
    </li>
  );
}
