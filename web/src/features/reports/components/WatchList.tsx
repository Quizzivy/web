import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MessageSquare } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { directThreadPath } from "@/features/messages/entry";
import type { WatchRow } from "../api";
import { REASONS } from "../view";

const ROW = "flex flex-wrap items-center gap-3 border-t px-3.5 py-3 min-[768px]:px-4.5";

/**
 * WatchList is "Students to check in with": up to ten students, each with
 * their class and the one reason the report gives, most urgent first, and
 * "Message", which opens R7's direct thread with them. It is offered only to
 * a reader who opens Messages.
 */
export function WatchList({
  rows,
  canMessage,
}: Readonly<{ rows: readonly WatchRow[]; canMessage: boolean }>) {
  const { t } = useTranslation();
  if (rows.length === 0)
    return (
      <p className="text-muted-fg text-ui border-t px-3.5 py-4 min-[768px]:px-4.5">
        {t("reports.watchEmpty")}
      </p>
    );
  return (
    <ul>
      {rows.map((row) => {
        const look = REASONS[row.reason];
        const Icon = look.icon;
        return (
          <li key={`${row.student.id}:${row.class.id}`} className={ROW}>
            <Avatar name={row.student.name} />
            <span className="min-w-0 flex-[1_1_200px]">
              <span className="text-ui block font-medium break-words">
                {row.student.name}
              </span>
              <span className="text-muted-fg text-meta block break-words">
                {row.class.name}
              </span>
            </span>
            <Badge
              variant={look.tone}
              data-reason={row.reason}
              className="text-meta h-auto py-0.5"
            >
              <Icon aria-hidden="true" className="size-3.25" />
              {t(`reports.reason.${row.reason}`, { count: Math.round(row.value) })}
            </Badge>
            {canMessage ? (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="text-meta px-2.5 max-[767px]:h-9"
              >
                <Link
                  to={directThreadPath(row.student.id)}
                  aria-label={t("reports.messageTo", { name: row.student.name })}
                >
                  <MessageSquare aria-hidden="true" className="size-3.25" />
                  {t("reports.message")}
                </Link>
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** WatchSkeleton is the list waiting: three rows in its shape. */
export function WatchSkeleton() {
  return (
    <div aria-hidden="true">
      {["w-[46%]", "w-[38%]", "w-[52%]"].map((width) => (
        <div key={width} className={ROW}>
          <Skeleton className="size-8 rounded-full" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.75">
            <Skeleton className={`h-3 ${width}`} />
            <Skeleton className="h-2.5 w-[28%]" />
          </span>
          <Skeleton className="h-5.5 w-30" />
        </div>
      ))}
    </div>
  );
}
