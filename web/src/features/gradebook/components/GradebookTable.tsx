import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pencil } from "lucide-react";
import { Pager } from "@/components/shared/data/Pager";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar } from "@/components/ui/avatar";
import { AssignmentGradebookDialog } from "@/features/assignments/components/GradebookDialog";
import { categoryLabel } from "@/features/assignments/gradebook";
import { useCan } from "@/features/auth/permissions";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import type { Gradebook, GradebookColumn } from "../api";
import { percentText } from "../cells";
import { GradeCell } from "./GradeCell";

const CARD = "bg-card shadow-card overflow-hidden rounded-xl border";

const TABLE = "text-ui w-full border-separate border-spacing-0 leading-normal";

const HEAD = "bg-muted text-muted-fg font-medium";

const STUDENT_HEAD = "text-meta sticky left-0 z-1 py-2.5 text-left";

const FINAL_HEAD =
  "text-meta text-fg min-w-22.5 border-l px-4 py-2.5 text-right font-semibold whitespace-nowrap";

const ROW_CELL = "border-t";

function useWide() {
  return useMediaQuery("(min-width: 768px)");
}

function StudentHead({ wide }: Readonly<{ wide: boolean }>) {
  const { t } = useTranslation();
  return (
    <th
      scope="col"
      className={cn(HEAD, STUDENT_HEAD, wide ? "min-w-45 px-4" : "w-32 min-w-32 px-3")}
    >
      {t("gradebook.page.student")}
    </th>
  );
}

function ColumnHead({
  column,
  canEdit,
  onEdit,
}: Readonly<{
  column: GradebookColumn;
  canEdit: boolean;
  onEdit: (column: GradebookColumn) => void;
}>) {
  const { t } = useTranslation();
  const meta = t("gradebook.share", {
    category: categoryLabel(column.category, t),
    weight: column.weight,
  });
  const text = (
    <>
      <span className="text-fg block whitespace-nowrap">{column.title}</span>
      <span className="block font-normal whitespace-nowrap">{meta}</span>
    </>
  );
  return (
    <th
      scope="col"
      className={cn(HEAD, "min-w-24 px-0.5 py-2 text-center text-xs leading-[1.3]")}
    >
      {canEdit ? (
        <button
          type="button"
          title={t("gradebook.page.editColumn", { title: column.title })}
          aria-label={`${column.title}, ${meta}. ${t("gradebook.page.editColumn", { title: column.title })}`}
          onClick={() => onEdit(column)}
          className="group hover:bg-hover focus-visible:bg-hover relative mx-auto block rounded-md px-1.5 py-0.5"
        >
          {text}
          <Pencil
            aria-hidden="true"
            className="text-muted-fg absolute top-1 right-0.5 size-3 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        </button>
      ) : (
        text
      )}
    </th>
  );
}

function FinalCell({ value }: Readonly<{ value: number | null }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <td className={cn(ROW_CELL, "border-l px-4 text-right font-semibold tabular-nums")}>
      {value === null ? (
        <span className="text-muted-fg font-normal">—</span>
      ) : (
        t("gradebook.percent", { value: percentText(value, locale) })
      )}
    </td>
  );
}

function StudentCell({
  name,
  wide,
  tint,
}: Readonly<{ name: string; wide: boolean; tint: boolean }>) {
  return (
    <th
      scope="row"
      className={cn(
        ROW_CELL,
        "bg-card sticky left-0 z-1 h-12 text-left font-medium",
        wide ? "px-4" : "px-3",
      )}
    >
      {tint ? (
        <span aria-hidden="true" className="bg-brand-soft absolute inset-0" />
      ) : null}
      <span className="relative flex items-center gap-2.5">
        {wide ? <Avatar name={name} size="28" /> : null}
        <span className={cn("min-w-0 truncate", !wide && "max-w-26")}>{name}</span>
      </span>
    </th>
  );
}

/**
 * GradebookTable is the deck's gradebook card: a sticky Student column (a
 * 28px avatar and the name, the name alone at 128px below 768px), one column
 * per assessment with its name and "{category} · {weight}%", the grades as
 * GradeCell chips, and a Final column, then the product's Pager with
 * "students" as its noun. With `teaching.assignments.write` a column's header
 * is a button that opens the assignment's Gradebook dialog (T-R9.6), and the
 * save refetches the gradebook. `highlight` is the student of `?student=`:
 * the row is tinted and scrolled to.
 */
