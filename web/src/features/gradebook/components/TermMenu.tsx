import { useTranslation } from "react-i18next";
import { CalendarRange, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItemText,
  DropdownMenuLabel,
  DropdownMenuMeta,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

/** ALL_TERMS is the term menu's value for every term at once. */
export const ALL_TERMS = "all";

/**
 * TermMenu is the gradebook's term button and its menu (R9 Gradebook Screen,
 * Q1): the term's name between a calendar and a chevron, opening "Term", the
 * centre's terms newest first with the current one marked, and "All terms"
 * last while every term is shown. `getGradebook` takes no way to ask for
 * every term while a term holds today or has passed, so "All terms" is
 * offered only when the server already shows them (a contract gap reported
 * for T-R9.7). `value` is the id of the term shown or ALL_TERMS. The page
 * draws no TermMenu when the centre has set no term.
 */
export function TermMenu({
  terms,
  value,
  currentId,
  onChange,
}: Readonly<{
  terms: readonly { id: string; name: string }[];
  value: string;
  currentId: string | null;
  onChange: (value: string) => void;
}>) {
  const { t } = useTranslation();
  const wide = useMediaQuery("(min-width: 768px)");
  const name =
    value === ALL_TERMS
      ? t("gradebook.page.allTerms")
      : (terms.find((term) => term.id === value)?.name ?? t("gradebook.page.allTerms"));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={`${t("gradebook.page.termLabel")}: ${name}`}
          className={cn(
            "min-w-0 gap-1.5 px-3 text-sm font-medium",
            wide ? "h-9" : "h-10",
          )}
        >
          <CalendarRange aria-hidden="true" className="text-muted-fg size-3.5" />
          <span className="min-w-0 truncate">{name}</span>
          <ChevronDown aria-hidden="true" className="text-muted-fg size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-58">
        <DropdownMenuLabel>{t("gradebook.page.termLabel")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {terms.map((term) => (
            <DropdownMenuRadioItem key={term.id} value={term.id}>
              <DropdownMenuItemText>{term.name}</DropdownMenuItemText>
              {term.id === currentId ? (
                <DropdownMenuMeta>{t("gradebook.page.termCurrent")}</DropdownMenuMeta>
              ) : null}
            </DropdownMenuRadioItem>
          ))}
          {value === ALL_TERMS ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuRadioItem value={ALL_TERMS}>
                <DropdownMenuItemText>
                  {t("gradebook.page.allTerms")}
                </DropdownMenuItemText>
              </DropdownMenuRadioItem>
            </>
          ) : null}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
