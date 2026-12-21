import {
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CircleAlert, RotateCw } from "lucide-react";
import { SearchInput } from "@/components/shared/SearchInput";
import { DialogForm, PHONE_SHEET } from "@/components/shared/form/DialogForm";
import { DialogShell, DialogShellHeader } from "@/components/shared/form/DialogShell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchClasses, type ClassListItem } from "@/features/classes/api";
import { ApiError } from "@/lib/api/errors";
import { fold } from "@/lib/fold";
import { cn } from "@/lib/utils";

/** AssignProps is what an assignment needs: the classes that have the content already, the settings the new ones start with, and the write. */
export type AssignProps<S> = Readonly<{
  assigned: ReadonlySet<string>;
  initial: S;
  fields: (settings: S, change: (settings: S) => void) => ReactNode;
  onAssign: (classIds: readonly string[], settings: S) => Promise<unknown>;
  onAssigned: (count: number) => void;
}>;

/**
 * AssignDialog gives a list or a course to more classes. The classes are a
 * list with a search, ticked ones first each time the search changes, and the
 * ones that have it at the end, marked and out of reach: their settings are
 * their own, and this dialog does not change them. `fields` draws the
 * settings the classes being added start with. It opens on the search, and
 * Assign with no class ticked says so and goes back to it.
 */
export function AssignDialog<S>({
  open,
  onOpenChange,
  title,
  description,
  returnFocus,
  ...form
}: AssignProps<S> &
  Readonly<{
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    returnFocus?: RefObject<HTMLElement | null> | undefined;
  }>) {
  const search = useRef<HTMLInputElement>(null);
  return (
    <DialogShell
      open={open}
      onOpenChange={onOpenChange}
      width={540}
      className={PHONE_SHEET}
      returnFocus={returnFocus}
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        search.current?.focus();
      }}
    >
      <DialogShellHeader title={title} description={description} />
      <AssignForm {...form} search={search} onCancel={() => onOpenChange(false)} />
    </DialogShell>
  );
}

function AssignForm<S>({
  assigned,
  initial,
  fields,
  onAssign,
  onAssigned,
  search,
  onCancel,
}: AssignProps<S> &
  Readonly<{ search: RefObject<HTMLInputElement | null>; onCancel: () => void }>) {
  const { t } = useTranslation();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [settings, setSettings] = useState(initial);
  const [none, setNone] = useState(false);
  const assign = useMutation({
    mutationFn: () => onAssign([...ticked], settings),
    onSuccess: () => onAssigned(ticked.size),
  });
  const refusal =
    assign.error instanceof ApiError ? assign.error.message : t("common.actionFailed");
  return (
    <DialogForm
      submitLabel={
        ticked.size === 0
          ? t("learning.assign.open")
          : t("learning.assign.submit", { count: ticked.size })
      }
      resting={assign.isPending}
      error={assign.isError ? refusal : null}
      onCancel={onCancel}
      onSubmit={(event) => {
        event.preventDefault();
        if (assign.isPending) return;
        if (ticked.size > 0) {
          assign.mutate();
          return;
        }
        setNone(true);
        search.current?.focus();
      }}
    >
      <ClassPicker
        assigned={assigned}
        ticked={ticked}
        none={none}
        search={search}
        onTick={(id, on) => {
          const next = new Set(ticked);
          if (on) next.add(id);
          else next.delete(id);
          setTicked(next);
          setNone(false);
        }}
      />
      {fields(settings, setSettings)}
    </DialogForm>
  );
}

function inOrder(
  classes: readonly ClassListItem[],
  needle: string,
  first: ReadonlySet<string>,
  assigned: ReadonlySet<string>,
): ClassListItem[] {
  const rank = (id: string) => {
    if (assigned.has(id)) return 2;
    return first.has(id) ? 0 : 1;
  };
  return classes
    .filter((klass) => fold(klass.name).includes(needle))
    .sort((a, b) => rank(a.id) - rank(b.id));
}

