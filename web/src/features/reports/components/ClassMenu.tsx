import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MENU_ITEM, MENU_TRIGGER } from "./menuStyles";

const ALL = "all";

/** ReportClass is a class the menu offers: the caller's own. */
export type ReportClass = Readonly<{ id: string; name: string }>;

/**
 * ClassMenu chooses whose report it is: "All classes", then each of the
 * caller's classes. The choice is the address's `?class=` (DG-70).
 */
export function ClassMenu({
  classes,
  value,
  onChange,
}: Readonly<{
  classes: readonly ReportClass[];
  value: string | null;
  onChange: (classId: string | null) => void;
}>) {
  const { t } = useTranslation();
  const chosen = classes.find((klass) => klass.id === value);
  const label = chosen?.name ?? t("reports.allClasses");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={`${t("reports.classMenu")}: ${label}`}
          className={MENU_TRIGGER}
        >
          <span className="truncate">{label}</span>
          <ChevronDown aria-hidden="true" className="text-muted-fg size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-69 max-w-[calc(100vw-1rem)]">
        <DropdownMenuRadioGroup
          value={chosen?.id ?? ALL}
          onValueChange={(next) => onChange(next === ALL ? null : next)}
        >
          <DropdownMenuRadioItem value={ALL} className={MENU_ITEM}>
            {t("reports.allClasses")}
          </DropdownMenuRadioItem>
          {classes.map((klass) => (
            <DropdownMenuRadioItem
              key={klass.id}
              value={klass.id}
              className={MENU_ITEM}
            >
              <span className="min-w-0 break-words">{klass.name}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
