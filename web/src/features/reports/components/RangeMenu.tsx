import { useTranslation } from "react-i18next";
import { Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { REPORT_RANGES, weeksOf, type ReportRange } from "../api";
import { MENU_ITEM, MENU_TRIGGER } from "./menuStyles";

/** useRangeLabel names a range: "8 tuần", "Học kỳ này". */
function useRangeLabel() {
  const { t } = useTranslation();
  return (range: ReportRange) => {
    const weeks = weeksOf(range);
    return weeks === null
      ? t("reports.thisTerm")
      : t("reports.weeks", { count: weeks });
  };
}

/**
 * RangeMenu chooses the range: 4, 8 or 12 weeks, or "This term", which
 * cannot be chosen while no term is running and says why under its name.
 * The choice is the address's `?range=` (DG-70).
 */
export function RangeMenu({
  value,
  termOff,
  onChange,
}: Readonly<{
  value: ReportRange;
  termOff: boolean;
  onChange: (range: ReportRange) => void;
}>) {
  const { t } = useTranslation();
  const name = useRangeLabel();
  const label = name(value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={`${t("reports.rangeMenu")}: ${label}`}
          className={MENU_TRIGGER}
        >
          <Calendar aria-hidden="true" className="text-muted-fg size-3.5" />
          <span className="truncate">{label}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-69 max-w-[calc(100vw-1rem)]">
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => onChange(next as ReportRange)}
        >
          {REPORT_RANGES.map((range) => {
            const off = range === "term" && termOff;
            return (
              <DropdownMenuRadioItem
                key={range}
                value={range}
                disabled={off}
                className={MENU_ITEM}
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span>{name(range)}</span>
                  {off ? (
                    <span className="text-muted-fg text-xs text-pretty">
                      {t("reports.termOff")}
                    </span>
                  ) : null}
                </span>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
