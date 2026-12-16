import { useTranslation } from "react-i18next";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { SKILL_ORDER, type StudentGrades } from "../studentGrades";

/** The deck's tile tone: success from 80%, the brand's lime below. */
function tone(value: number) {
  return value >= 80 ? "success" : "accent";
}

function Tile({ label, value }: Readonly<{ label: string; value: number }>) {
  const shown = `${Math.round(value)}%`;
  return (
    <div className="bg-card shadow-card flex flex-col gap-2 rounded-2xl border px-4 py-3.5">
      <span className="text-muted-fg text-sm leading-4">{label}</span>
      <span className="text-stat font-semibold tabular-nums">{shown}</span>
      <ProgressBar value={value} label={label} tone={tone(value)} />
    </div>
  );
}

/**
 * SkillTiles is the row of Grades' figures (T-R9.9, DG-97): the average,
 * then one tile per skill with a shown score, in the bank's skill order,
 * four across and two below 760px. Both are worked out by the server from
 * the results whose score the student may see, so a held-back score moves
 * neither. With no shown score there is nothing to total, and no tile.
 */
export function SkillTiles({
  average,
  skills,
}: Readonly<Pick<StudentGrades, "average" | "skills">>) {
  const { t } = useTranslation();
  if (average === null && skills.length === 0) return null;
  const ordered = SKILL_ORDER.flatMap((skill) =>
    skills.filter((entry) => entry.skill === skill),
  );
  return (
    <div className="grid grid-cols-2 gap-3 min-[760px]:grid-cols-4">
      {average !== null && <Tile label={t("student.grades.average")} value={average} />}
      {ordered.map((entry) => (
        <Tile
          key={entry.skill}
          label={t(`tests.skill.${entry.skill}`)}
          value={entry.percent}
        />
      ))}
    </div>
  );
}
