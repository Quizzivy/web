import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ChevronRight } from "lucide-react";
import { HOME_ITEM, HOME_ROW } from "@/features/assignments/components/homeStyles";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { cn } from "@/lib/utils";
import type { FlashcardList } from "../api";
import { sessionPath } from "../paths";

function dueText(list: FlashcardList, t: TFunction): string {
  if (list.due > 0) return t("student.learn.due", { count: list.due });
  if (list.words > 0 && list.known === list.words) return t("student.learn.allKnown");
  return t("student.learn.notDue");
}

/**
 * WordListRow is one list of one class: its name, how many of its words the
 * student knows and how many are due. While some are due the row starts a
 * session for this list alone; otherwise it says so and is nothing to press.
 */
export function WordListRow({ list }: Readonly<{ list: FlashcardList }>) {
  const { t } = useTranslation();
  const due = list.due > 0;
  const layout = cn(HOME_ROW, "flex-wrap gap-y-2 min-[768px]:flex-nowrap");
  const body = (
    <>
      <span className="min-w-0 flex-[1_1_190px] min-[768px]:flex-[1_1_240px]">
        <span className="block leading-[1.4] font-semibold break-words">
          {list.name}
        </span>{" "}
        <span className="text-muted-fg text-meta block break-words">
          {list.class.name}
        </span>
      </span>{" "}
      <span className="text-muted-fg text-meta order-last flex flex-[1_1_100%] items-center gap-2.5 whitespace-nowrap tabular-nums min-[768px]:order-none min-[768px]:flex-[0_1_250px]">
        <span aria-hidden="true" className="min-w-12 flex-1">
          <ProgressBar value={list.known} max={list.words} label={list.name} />
        </span>
        {t("student.learn.known", { known: list.known, words: list.words })}
      </span>{" "}
      <span
        className={cn(
          "flex flex-none items-center justify-end gap-1.5 text-sm min-[768px]:w-28",
          due ? "font-semibold" : "text-muted-fg",
        )}
      >
        {dueText(list, t)}
        {due ? (
          <ChevronRight aria-hidden="true" className="text-muted-fg size-4 flex-none" />
        ) : null}
      </span>
    </>
  );
  return (
    <li className={HOME_ITEM}>
      {due ? (
        <Link
          to={sessionPath({ list: list.id })}
          className={cn(layout, "hover:bg-muted")}
        >
          {body}
        </Link>
      ) : (
        <div className={layout}>{body}</div>
      )}
    </li>
  );
}