export function GradebookTable({
  data,
  highlight,
}: Readonly<{ data: Gradebook; highlight: string | null }>) {
  const { t } = useTranslation();
  const wide = useWide();
  const canEdit = useCan("teaching.assignments.write");
  const [editing, setEditing] = useState<GradebookColumn | null>(null);
  const tinted = useRef<HTMLTableRowElement>(null);
  const hasTint = data.items.some((row) => row.student.id === highlight);

  useEffect(() => {
    if (hasTint) tinted.current?.scrollIntoView?.({ block: "center" });
  }, [hasTint, highlight]);

  return (
    <div className={CARD}>
      <div className="overflow-x-auto">
        <table className={cn(TABLE, wide && "min-w-215")}>
          <caption className="sr-only">{t("gradebook.page.tableLabel")}</caption>
          <thead>
            <tr>
              <StudentHead wide={wide} />
              {data.columns.map((column) => (
                <ColumnHead
                  key={column.assignmentId}
                  column={column}
                  canEdit={canEdit}
                  onEdit={setEditing}
                />
              ))}
              <th scope="col" className={cn(HEAD, FINAL_HEAD)}>
                {t("gradebook.page.final")}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((row) => {
              const tint = row.student.id === highlight;
              return (
                <tr
                  key={row.student.id}
                  ref={tint ? tinted : undefined}
                  aria-current={tint || undefined}
                  className={cn(tint && "bg-brand-soft")}
                >
                  <StudentCell name={row.student.name} wide={wide} tint={tint} />
                  {row.cells.map((cell) => (
                    <td
                      key={cell.assignmentId}
                      className={cn(ROW_CELL, "p-1.5 text-center")}
                    >
                      <GradeCell cell={cell} />
                    </td>
                  ))}
                  <FinalCell value={row.final} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        sizes={[data.pageSize]}
        noun={(count) => t("students.noun", { count })}
      />
      {editing === null ? null : (
        <AssignmentGradebookDialog
          assignmentId={editing.assignmentId}
          initial={{ category: editing.category, weight: editing.weight }}
          description={editing.title}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/**
 * GradebookSkeleton is the loading table (DG-83): the Student and Final
 * headers, six rows of placeholder chips under six columns, and "Loading…"
 * in the card's footer.
 */
export function GradebookSkeleton() {
  const { t } = useTranslation();
  const wide = useWide();
  const widths = ["w-[58%]", "w-[46%]", "w-[52%]", "w-[62%]", "w-[44%]", "w-[54%]"];
  const columns = Array.from({ length: 6 }, (_, index) => index);
  const blank: ReactNode = <span className="block h-7.5" />;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t("common.loading")}
      className={CARD}
    >
      <div className="overflow-hidden">
        <table className={cn(TABLE, wide && "min-w-215")}>
          <thead>
            <tr>
              <StudentHead wide={wide} />
              {columns.map((index) => (
                <th key={index} className={cn(HEAD, "min-w-24 px-1 py-2")}>
                  {blank}
                </th>
              ))}
              <th className={cn(HEAD, FINAL_HEAD)}>{t("gradebook.page.final")}</th>
            </tr>
          </thead>
          <tbody>
            {widths.map((width) => (
              <tr key={width}>
                <td className={cn(ROW_CELL, "h-12", wide ? "px-4" : "px-3")}>
                  <span className="flex items-center gap-2.5">
                    {wide ? (
                      <Skeleton className="size-7 flex-none rounded-full" />
                    ) : null}
                    <Skeleton className={cn("h-3 rounded-sm", width)} />
                  </span>
                </td>
                {columns.map((index) => (
                  <td key={index} className={cn(ROW_CELL, "p-1.5 text-center")}>
                    <Skeleton className="mx-auto h-7 w-14 rounded-sm" />
                  </td>
                ))}
                <td className={cn(ROW_CELL, "border-l px-4")}>
                  <Skeleton className="ml-auto h-3 w-9.5 rounded-sm" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-muted-fg text-meta border-t p-2.5 text-center">
        {t("common.loading")}
      </p>
    </div>
  );
}
