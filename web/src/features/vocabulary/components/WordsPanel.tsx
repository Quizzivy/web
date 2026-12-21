import { useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { FolderInput, Plus, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { BulkActions, BulkBarButton } from "@/components/shared/BulkActions";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { SearchInput, TOOLBAR_SEARCH } from "@/components/shared/SearchInput";
import { Pager } from "@/components/shared/data/Pager";
import { Button } from "@/components/ui/button";
import { useCan } from "@/features/auth/permissions";
import { isOwner } from "@/features/sharing";
import { useBulkSelection } from "@/hooks/useBulkSelection";
import { trimmed, useDebouncedInput } from "@/hooks/useDebouncedInput";
import { useListFilters } from "@/hooks/useListFilters";
import { usePage, usePageSize } from "@/hooks/usePage";
import { ApiError } from "@/lib/api/errors";
import { notify } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth";
import {
  bulkWords,
  refreshWordList,
  wordListStatsQuery,
  wordsQuery,
  type WordBand,
  type WordBulkAction,
  type WordList,
  type WordRow,
} from "../api";
import { bulkFailures } from "../words";
import { EmptyCard } from "@/features/learning/components/EmptyCard";
import { MoveWordsDialog } from "./MoveWordsDialog";
import { ProgressCard } from "./ProgressCard";
import { WordsSkeleton } from "./Skeletons";
import { WordDialog } from "./WordDialog";
import { WordTable, type WordAct } from "./WordTable";

const BANDS: readonly WordBand[] = ["mastered", "learning", "hard", "not_started"];

const HEAD_BUTTON = "shadow-card h-9 max-[767px]:h-10";

const DONE = {
  move: "vocabulary.bulk.moved",
  reset_progress: "vocabulary.bulk.resetDone",
  delete: "vocabulary.bulk.deleted",
} as const satisfies Record<WordBulkAction["action"], string>;

type Asking = "move" | "reset" | "deleteMany" | "edit" | "deleteOne" | null;

type BulkRun = Readonly<{
  action: WordBulkAction["action"];
  words: readonly WordRow[];
  target?: Readonly<{ id: string; name: string }>;
}>;

/**
 * WordsPanel is a list's words: how they are going, for a reader of student
 * records once a class has the list, then a search, the bar of what the
 * selected words can take, and the table. The search, the band and the page
 * live in the address. A list with no word is one sentence and "Add word".
 * Only a reader who may edit gets the bar, the checkboxes and the menus, and
 * only the list's owner can move words, since the other list must be theirs.
 */
export function WordsPanel({
  list,
  assigned,
  onAdd,
}: Readonly<{ list: WordList; assigned: boolean; onAdd: () => void }>) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const readsStudents = useCan("people.students.read");
  const me = useAuthStore((state) => state.user);
  const edits = list.access !== "use";
  const { params, setParams, setFilter } = useListFilters();
  const query = params.get("q") ?? "";
  const [typed, setTyped] = useDebouncedInput(
    query,
    (value) => setFilter("q", value),
    trimmed,
  );
  const q = query.trim();
  const band =
    assigned && readsStudents
      ? (BANDS.find((one) => one === params.get("band")) ?? null)
      : null;
  const [limit] = usePageSize();
  const [page] = usePage(JSON.stringify({ q, band, limit }));
  const bulk = useBulkSelection<WordRow>();
  const [asking, setAsking] = useState<Asking>(null);
  const [word, setWord] = useState<WordRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  const words = useQuery({
    ...wordsQuery(list.id, { q, band, page, limit }),
    placeholderData: keepPreviousData,
  });
  const stats = useQuery({
    ...wordListStatsQuery(list.id),
    enabled: assigned && readsStudents,
  });

  const ask = (next: Asking) => {
    setError(null);
    setAsking(next);
  };
  const act = (
    kind: WordAct,
    chosen: WordRow,
    trigger: RefObject<HTMLElement | null>,
  ) => {
    opener.current = trigger.current;
    setWord(chosen);
    ask(kind === "edit" ? "edit" : "deleteOne");
  };

  const run = useMutation({
    mutationFn: ({ action, words: chosen, target }: BulkRun) =>
      bulkWords(list.id, {
        action,
        wordIds: chosen.map((one) => one.id),
        ...(target === undefined ? {} : { targetListId: target.id }),
      }),
    onSuccess: (result, { action, words: chosen, target }) => {
      setAsking(null);
      const failed = new Set(result.failed.map((one) => one.wordId));
      bulk.remove(chosen.map((one) => one.id).filter((id) => !failed.has(id)));
      const done = t(DONE[action], { count: result.done, name: target?.name ?? "" });
      const only = asking === "deleteOne" ? chosen[0] : undefined;
      const message =
        only === undefined ? done : t("vocabulary.word.deleted", { term: only.term });
      const left = bulkFailures(result, t);
      if (left === undefined) notify.success(message);
      else if (result.done > 0) notify.warning(message, { description: left });
      else notify.error(left);
      void refreshWordList(client, list.id);
    },
    onError: (cause) =>
      setError(cause instanceof ApiError ? cause.message : t("common.actionFailed")),
  });

  const selected = [...bulk.selected.values()];
  const count = selected.length;
  const closing = (next: boolean) => {
    if (!next && !run.isPending) setAsking(null);
  };
  const clear = () =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const name of ["q", "band", "page"]) next.delete(name);
        return next;
      },
      { replace: true },
    );
  const filtered = q !== "" || band !== null;
  const data = words.data;

  if (list.wordCount === 0)
    return (
      <EmptyCard
        action={
          edits ? (
            <Button variant="outline" className={HEAD_BUTTON} onClick={onAdd}>
              <Plus aria-hidden="true" />
              {t("vocabulary.word.add")}
            </Button>
          ) : undefined
        }
      >
        {t("vocabulary.table.empty")}
      </EmptyCard>
    );

  const table = () => {
    if (data !== undefined)
      return (
        <WordTable
          label={list.name}
          words={data.items}
          selection={bulk}
          onAct={edits ? act : undefined}
          empty={
            data.items.length === 0 ? (
              <span className="flex flex-col items-center gap-3">
                <span>{t("vocabulary.table.noMatch")}</span>
                {filtered ? (
                  <Button variant="outline" className={HEAD_BUTTON} onClick={clear}>
                    {t("vocabulary.table.clear")}
                  </Button>
                ) : null}
              </span>
            ) : null
          }
          footer={
            <Pager
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              noun={(n) => t("vocabulary.table.noun", { count: n })}
            />
          }
        />
      );
    if (words.isError)
      return (
        <EmptyCard
          alert
          action={
            <Button
              variant="outline"
              className={HEAD_BUTTON}
              onClick={() => void words.refetch()}
            >
              <RotateCw aria-hidden="true" />
              {t("common.retry")}
            </Button>
          }
        >
          {t("vocabulary.table.failed")}
        </EmptyCard>
      );
    return (
      <div role="status" aria-label={t("common.loading")}>
        <WordsSkeleton />
      </div>
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {stats.data === undefined ? null : (
        <ProgressCard
          stats={stats.data}
          band={band}
          onBand={(next) => setFilter("band", next)}
        />
      )}
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <SearchInput
            className={cn(TOOLBAR_SEARCH, "flex-[0_1_280px]")}
            value={typed}
            onChange={setTyped}
            placeholder={t("vocabulary.table.search")}
          />
        </div>
        {edits ? (
          <BulkActions
            selected={selected}
            name={(one) => one.term}
            actions={[]}
            onRemoved={bulk.remove}
            onClear={bulk.clear}
            onSettled={() => refreshWordList(client, list.id)}
          >
            {isOwner(list, me) ? (
              <BulkBarButton icon={FolderInput} onClick={() => ask("move")}>
                {t("vocabulary.bulk.move")}
              </BulkBarButton>
            ) : null}
            <BulkBarButton icon={RotateCcw} onClick={() => ask("reset")}>
              {t("vocabulary.bulk.reset")}
            </BulkBarButton>
            <BulkBarButton icon={Trash2} onClick={() => ask("deleteMany")}>
              {t("vocabulary.bulk.delete")}
            </BulkBarButton>
          </BulkActions>
        ) : null}
        {table()}
      </div>

      <MoveWordsDialog
        open={asking === "move"}
        onOpenChange={closing}
        from={list.id}
        count={count}
        pending={run.isPending}
        error={error}
        onMove={(target) => run.mutate({ action: "move", words: selected, target })}
      />
      <ConfirmDialog
        open={asking === "reset"}
        onOpenChange={closing}
        icon={RotateCcw}
        title={t("vocabulary.bulk.resetTitle", { count })}
        description={t("vocabulary.bulk.resetBody")}
        confirmLabel={t("vocabulary.bulk.reset")}
        destructive
        pending={run.isPending}
        error={error}
        onConfirm={() => run.mutate({ action: "reset_progress", words: selected })}
      />
      <ConfirmDialog
        open={asking === "deleteMany"}
        onOpenChange={closing}
        icon={Trash2}
        title={t("vocabulary.bulk.deleteTitle", { count })}
        description={t("vocabulary.bulk.deleteBody")}
        confirmLabel={t("vocabulary.bulk.delete")}
        destructive
        pending={run.isPending}
        error={error}
        onConfirm={() => run.mutate({ action: "delete", words: selected })}
      />
      <ConfirmDialog
        open={asking === "deleteOne"}
        onOpenChange={closing}
        icon={Trash2}
        title={t("vocabulary.word.deleteTitle", { term: word?.term ?? "" })}
        description={t("vocabulary.word.deleteBody")}
        confirmLabel={t("vocabulary.word.delete")}
        destructive
        pending={run.isPending}
        error={error}
        returnFocus={opener}
        onConfirm={() => {
          if (word !== null) run.mutate({ action: "delete", words: [word] });
        }}
      />
      <WordDialog
        list={list}
        word={word}
        open={asking === "edit"}
        onOpenChange={(next) => {
          if (!next) setAsking(null);
        }}
        returnFocus={opener}
      />
    </div>
  );
}
