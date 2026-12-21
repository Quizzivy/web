import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { Plus, RotateCw, Upload } from "lucide-react";
import { CardGrid } from "@/components/shared/CardGrid";
import { SearchInput, TOOLBAR_SEARCH } from "@/components/shared/SearchInput";
import { Pager } from "@/components/shared/data/Pager";
import { Button } from "@/components/ui/button";
import { ShareDialog, useCanShare } from "@/features/sharing";
import { trimmed, useDebouncedInput } from "@/hooks/useDebouncedInput";
import { useListFilters } from "@/hooks/useListFilters";
import { usePage } from "@/hooks/usePage";
import { PageHead } from "@/layouts/shell/PageHead";
import { useDisplayTimeZone } from "@/lib/i18n/datetime";
import { notify } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { WORD_LISTS_KEY, wordListsQuery, type WordListSummary } from "../../api";
import { EmptyCard } from "@/features/learning/components/EmptyCard";
import { ImportWordsDialog } from "../../components/ImportWordsDialog";
import { NewWordListDialog } from "../../components/NewWordListDialog";
import { CardsSkeleton } from "../../components/Skeletons";
import { WordListCard } from "../../components/WordListCard";

const HEAD_BUTTON = "shadow-card h-9 max-[767px]:h-10";

const SEARCH = cn(
  TOOLBAR_SEARCH,
  "flex-[0_1_320px] max-[767px]:flex-[1_1_100%] [&_input]:h-9 max-[767px]:[&_input]:h-10 [&_svg]:top-[10.5px] max-[767px]:[&_svg]:top-[12.5px]",
);

/**
 * VocabularyPage is the teacher's word lists at /teacher/vocabulary: a card
 * each, the most recently changed first, with a search by name once there is
 * a list, "Import words", which makes a list from a file, and "New word
 * list". Both open the list they made. Before any list it is one sentence and
 * one button; while loading, the cards' own shape; and when it cannot load,
 * one sentence and "Retry".
 */
export default function VocabularyPage() {
  useDisplayTimeZone();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const canShare = useCanShare();
  const { params, setFilter } = useListFilters();
  const query = params.get("q") ?? "";
  const [typed, setTyped] = useDebouncedInput(
    query,
    (value) => setFilter("q", value),
    trimmed,
  );
  const q = query.trim();
  const [page] = usePage(q);
  const [dialog, setDialog] = useState<"new" | "import" | null>(null);
  const [sharing, setSharing] = useState<WordListSummary | null>(null);
  const create = useRef<HTMLButtonElement>(null);
  const upload = useRef<HTMLButtonElement>(null);
  const lists = useQuery({
    ...wordListsQuery({ q, page }),
    placeholderData: keepPreviousData,
  });
  const data = lists.data;
  const empty = data !== undefined && data.total === 0 && q === "" && !lists.isFetching;

  const close = (next: boolean) => {
    if (!next) setDialog(null);
  };
  const openList = (id: string) => void navigate(`/teacher/vocabulary/${id}`);
  const newList = (
    <Button variant="outline" className={HEAD_BUTTON} onClick={() => setDialog("new")}>
      <Plus aria-hidden="true" />
      {t("vocabulary.newList")}
    </Button>
  );

  const body = () => {
    if (lists.isError && data === undefined)
      return (
        <EmptyCard
          alert
          action={
            <Button
              variant="outline"
              className={HEAD_BUTTON}
              onClick={() => void lists.refetch()}
            >
              <RotateCw aria-hidden="true" />
              {t("common.retry")}
            </Button>
          }
        >
          {t("vocabulary.listsFailed")}
        </EmptyCard>
      );
    if (data === undefined) return <CardsSkeleton />;
    if (empty) return <EmptyCard action={newList}>{t("vocabulary.empty")}</EmptyCard>;
    if (data.items.length === 0)
      return (
        <EmptyCard
          action={
            <Button
              variant="outline"
              className={HEAD_BUTTON}
              onClick={() => setTyped("")}
            >
              {t("vocabulary.clearSearch")}
            </Button>
          }
        >
          {t("vocabulary.noMatch", { q })}
        </EmptyCard>
      );
    return (
      <CardGrid
        label={t("teacherShell.nav.vocabulary")}
        items={data.items}
        itemKey={(list) => list.id}
        min={280}
      >
        {(list) => (
          <WordListCard list={list} onShare={canShare(list) ? setSharing : undefined} />
        )}
      </CardGrid>
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PageHead
        title={t("teacherShell.nav.vocabulary")}
        description={t("vocabulary.sub")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              ref={upload}
              variant="outline"
              className={HEAD_BUTTON}
              onClick={() => setDialog("import")}
            >
              <Upload aria-hidden="true" />
              {t("vocabulary.import.open")}
            </Button>
            <Button
              ref={create}
              className="h-9 max-[767px]:h-10"
              onClick={() => setDialog("new")}
            >
              <Plus aria-hidden="true" />
              {t("vocabulary.newList")}
            </Button>
          </div>
        }
      />
      {data === undefined || empty ? null : (
        <div className="flex flex-wrap gap-2">
          <SearchInput
            className={SEARCH}
            value={typed}
            onChange={setTyped}
            placeholder={t("vocabulary.search")}
          />
        </div>
      )}
      {body()}
      {data !== undefined && data.total > data.pageSize ? (
        <Pager
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
          noun={(n) => t("vocabulary.noun", { count: n })}
        />
      ) : null}

      <NewWordListDialog
        open={dialog === "new"}
        onOpenChange={close}
        returnFocus={create}
        onSaved={(list) => {
          setDialog(null);
          notify.success(t("vocabulary.list.created", { name: list.name }));
          void client.invalidateQueries({ queryKey: WORD_LISTS_KEY });
          openList(list.id);
        }}
      />
      <ImportWordsDialog
        open={dialog === "import"}
        onOpenChange={close}
        returnFocus={upload}
        onMade={openList}
      />
      {sharing === null ? null : (
        <ShareDialog
          open
          onOpenChange={(next) => {
            if (!next) setSharing(null);
          }}
          kind="word_list"
          resourceId={sharing.id}
          name={sharing.name}
          description={t("vocabulary.words", { count: sharing.wordCount })}
          onSharedChange={() =>
            void client.invalidateQueries({ queryKey: WORD_LISTS_KEY })
          }
        />
      )}
    </div>
  );
}
