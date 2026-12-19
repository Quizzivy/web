import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { LoadMoreSentinel } from "@/components/shared/LoadMoreSentinel";
import { SearchInput } from "@/components/shared/SearchInput";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useLazyList, type PagedResult } from "@/hooks/useLazyList";
import { useDebounced } from "@/lib/useDebounced";
import { cn } from "@/lib/utils";
import type { Reference } from "../references";
import { FieldError } from "./FieldError";

/** ReferenceCopy is what the picker says about its kind of thing. */
export type ReferenceCopy = Readonly<{
  label: string;
  placeholder: string;
  search: string;
  failed: string;
  noMatch: (q: string) => string;
  count: (count: number) => string;
}>;

const OPTION =
  "text-ui flex min-h-8.5 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 leading-snug max-[767px]:min-h-11";

function Note({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <p role="status" className="text-muted-fg text-meta px-2 py-2.5">
      {children}
    </p>
  );
}

type Read = (
  q: string,
  page: number,
  signal: AbortSignal,
) => Promise<PagedResult<Reference>>;

type Nothing = Readonly<{ text: string; act: string; to: string; icon: LucideIcon }>;

function Option({
  id,
  choice,
  count,
  chosen,
  active,
  onPick,
  onHover,
}: Readonly<{
  id: string;
  choice: Reference;
  count: string;
  chosen: boolean;
  active: boolean;
  onPick: () => void;
  onHover: () => void;
}>) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={chosen}
      tabIndex={-1}
      onMouseDown={(event) => {
        event.preventDefault();
        onPick();
      }}
      onMouseEnter={onHover}
      className={cn(OPTION, active && "bg-hover")}
    >
      <span className={cn("min-w-0 flex-1", chosen && "font-semibold")}>
        {choice.name}
      </span>
      <span className="text-muted-fg flex-none text-xs tabular-nums">{count}</span>
      <span className="w-3.5 flex-none">
        {chosen ? <Check aria-hidden="true" className="size-3.5" /> : null}
      </span>
    </div>
  );
}

function Choices({
  queryKey,
  copy,
  chosenId,
  read,
  search,
  query,
  onQuery,
  onPick,
}: Readonly<{
  queryKey: readonly string[];
  copy: ReferenceCopy;
  chosenId: string | undefined;
  read: Read;
  search: RefObject<HTMLInputElement | null>;
  query: string;
  onQuery: (query: string) => void;
  onPick: (choice: Reference) => void;
}>) {
  const { t } = useTranslation();
  const listId = useId();
  const [active, setActive] = useState(0);
  const q = useDebounced(query.trim(), 250);
  const list = useReferences(queryKey, read, q, true);
  const { items } = list;
  const settled = q === query.trim() && !list.isPending;
  const optionId = (index: number) => `${listId}-${index}`;
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      const choice = items[active];
      if (settled && choice !== undefined) onPick(choice);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    if (items.length === 0) return;
    const step = event.key === "ArrowDown" ? 1 : -1;
    const next = (active + step + items.length) % items.length;
    setActive(next);
    document.getElementById(optionId(next))?.scrollIntoView?.({ block: "nearest" });
  };
  return (
    <>
      <SearchInput
        dense
        className="mb-1 w-full max-[767px]:[&_input]:h-10 max-[767px]:[&_svg]:top-3.25"
        inputRef={search}
        value={query}
        onChange={(next) => {
          onQuery(next);
          setActive(0);
        }}
        placeholder={copy.search}
        field={{
          role: "combobox",
          "aria-expanded": true,
          "aria-controls": listId,
          "aria-autocomplete": "list",
          "aria-activedescendant": items.length > 0 ? optionId(active) : undefined,
          onKeyDown,
        }}
      />
      <div
        id={listId}
        role="listbox"
        aria-label={copy.label}
        tabIndex={-1}
        className="flex max-h-75 flex-col gap-px overflow-y-auto outline-none"
      >
        {items.map((choice, index) => (
          <Option
            key={choice.id}
            id={optionId(index)}
            choice={choice}
            count={copy.count(choice.count)}
            chosen={choice.id === chosenId}
            active={index === active}
            onPick={() => onPick(choice)}
            onHover={() => setActive(index)}
          />
        ))}
        <LoadMoreSentinel
          active={list.hasMore}
          loading={list.loadingMore}
          onVisible={list.loadMore}
        />
      </div>
      {list.isPending ? <Note>{t("common.loading")}</Note> : null}
      {list.isError ? (
        <div role="alert" className="text-meta flex flex-col items-start gap-2 p-2">
          {copy.failed}
          <Button variant="outline" size="sm" onClick={list.retry}>
            {t("common.retry")}
          </Button>
        </div>
      ) : null}
      {settled && !list.isError && items.length === 0 ? (
        <Note>{copy.noMatch(q)}</Note>
      ) : null}
    </>
  );
}

