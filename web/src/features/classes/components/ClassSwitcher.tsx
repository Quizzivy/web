import { Fragment, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronsUpDown, GraduationCap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchInput } from "@/components/shared/SearchInput";
import { fold } from "@/lib/fold";
import { cn } from "@/lib/utils";

/** SEARCH_FROM is the fewest classes whose list opens with a search box (Q2). */
export const SEARCH_FROM = 8;

/** SwitchClass is a class the switcher offers. */
export type SwitchClass = Readonly<{ id: string; name: string }>;

/** ShownClass is the class on the screen, which may be archived. */
export type ShownClass = Readonly<{ id: string; name: string; archived: boolean }>;

type Choice = Readonly<{ id: string | null; name: string; archived: boolean }>;

const ITEM =
  "flex min-h-8.5 cursor-pointer items-center gap-2.25 rounded-md px-2 py-1.5 text-sm leading-snug max-[767px]:min-h-11";

/**
 * choicesOf is the list in its order: `all` first when given, the classes,
 * then the class shown when it is archived and not among them, under its
 * own heading. A search keeps the classes whose folded name holds it, and
 * drops `all`.
 */
function choicesOf(
  classes: readonly SwitchClass[],
  shown: ShownClass | null,
  all: string | undefined,
  query: string,
): Choice[] {
  const needle = fold(query.trim());
  const listed: Choice[] = classes.map((klass) => ({ ...klass, archived: false }));
  if (shown !== null && !classes.some((klass) => klass.id === shown.id))
    listed.push({ id: shown.id, name: shown.name, archived: shown.archived });
  if (needle !== "") return listed.filter((one) => fold(one.name).includes(needle));
  return all === undefined
    ? listed
    : [{ id: null, name: all, archived: false }, ...listed];
}

/**
 * ClassSwitcher is the class picker the Gradebook and Reports share (R9 One
 * Class Picker, web issue 208). With one class it is that class's name
 * beside the graduation cap, with nothing to press. With two or more it is
 * one button with the cap and the whole name, wrapping rather than cut, up
 * to 480px wide (the full width below 768px), that opens a list: `all`
 * first when given, the classes, and the class shown last under "Đã lưu
 * trữ" when it is archived and was opened by its address. From eight
 * classes the list opens with a search that ignores accents and case. The
 * arrow keys, Home and End move through the list, Enter picks, and Esc
 * empties the search before it closes. `shown` null is `all`.
 */
