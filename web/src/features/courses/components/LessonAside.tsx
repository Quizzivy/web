import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Eye } from "lucide-react";
import { IconTile } from "@/components/shared/IconTile";
import { KIND_ICON } from "@/features/learn/lessonIcons";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import type { Course, CourseLesson } from "../api";
import type { LessonDraft } from "../lessonDraft";
import { releaseLabel } from "../releaseLabel";

const CARD = "bg-card shadow-card flex flex-col rounded-xl border p-4";

const DONE = {
  reading: "courses.editor.summary.doneMark",
  video: "courses.editor.summary.doneMark",
  listening: "courses.editor.summary.doneMark",
  flashcards: "courses.editor.summary.doneCards",
  test: "courses.editor.summary.doneTest",
} as const;

type Shown = Readonly<{
  id: string;
  kind: CourseLesson["kind"];
  status: CourseLesson["status"];
  draft: LessonDraft;
  minutes: number | null;
}>;

function amount({ kind, draft, minutes }: Shown, t: TFunction) {
  if (kind === "flashcards")
    return {
      label: t("courses.editor.summary.words"),
      value: draft.wordList?.wordCount,
    };
  if (kind === "test")
    return {
      label: t("courses.editor.summary.questions"),
      value: draft.test?.questionCount,
    };
  return {
    label: t("courses.editor.summary.length"),
    value: minutes === null ? undefined : t("courses.minutes", { count: minutes }),
  };
}

/**
 * LessonAside stands beside a lesson's fields: where the lesson sits and how
 * much it holds, what it means for a student (when it opens, how it is
 * finished), and the lessons of its unit, each a way to its own page. It
 * follows the screen, saved or not.
 */
export function LessonAside({
  course,
  lesson,
}: Readonly<{ course: Course; lesson: Shown }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const unitAt = course.units.findIndex((unit) =>
    unit.lessons.some((row) => row.id === lesson.id),
  );
  const unit = course.units[unitAt];
  if (unit === undefined) return null;
  const at = unit.lessons.findIndex((row) => row.id === lesson.id);
  const before = unit.lessons
    .slice(0, at)
    .filter((row) => row.status === "published")
    .at(-1);
  const size = amount(lesson, t);
  const rows = [
    {
      label: t("courses.lesson.type"),
      value: t(`courses.kind.${lesson.kind}`),
    },
    {
      label: t("courses.editor.summary.place"),
      value: t("courses.editor.summary.placeValue", {
        unit: t("courses.unit.named", { n: unitAt + 1 }),
        at: at + 1,
        total: unit.lessons.length,
      }),
    },
    {
      label: t("courses.editor.summary.opens"),
      value: releaseLabel(unit, unitAt, t, locale).text,
    },
    { label: size.label, value: size.value ?? "—" },
  ];
  const sees = [
    ...(lesson.status === "draft" ? [t("courses.editor.summary.draft")] : []),
    before === undefined
      ? t("courses.editor.summary.first")
      : t("courses.editor.summary.after", { title: before.title }),
    t(DONE[lesson.kind]),
  ];
  return (
    <div className="flex flex-col gap-3">
      <section
        aria-label={t("courses.editor.summary.label")}
        className={cn(CARD, "gap-3.5")}
      >
        <dl className="text-ui flex flex-col gap-2.5">
          {rows.map(({ label, value }) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-muted-fg flex-none">{label}</dt>
              <dd className="text-right font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-2 border-t pt-3.5">
          <h2 className="text-muted-fg text-meta flex items-center gap-1.5 font-medium">
            <Eye aria-hidden="true" className="size-3.5" />
            {t("courses.editor.summary.students")}
          </h2>
          <ul className="text-ui flex flex-col gap-2">
            {sees.map((line) => (
              <li key={line} className="flex gap-2.25">
                <span
                  aria-hidden="true"
                  className="bg-muted-fg mt-2.25 size-0.75 flex-none rounded-full"
                />
                <span className="min-w-0 text-pretty wrap-anywhere">{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <nav aria-labelledby="lesson-unit" className={cn(CARD, "gap-2.5 px-0 pb-2")}>
        <h2 id="lesson-unit" className="px-4 text-sm font-semibold">
          {t("courses.editor.summary.unit")}
        </h2>
        <ul className="flex flex-col">
          {unit.lessons.map((row) => {
            const on = row.id === lesson.id;
            const draft = (on ? lesson.status : row.status) === "draft";
            return (
              <li key={row.id}>
                <Link
                  to={`/teacher/courses/${course.id}/lessons/${row.id}`}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "hover:bg-hover flex min-h-9 items-center gap-2.5 px-4 py-1 text-sm max-[767px]:min-h-11",
                    on && "bg-hover font-semibold",
                  )}
                >
                  <IconTile icon={KIND_ICON[row.kind]} size={28} className="size-6.5" />
                  <span className="min-w-0 flex-1 truncate">
                    {on ? lesson.draft.title : row.title}
                  </span>
                  {draft ? (
                    <span className="text-muted-fg flex-none rounded-full border px-1.5 text-[0.6875rem] leading-[1.0625rem] font-normal">
                      {t("courses.draft")}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
