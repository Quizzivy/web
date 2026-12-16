import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

const ENTRIES = [
  { key: "good", swatch: "bg-success-soft" },
  { key: "low", swatch: "bg-danger-soft" },
  { key: "pending", swatch: "bg-warning-soft" },
  { key: "missing", swatch: "border-ring border border-dashed" },
] as const;

/**
 * GradeLegend is the deck's four entries under the table: 80% and above,
 * below 60%, waiting for grading and not submitted, each with its swatch.
 */
export function GradeLegend() {
  const { t } = useTranslation();
  return (
    <ul
      aria-label={t("gradebook.page.legend.label")}
      className="text-muted-fg text-meta m-0 flex list-none flex-wrap gap-4 p-0"
    >
      {ENTRIES.map(({ key, swatch }) => (
        <li key={key} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn("size-3 flex-none rounded-xs", swatch)}
          />
          {t(`gradebook.page.legend.${key}`)}
        </li>
      ))}
    </ul>
  );
}
