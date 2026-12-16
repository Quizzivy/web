import { useTranslation } from "react-i18next";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { Skeleton } from "@/components/ui/skeleton";
import type { ReportSkill } from "../api";
import { percentText, skillTone } from "../view";

/** The bank's order of the skills, which the bars follow. */
const ORDER = ["grammar", "vocabulary", "reading", "listening", "writing", "speaking"];

/**
 * SkillBars is "By skill": each skill with answers in the range, its name
 * and percentage over an 8px bar, warning below 65 and accent otherwise. A
 * skill with no answers is not listed.
 */
export function SkillBars({ skills }: Readonly<{ skills: readonly ReportSkill[] }>) {
  const { t } = useTranslation();
  const sorted = [...skills].sort(
    (a, b) => ORDER.indexOf(a.skill) - ORDER.indexOf(b.skill),
  );
  return (
    <ul className="flex flex-col gap-3.5">
      {sorted.map((skill) => {
        const name = t(`tests.skill.${skill.skill}`);
        return (
          <li key={skill.skill}>
            <div className="mb-1.5 flex justify-between gap-3 text-sm">
              <span>{name}</span>
              <span className="font-medium tabular-nums">
                {percentText(skill.percent)}
              </span>
            </div>
            <ProgressBar
              value={skill.percent}
              label={name}
              size={8}
              cap="round"
              tone={skillTone(skill.percent)}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** SkillSkeleton is the skills waiting: four names and bars. */
export function SkillSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      {["w-[46%]", "w-[38%]", "w-[52%]", "w-[42%]"].map((width) => (
        <div key={width} className="flex flex-col gap-1.75">
          <Skeleton className={`h-2.75 ${width}`} />
          <Skeleton className="h-2 w-full" />
        </div>
      ))}
    </div>
  );
}
