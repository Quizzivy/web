import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Tooltip } from "@/components/shared/Tooltip";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import type { GradebookCell } from "../api";
import { attemptHref, cellLabel, cellTip, CHIP, toneOf } from "../cells";

/**
 * GradeCell is one grade of the gradebook: a 56×28 chip in its band's colours,
 * "Pending" in the warning tone, or "—" in a dashed ring, with its tooltip on
 * hover and on focus. The value and the tooltip carry what the colour says.
 * A graded or pending cell is a link to its attempt, its tooltip shown on
 * hover and on focus; a missing one opens nothing and shows its tooltip on
 * hover, its name saying the same to assistive technology.
 */
export function GradeCell({ cell }: Readonly<{ cell: GradebookCell }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const label = cellLabel(cell, t, locale);
  const tip = cellTip(cell, t, locale);
  const href = attemptHref(cell);
  const name = tip === label ? label : `${label}, ${tip}`;
  const className = cn(CHIP, toneOf(cell));
  return (
    <Tooltip label={tip}>
      {href === null ? (
        <span role="img" aria-label={name} className={className}>
          {label}
        </span>
      ) : (
        <Link
          to={href}
          aria-label={name}
          className={cn(className, "hover:ring-border hover:ring-1")}
        >
          {label}
        </Link>
      )}
    </Tooltip>
  );
}