function ClassPicker({
  assigned,
  ticked,
  none,
  search,
  onTick,
}: Readonly<{
  assigned: ReadonlySet<string>;
  ticked: ReadonlySet<string>;
  none: boolean;
  search: RefObject<HTMLInputElement | null>;
  onTick: (id: string, on: boolean) => void;
}>) {
  const { t } = useTranslation();
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [first, setFirst] = useState<ReadonlySet<string>>(ticked);
  const classes = useQuery({
    queryKey: ["teacher-classes", "picker", { limit: 100 }],
    queryFn: ({ signal }) => fetchClasses({ limit: 100 }, signal),
  });
  const all = classes.data?.items;
  const needle = fold(query.trim());
  const shown = useMemo(
    () => inOrder(all ?? [], needle, first, assigned),
    [all, needle, first, assigned],
  );

  const step = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const boxes = [
      ...(list.current?.querySelectorAll<HTMLInputElement>("input:enabled") ?? []),
    ];
    const at = boxes.indexOf(event.currentTarget);
    if (at === -1 && event.key === "ArrowUp") return;
    event.preventDefault();
    const next = boxes[event.key === "ArrowDown" ? at + 1 : at - 1];
    if (next !== undefined) next.focus();
    else if (event.key === "ArrowUp") search.current?.focus();
  };

  const body = () => {
    if (all === undefined && classes.isError)
      return (
        <div
          role="alert"
          className="text-muted-fg text-ui flex flex-col items-center gap-2.5 px-4 py-5 text-center"
        >
          {t("learning.assign.classesFailed")}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void classes.refetch()}
          >
            <RotateCw aria-hidden="true" />
            {t("common.retry")}
          </Button>
        </div>
      );
    if (all === undefined)
      return (
        <div role="status" aria-label={t("common.loading")}>
          {["w-[46%]", "w-[62%]", "w-[38%]", "w-[54%]"].map((width) => (
            <div key={width} className="flex min-h-11.5 items-center gap-2.75 px-3">
              <Skeleton className="size-4.5 flex-none" />
              <Skeleton className={cn("h-3", width)} />
            </div>
          ))}
        </div>
      );
    if (shown.length === 0)
      return (
        <p role="status" className="text-muted-fg text-ui px-4 py-6.5 text-center">
          {t(
            all.length === 0 ? "learning.assign.noClasses" : "learning.assign.noMatch",
          )}
        </p>
      );
    return (
      <ul
        ref={list}
        aria-labelledby={`${id}-label`}
        className="max-h-72.5 overflow-y-auto max-[767px]:max-h-49"
      >
        {shown.map((klass) => {
          const has = assigned.has(klass.id);
          const on = ticked.has(klass.id);
          return (
            <li key={klass.id}>
              <label
                className={cn(
                  "flex min-h-11.5 items-center gap-2.75 px-3 py-1.75",
                  has ? "text-muted-fg" : "hover:bg-hover cursor-pointer",
                  on && "bg-muted",
                )}
              >
                <Checkbox
                  checked={on}
                  disabled={has}
                  className="size-4.5"
                  onKeyDown={step}
                  onChange={(event) => onTick(klass.id, event.currentTarget.checked)}
                />
                <span className="text-ui min-w-0 flex-1 leading-[1.4] font-medium wrap-anywhere">
                  {klass.name}
                </span>
                <span className="text-muted-fg text-meta whitespace-nowrap">
                  {has
                    ? t("learning.assign.has")
                    : t("classDetail.studentCount", { count: klass.studentCount })}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <span id={`${id}-label`}>{t("learning.assign.classes")}</span>
        <span aria-live="polite" className="text-muted-fg ml-auto font-normal">
          {ticked.size === 0 ? "" : t("learning.assign.picked", { count: ticked.size })}
        </span>
      </div>
      <div className="overflow-hidden rounded-lg border">
        <SearchInput
          className="w-full border-b [&_input]:h-10.5 [&_input]:rounded-none [&_input]:border-0 [&_input]:bg-transparent [&_input]:shadow-none [&_input]:-outline-offset-2! [&_svg]:top-1/2 [&_svg]:-translate-y-1/2"
          inputRef={search}
          value={query}
          onChange={(next) => {
            setQuery(next);
            setFirst(ticked);
          }}
          placeholder={t("learning.assign.search")}
          field={{
            autoComplete: "off",
            onKeyDown: step,
            "aria-invalid": none || undefined,
            "aria-describedby": none ? `${id}-none` : undefined,
          }}
        />
        {body()}
      </div>
      {none ? (
        <p
          id={`${id}-none`}
          role="alert"
          className="text-danger-ink text-meta flex items-center gap-1.5"
        >
          <CircleAlert aria-hidden="true" className="size-3.5 flex-none" />
          {t("learning.assign.required")}
        </p>
      ) : null}
    </div>
  );
}