function useReferences(
  queryKey: readonly string[],
  read: Read,
  q: string,
  enabled: boolean,
) {
  return useLazyList({
    queryKey: [...queryKey, q],
    fetchPage: (page, signal) => read(q, page, signal),
    enabled,
  });
}

function NothingYet({
  id,
  none,
  describedBy,
}: Readonly<{ id: string; none: Nothing; describedBy: string | undefined }>) {
  return (
    <div className="flex max-w-120 flex-col items-start gap-3 rounded-[10px] border border-dashed p-4">
      <p className="text-muted-fg max-w-[44ch] text-sm text-pretty">{none.text}</p>
      <Button asChild variant="outline" className="shadow-card h-9 max-[767px]:h-10">
        <Link id={id} to={none.to} aria-describedby={describedBy}>
          <none.icon aria-hidden="true" />
          {none.act}
        </Link>
      </Button>
    </div>
  );
}

/**
 * ReferencePicker chooses the word list or the test a lesson points at: one
 * field of at most 480px with the chosen one and its count, which opens a
 * list with a search over it. `read` reads a page of what may be chosen, by
 * name, kept under `queryKey`. The arrow keys move through the list, Enter picks, and Esc empties
 * the search before it closes. Where there is nothing to choose from, `none`
 * takes the field's place: a sentence and the page that makes one. While
 * `locked` the field only shows what is chosen. `id` is on the field, and
 * `error` and `hint` are the lines under it.
 */
export function ReferencePicker({
  id,
  queryKey,
  copy,
  value,
  read,
  none,
  locked = false,
  error,
  hint,
  onChange,
}: Readonly<{
  id: string;
  queryKey: readonly string[];
  copy: ReferenceCopy;
  value: Reference | null;
  read: Read;
  none: Nothing;
  locked?: boolean;
  error: string | null;
  hint?: string | undefined;
  onChange: (next: Reference) => void;
}>) {
  const search = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const all = useReferences(queryKey, read, "", value === null && !locked);
  const nothing =
    value === null && !locked && !all.isPending && !all.isError && all.total === 0;
  const described =
    [error === null ? null : `${id}-error`, hint === undefined ? null : `${id}-hint`]
      .filter(Boolean)
      .join(" ") || undefined;
  const toggle = (next: boolean) => {
    setOpen(next);
    setQuery("");
  };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="text-sm font-medium">{copy.label}</p>
      {nothing ? (
        <NothingYet id={id} none={none} describedBy={described} />
      ) : (
        <Popover open={open} onOpenChange={toggle}>
          <PopoverTrigger asChild>
            <Button
              id={id}
              type="button"
              variant="outline"
              disabled={locked}
              aria-haspopup="listbox"
              aria-label={`${copy.label}: ${value?.name ?? copy.placeholder}`}
              aria-describedby={described}
              className={cn(
                "bg-bg border-input text-ui aria-expanded:border-ring h-auto min-h-9.5 w-full max-w-120 min-w-0 justify-start gap-2.5 px-3 py-1.5 text-left font-normal whitespace-normal max-[767px]:min-h-11",
                error !== null && "border-danger",
              )}
            >
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  value === null && "text-muted-fg",
                )}
              >
                {value?.name ?? copy.placeholder}
              </span>
              {value === null ? null : (
                <span className="text-muted-fg text-meta flex-none tabular-nums">
                  {copy.count(value.count)}
                </span>
              )}
              <ChevronDown
                aria-hidden="true"
                className="text-muted-fg size-3.75 flex-none"
              />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-(--radix-popover-trigger-width) p-1.25"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              search.current?.focus();
            }}
            onEscapeKeyDown={(event) => {
              if (query === "") return;
              event.preventDefault();
              setQuery("");
            }}
          >
            <Choices
              queryKey={queryKey}
              copy={copy}
              chosenId={value?.id}
              read={read}
              search={search}
              query={query}
              onQuery={setQuery}
              onPick={(choice) => {
                toggle(false);
                if (choice.id !== value?.id) onChange(choice);
              }}
            />
          </PopoverContent>
        </Popover>
      )}
      {error === null ? null : <FieldError id={`${id}-error`}>{error}</FieldError>}
      {hint === undefined ? null : (
        <p id={`${id}-hint`} className="text-muted-fg text-meta text-pretty">
          {hint}
        </p>
      )}
    </div>
  );
}
