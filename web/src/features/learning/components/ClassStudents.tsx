import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MessageSquare } from "lucide-react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { directThreadPath } from "@/features/messages/entry";
import { useContentWidthAtLeast } from "@/layouts/shell/contentWidth";
import { cn } from "@/lib/utils";

/** STUDENTS_FROM is the content width from which a student's progress has its own columns. */
export const STUDENTS_FROM = 720;

/**
 * ClassStudent is one student of a class. `detail` is the third column,
 * `status` the fourth, which `warn` colours and `calm` mutes; `brief` says
 * both in one line for a narrow page, or null when the status alone says it
 * all, and `note` is a second line there.
 */
export type ClassStudent = Readonly<{
  id: string;
  name: string;
  done: number;
  total: number;
  detail: string;
  status: string;
  warn: boolean;
  brief: string | null;
  calm?: boolean;
  note?: string | undefined;
}>;

/** StudentHeaders names the columns after the student. */
export type StudentHeaders = Readonly<{
  done: string;
  detail: string;
  status: string;
}>;

function Done({ row, header }: Readonly<{ row: ClassStudent; header: string }>) {
  return (
    <span className="flex items-center gap-2.5 whitespace-nowrap tabular-nums">
      <ProgressBar
        value={row.done}
        max={Math.max(1, row.total)}
        label={`${header}: ${row.name}`}
        className="max-w-37.5 min-w-15 flex-1"
      />
      {row.done} / {row.total}
    </span>
  );
}

function Message({ row, roomy }: Readonly<{ row: ClassStudent; roomy: boolean }>) {
  const { t } = useTranslation();
  return (
    <span className="flex justify-end">
      <Button
        asChild
        variant="outline"
        size={roomy ? "sm" : "icon-xl"}
        className={roomy ? "text-ui h-8.5 px-2.5" : "shadow-none"}
      >
        <Link
          to={directThreadPath(row.id)}
          aria-label={t("learning.students.messageTo", { name: row.name })}
        >
          <MessageSquare aria-hidden="true" />
          {roomy ? t("learning.students.message") : null}
        </Link>
      </Button>
    </span>
  );
}

function studentColumns(
  t: (key: string) => string,
  headers: StudentHeaders,
  roomy: boolean,
  messages: boolean,
): readonly DataColumn<ClassStudent>[] {
  const message: DataColumn<ClassStudent> = {
    id: "message",
    header: t("learning.students.message"),
    hideHeader: true,
    track: roomy ? "112px" : "40px",
    cell: (row) => <Message row={row} roomy={roomy} />,
  };
  return [
    {
      id: "student",
      header: t("learning.students.student"),
      track: "minmax(0,1.4fr)",
      cell: (row) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <Avatar name={row.name} />
          <span className="min-w-0 leading-[1.35] font-semibold wrap-anywhere">
            {row.name}
          </span>
        </span>
      ),
      aside: (row, shown) =>
        shown.has("done") ? null : (
          <span className="mt-1.5 flex flex-col gap-1.5">
            <Done row={row} header={headers.done} />
            <span
              className={cn("text-sm", row.warn ? "text-warning-ink" : "text-muted-fg")}
            >
              {row.brief ?? row.status}
            </span>
            {row.note === undefined ? null : (
              <span className="text-muted-fg text-sm text-pretty">{row.note}</span>
            )}
          </span>
        ),
    },
    {
      id: "done",
      header: headers.done,
      track: "minmax(0,1.1fr)",
      showFrom: STUDENTS_FROM,
      cell: (row) => <Done row={row} header={headers.done} />,
    },
    {
      id: "detail",
      header: headers.detail,
      track: "minmax(0,1.2fr)",
      showFrom: STUDENTS_FROM,
      cell: (row) => <span className="text-muted-fg text-pretty">{row.detail}</span>,
    },
    {
      id: "status",
      header: headers.status,
      track: "minmax(0,1.2fr)",
      showFrom: STUDENTS_FROM,
      cell: (row) => (
        <span
          className={cn(
            "text-pretty",
            row.calm === true && "text-muted-fg",
            row.warn && "text-warning-ink",
          )}
        >
          {row.status}
        </span>
      ),
    },
    ...(messages ? [message] : []),
  ];
}

/**
 * ClassStudents is a class's students with how far each one is with a list or
 * a course, in the order the server gives: the ones who need a look first.
 * Under 720px of content the figures go under the name. "Message" opens the
 * direct thread with that student and is offered with `messages`.
 */
export function ClassStudents({
  label,
  headers,
  rows,
  messages,
  empty,
  footer,
}: Readonly<{
  label: string;
  headers: StudentHeaders;
  rows: readonly ClassStudent[];
  messages: boolean;
  empty?: ReactNode;
  footer?: ReactNode;
}>) {
  const { t } = useTranslation();
  const roomy = useContentWidthAtLeast(STUDENTS_FROM);
  const columns = useMemo(
    () => studentColumns(t, headers, roomy, messages),
    [t, headers, roomy, messages],
  );
  return (
    <DataTable
      label={label}
      columns={columns}
      rows={rows}
      rowSize={{ padY: 11 }}
      empty={empty}
      footer={footer}
    />
  );
}