export function ClassSwitcher({
  label,
  classes,
  shown,
  all,
  onChange,
}: Readonly<{
  label: string;
  classes: readonly SwitchClass[];
  shown: ShownClass | null;
  all?: string;
  onChange: (id: string | null) => void;
}>) {
  const { t } = useTranslation();
  const id = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const choices = useMemo(
    () => choicesOf(classes, shown, all, query),
    [classes, shown, all, query],
  );
  const total = choicesOf(classes, shown, undefined, "").length;
  if (total === 0) return null;

  const single = total === 1 ? (shown ?? { ...classes[0]!, archived: false }) : null;
  if (single !== null)
    return (
      <p className="flex min-w-0 items-start gap-2 py-1.75 text-sm leading-snug font-medium">
        <GraduationCap
          aria-hidden="true"
          className="text-muted-fg mt-px size-4 flex-none"
        />
        <span className="sr-only">{label}: </span>
        <span className="min-w-0 text-pretty">{single.name}</span>
      </p>
    );

  const current: Choice =
    shown === null
      ? { id: null, name: all ?? "", archived: false }
      : { id: shown.id, name: shown.name, archived: shown.archived };
  const searching = total >= SEARCH_FROM;
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;
  const selectedIndex = choices.findIndex((one) => one.id === current.id);

  const reveal = (index: number) =>
    document.getElementById(optionId(index))?.scrollIntoView?.({ block: "nearest" });

  const move = (index: number) => {
    setActive(index);
    reveal(index);
  };

  const toggle = (next: boolean) => {
    setOpen(next);
    setQuery("");
    setActive(
      Math.max(
        0,
        choicesOf(classes, shown, all, "").findIndex((one) => one.id === current.id),
      ),
    );
  };

  const pick = (choice: Choice | undefined) => {
    if (choice === undefined) return;
    toggle(false);
    if (choice.id !== current.id) onChange(choice.id);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const last = choices.length - 1;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (last < 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      move((active + step + choices.length) % choices.length);
    } else if ((event.key === "Home" || event.key === "End") && !searching) {
      event.preventDefault();
      move(event.key === "Home" ? 0 : Math.max(0, last));
    } else if (event.key === "Enter" || (event.key === " " && !searching)) {
      event.preventDefault();
      pick(choices[active]);
    }
  };

  const archivedAt = choices.findIndex((one) => one.archived);
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-haspopup="listbox"
          aria-label={
            current.archived
              ? `${label}: ${current.name}, ${t("classes.archivedBadge")}`
              : `${label}: ${current.name}`
          }
          className="shadow-card aria-expanded:border-ring h-auto min-h-9 w-fit max-w-120 min-w-0 justify-start gap-2 self-start py-1.5 pr-2.5 pl-3 text-left leading-snug whitespace-normal max-[767px]:min-h-10 max-[767px]:w-full max-[767px]:max-w-full"
        >
          <GraduationCap
            aria-hidden="true"
            className="text-muted-fg size-3.75 flex-none"
          />
          <span className="min-w-0 flex-1 text-pretty">{current.name}</span>
          {current.archived ? (
            <Badge variant="secondary" className="flex-none">
              {t("classes.archivedBadge")}
            </Badge>
          ) : null}
          <ChevronsUpDown
            aria-hidden="true"
            className="text-muted-fg size-3.5 flex-none"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-120 max-w-[calc(100vw-1rem)] p-1.25 max-[767px]:w-(--radix-popover-trigger-width)"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (searching ? searchRef.current : listRef.current)?.focus();
          if (selectedIndex >= 0) reveal(selectedIndex);
        }}
        onEscapeKeyDown={(event) => {
          if (query === "") return;
          event.preventDefault();
          setQuery("");
          setActive(0);
        }}
      >
        {searching ? (
          <SearchInput
            dense
            className="mb-1 w-full max-[767px]:[&_input]:h-10"
            inputRef={searchRef}
            value={query}
            onChange={(next) => {
              setQuery(next);
              setActive(0);
            }}
            placeholder={t("classes.switcher.search")}
            field={{
              role: "combobox",
              "aria-expanded": true,
              "aria-controls": listId,
              "aria-autocomplete": "list",
              "aria-activedescendant":
                choices.length > 0 ? optionId(active) : undefined,
              onKeyDown,
            }}
          />
        ) : null}
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          tabIndex={searching ? -1 : 0}
          aria-activedescendant={searching ? undefined : optionId(active)}
          onKeyDown={searching ? undefined : onKeyDown}
          className="flex max-h-86 flex-col gap-px overflow-y-auto outline-none max-[767px]:max-h-100"
        >
          {choices.map((choice, index) => (
            <Fragment key={choice.id ?? "all"}>
              {all !== undefined && query === "" && index === 1 ? (
                <div
                  aria-hidden="true"
                  className="bg-border mx-0.5 my-1 h-px flex-none"
                />
              ) : null}
              {index === archivedAt ? (
                <>
                  {index > 0 ? (
                    <div
                      aria-hidden="true"
                      className="bg-border mx-0.5 my-1 h-px flex-none"
                    />
                  ) : null}
                  <div
                    aria-hidden="true"
                    className="text-muted-fg text-2xs flex-none px-2 pt-0.75 pb-0.5"
                  >
                    {t("classes.archivedBadge")}
                  </div>
                </>
              ) : null}
              <div
                id={optionId(index)}
                role="option"
                aria-selected={choice.id === current.id}
                aria-label={
                  choice.archived
                    ? `${choice.name}, ${t("classes.archivedBadge")}`
                    : undefined
                }
                tabIndex={-1}
                onMouseDown={(event) => {
                  event.preventDefault();
                  pick(choice);
                }}
                onMouseEnter={() => setActive(index)}
                className={cn(ITEM, index === active && "bg-hover")}
              >
                <span
                  className={cn(
                    "min-w-0 flex-1 text-pretty",
                    choice.id === current.id && "font-semibold",
                  )}
                >
                  {choice.name}
                </span>
                {choice.id === current.id ? (
                  <Check aria-hidden="true" className="size-3.5 flex-none" />
                ) : null}
              </div>
            </Fragment>
          ))}
          {choices.length === 0 ? (
            <p role="status" className="text-muted-fg text-meta px-2 py-2.5">
              {t("classes.switcher.noMatch", { query: query.trim() })}
            </p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
