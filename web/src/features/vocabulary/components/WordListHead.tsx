import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Callout } from "@/components/shared/Callout";
import { Avatar } from "@/components/ui/avatar";
import { givenName } from "@/features/assignments/studentTime";
import { AccessPill, isOwner } from "@/features/sharing";
import { PageHead } from "@/layouts/shell/PageHead";
import { useAuthStore } from "@/stores/auth";
import type { WordList } from "../api";
import { assignedTo } from "@/features/learning/figures";

/**
 * WordListHead is a list's heading: what a colleague's grant allows, in one
 * band, then the name with its size, level and classes, and the buttons. A
 * colleague also reads whose list it is and their own access. `classes` are
 * the reader's classes that have the list, left out until they are known.
 */
export function WordListHead({
  list,
  classes,
  actions,
}: Readonly<{
  list: WordList;
  classes: readonly string[] | undefined;
  actions: ReactNode;
}>) {
  const { t } = useTranslation();
  const me = useAuthStore((state) => state.user);
  const facts = [
    t("vocabulary.words", { count: list.wordCount }),
    ...(list.level === null ? [] : [t(`bank.level.${list.level}`)]),
    ...(classes === undefined ? [] : [assignedTo(classes, t)]),
  ];
  return (
    <>
      {list.access === "use" ? (
        <Callout lead={t("vocabulary.list.useLead")}>
          {t("vocabulary.list.useRest")}
        </Callout>
      ) : null}
      {list.access === "edit" ? (
        <Callout>
          {t("vocabulary.list.editLead", { name: givenName(list.owner.name) })}
        </Callout>
      ) : null}
      <PageHead
        title={list.name}
        actions={<div className="flex flex-wrap items-center gap-2">{actions}</div>}
      >
        <p className="text-muted-fg mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-base">
          <span>{facts.join(" · ")}</span>
          {isOwner(list, me) ? null : (
            <span className="text-fg inline-flex items-center gap-2">
              <Avatar name={list.owner.name} size="sm" />
              {list.owner.name}
            </span>
          )}
          {list.access === "owner" ? null : <AccessPill access={list.access} />}
        </p>
      </PageHead>
    </>
  );
}
