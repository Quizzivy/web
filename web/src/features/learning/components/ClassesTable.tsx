import { useMemo, type RefObject } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Pencil, UserMinus } from "lucide-react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";

/** CLASSES_FROM is the content width from which a class's figures and settings have their own columns. */
export const CLASSES_FROM = 720;

/** ClassFigures is how a class is doing: its students, their average, and how many of them need a look in words, null when none does. */
export type ClassFigures = Readonly<{
  students: number;
  percent: number | null;
  attention: string | null;
}>;

/** AssignedClass is a class that has the content: its settings in one line, and its figures for a reader of student records. */
export type AssignedClass = Readonly<{
  id: string;
  name: string;
  archived: boolean;
  settings: string;
  figures: ClassFigures | null;
}>;

/** ClassAct is what a row's menu asks the page to do. */
export type ClassAct = "edit" | "remove";

function Percent({
  row,
  figures,
  header,
}: Readonly<{ row: AssignedClass; figures: ClassFigures; header: string }>) {
  const locale = useLocale();
  const share = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
  });
  const { percent } = figures;
  return (
    <span className="flex items-center gap-2.5 whitespace-nowrap tabular-nums">
      {percent === null ? (
        <span
          aria-hidden="true"
          className="bg-muted h-1.5 max-w-37.5 min-w-15 flex-1 rounded-md"
        />
      ) : (
        <ProgressBar
          value={percent}
          label={`${header}: ${row.name}`}
          className="max-w-37.5 min-w-15 flex-1"
        />
      )}
      {percent === null ? "—" : share.format(percent / 100)}
    </span>
  );
}

function Attention({
  row,
  figures,
}: Readonly<{ row: AssignedClass; figures: ClassFigures }>) {
  const { t } = useTranslation();
  if (row.archived) return <span className="text-muted-fg">—</span>;
  return (
    <span
      className={cn(
        "text-pretty",
        figures.attention === null ? "text-muted-fg" : "text-warning-ink",
      )}
    >
      {figures.attention ?? t("learning.classes.allFine")}
    </span>
  );
}

function classColumns(
  t: TFunction,
  header: string,
  figured: boolean,
): readonly DataColumn<AssignedClass>[] {
  const figures: readonly DataColumn<AssignedClass>[] = [
    {
      id: "percent",
      header,
      track: "minmax(0,1fr)",
      showFrom: CLASSES_FROM,
      cell: (row) =>
        row.figures === null ? null : (
          <Percent row={row} figures={row.figures} header={header} />
        ),
    },
    {
      id: "attention",
      header: t("learning.classes.attention"),
      track: "minmax(0,1.1fr)",
      showFrom: CLASSES_FROM,
      cell: (row) =>
        row.figures === null ? null : <Attention row={row} figures={row.figures} />,
    },
  ];
  return [
    {
      id: "class",
      header: t("learning.classes.class"),
      track: "minmax(0,1.5fr)",
      cell: (row) => (
        <span className="block min-w-0 wrap-anywhere">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 leading-[1.4] font-semibold">
            {row.name}
            {row.archived ? (
              <Badge variant="secondary">{t("classes.archivedBadge")}</Badge>
            ) : null}
          </span>
          {row.figures === null ? null : (
            <span className="text-muted-fg text-meta block">
              {t("classDetail.studentCount", { count: row.figures.students })}
            </span>
          )}
        </span>
      ),
      aside: (row, shown) =>
        shown.has("settings") ? null : (
          <span className="mt-1.5 flex flex-col gap-1.5">
            {row.figures === null ? null : (
              <>
                <Percent row={row} figures={row.figures} header={header} />
                <Attention row={row} figures={row.figures} />
              </>
            )}
            <span className="text-muted-fg text-pretty">{row.settings}</span>
          </span>
        ),
    },
    ...(figured ? figures : []),
    {
      id: "settings",
      header: t("learning.classes.settings"),
      track: "minmax(0,1.6fr)",
      showFrom: CLASSES_FROM,
      cell: (row) => <span className="text-muted-fg text-pretty">{row.settings}</span>,
    },
  ];
}

/**
 * ClassesTable is the reader's classes that have a list or a course, a row
 * each: how far the class is on average, how many of its students need a
 * look, and the class's own settings. Under 720px of content all of it goes
 * under the class's name. `percentHeader` says what the average counts. A
 * row opens the class with `rowHref`; "Edit" and "Take away" are in its menu
 * with `onAct`, and an archived class has nothing to edit.
 */
export function ClassesTable({
  label,
  percentHeader,
  rows,
  rowHref,
  onAct,
}: Readonly<{
  label: string;
  percentHeader: string;
  rows: readonly AssignedClass[];
  rowHref?: ((row: AssignedClass) => string) | undefined;
  onAct?:
    | ((
        act: ClassAct,
        row: AssignedClass,
        opener: RefObject<HTMLElement | null>,
      ) => void)
    | undefined;
}>) {
  const { t } = useTranslation();
  const figured = rows.some((row) => row.figures !== null);
  const columns = useMemo(
    () => classColumns(t, percentHeader, figured),
    [t, percentHeader, figured],
  );
  return (
    <DataTable
      label={label}
      columns={columns}
      rows={rows}
      rowSize={{ padY: 11 }}
      rowHref={rowHref}
      menuTrack="36px"
      menuLabel={(row) => t("learning.classes.menu", { name: row.name })}
      menu={
        onAct === undefined
          ? undefined
          : (row, { triggerRef }) => (
              <>
                {row.archived ? null : (
                  <>
                    <DropdownMenuItem onSelect={() => onAct("edit", row, triggerRef)}>
                      <Pencil aria-hidden="true" />
                      {t("learning.settings.edit")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => onAct("remove", row, triggerRef)}
                >
                  <UserMinus aria-hidden="true" />
                  {t("learning.classes.remove")}
                </DropdownMenuItem>
              </>
            )
      }
    />
  );
}
