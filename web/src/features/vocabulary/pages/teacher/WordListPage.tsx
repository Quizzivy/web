import { useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Copy,
  Ellipsis,
  Pencil,
  Plus,
  RotateCw,
  SearchX,
  Trash2,
  UserPlus,
} from "lucide-react";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/ListState";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAiAvailable, useAiBlock } from "@/features/ai/useAiAvailable";
import { ShareDialog, isOwner, useCanShare } from "@/features/sharing";
import { useCrumbs } from "@/layouts/shell/crumbs";
import { ApiError } from "@/lib/api/errors";
import { useLocale } from "@/lib/i18n/useLocale";
import { notify } from "@/lib/toast";
import { useAuthStore } from "@/stores/auth";
import {
  WORD_LISTS_KEY,
  copyWordList,
  deleteWordList,
  refreshWordList,
  wordListClassesQuery,
  wordListDetailsKey,
  wordListKey,
  wordListQuery,
  type WordList,
} from "../../api";
import { EmptyCard } from "../../components/EmptyCard";
import { GenerateWords, GenerateWordsItem } from "../../components/GenerateWords";
import { NewWordListDialog } from "../../components/NewWordListDialog";
import { ListSkeleton } from "../../components/Skeletons";
import { WordDialog } from "../../components/WordDialog";
import { WordListHead } from "../../components/WordListHead";
import { WordsPanel } from "../../components/WordsPanel";
import { deleteRefusal } from "../../words";

const VOCABULARY = "/teacher/vocabulary";

const HEAD_BUTTON = "shadow-card h-9 max-[767px]:h-10";

type Dialog = "add" | "share" | "details" | "delete" | "copy" | "generate" | null;

function notFound(cause: unknown): boolean {
  return cause instanceof ApiError && (cause.status === 404 || cause.status === 400);
}

/**
 * WordListPage is one word list at /teacher/vocabulary/:id. Its buttons
 * follow the reader's access: the owner adds words, by hand or from a text,
 * shares, edits the name and level and deletes; Can edit does the same but for sharing and deleting,
 * and may make a copy; Can use only makes a copy. A list that is gone, or is
 * no longer shared, leads back to Vocabulary.
 */
export default function WordListPage() {
  const { t } = useTranslation();
  const { id = "" } = useParams<{ id: string }>();
  const list = useQuery(wordListQuery(id));
  if (list.data !== undefined) return <ListView key={id} list={list.data} />;
  if (list.isPending) return <ListSkeleton />;
  if (notFound(list.error))
    return (
      <EmptyState
        icon={SearchX}
        hint={t("vocabulary.list.goneBody")}
        action={
          <Button asChild variant="outline" className={HEAD_BUTTON}>
            <Link to={VOCABULARY}>
              <ArrowLeft aria-hidden="true" />
              {t("vocabulary.list.back")}
            </Link>
          </Button>
        }
      >
        {t("vocabulary.list.goneTitle")}
      </EmptyState>
    );
  return (
    <EmptyCard
      alert
      action={
        <Button
          variant="outline"
          className={HEAD_BUTTON}
          onClick={() => void list.refetch()}
        >
          <RotateCw aria-hidden="true" />
          {t("common.retry")}
        </Button>
      }
    >
      {t("vocabulary.loadFailed")}
    </EmptyCard>
  );
}

function ListView({ list }: Readonly<{ list: WordList }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  const navigate = useNavigate();
  const client = useQueryClient();
  const me = useAuthStore((state) => state.user);
  const canShare = useCanShare()(list);
  useCrumbs([{ label: list.name }]);
  const classes = useQuery(wordListClassesQuery(list.id));
  const names = classes.data?.items.map((one) => one.class.name);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string | null>(null);
  const more = useRef<HTMLButtonElement>(null);

  const open = (next: Dialog) => {
    setError(null);
    setDialog(next);
  };
  const close = (next: boolean) => {
    if (!next) setDialog(null);
  };

  const remove = useMutation({
    mutationFn: () => deleteWordList(list.id),
    onSuccess: async () => {
      setDialog(null);
      notify.success(t("vocabulary.list.deleted", { name: list.name }));
      await navigate(VOCABULARY, { replace: true });
      client.removeQueries({ queryKey: wordListKey(list.id) });
      void client.invalidateQueries({ queryKey: WORD_LISTS_KEY });
    },
    onError: (cause) => setError(deleteRefusal(cause, t, locale)),
  });
  const copy = useMutation({
    mutationFn: () => copyWordList(list.id),
    onSuccess: () => {
      setDialog(null);
      notify.success(t("vocabulary.list.copied"));
      void client.invalidateQueries({ queryKey: WORD_LISTS_KEY });
    },
    onError: (cause) =>
      setError(cause instanceof ApiError ? cause.message : t("common.actionFailed")),
  });

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <WordListHead
        list={list}
        classes={names}
        actions={
          <ListActions list={list} canShare={canShare} moreRef={more} onOpen={open} />
        }
      />
      <WordsPanel
        list={list}
        assigned={(names?.length ?? 0) > 0}
        onAdd={() => open("add")}
      />

      <WordDialog list={list} open={dialog === "add"} onOpenChange={close} />
      {list.access === "use" ? null : (
        <GenerateWords
          list={list}
          open={dialog === "generate"}
          onOpenChange={(next) => setDialog(next ? "generate" : null)}
        />
      )}
      <NewWordListDialog
        list={list}
        open={dialog === "details"}
        onOpenChange={close}
        returnFocus={more}
        onSaved={(saved) => {
          setDialog(null);
          client.setQueryData(wordListDetailsKey(list.id), saved);
          void refreshWordList(client, list.id);
          notify.success(t("vocabulary.list.saved"));
        }}
      />
      {canShare ? (
        <ShareDialog
          open={dialog === "share"}
          onOpenChange={close}
          kind="word_list"
          resourceId={list.id}
          name={list.name}
          description={t("vocabulary.words", { count: list.wordCount })}
          onSharedChange={() => void refreshWordList(client, list.id)}
        />
      ) : null}
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(next) => {
          if (!remove.isPending) close(next);
        }}
        icon={Trash2}
        title={t("vocabulary.list.deleteTitle", { name: list.name })}
        description={t("vocabulary.list.deleteBody", { count: list.wordCount })}
        confirmLabel={t("vocabulary.list.delete")}
        destructive
        pending={remove.isPending}
        error={error}
        returnFocus={more}
        onConfirm={() => remove.mutate()}
      />
      <ConfirmDialog
        open={dialog === "copy"}
        onOpenChange={(next) => {
          if (!copy.isPending) close(next);
        }}
        icon={Copy}
        title={t("sharing.withMe.copyTitle", { name: list.name })}
        description={
          isOwner(list, me)
            ? t("vocabulary.list.copyBodyOwner")
            : t("sharing.withMe.copyBody", { owner: list.owner.name })
        }
        confirmLabel={t("sharing.withMe.copy")}
        pending={copy.isPending}
        error={error}
        onConfirm={() => copy.mutate()}
      />
    </div>
  );
}

function ListActions({
  list,
  canShare,
  moreRef,
  onOpen,
}: Readonly<{
  list: WordList;
  canShare: boolean;
  moreRef: RefObject<HTMLButtonElement | null>;
  onOpen: (dialog: Dialog) => void;
}>) {
  const { t } = useTranslation();
  const generates = useAiAvailable();
  const blocked = useAiBlock(generates);
  if (list.access === "use")
    return (
      <Button variant="outline" className={HEAD_BUTTON} onClick={() => onOpen("copy")}>
        <Copy aria-hidden="true" />
        {t("sharing.withMe.copy")}
      </Button>
    );
  const owns = list.access === "owner";
  return (
    <>
      <Button variant="outline" className={HEAD_BUTTON} onClick={() => onOpen("add")}>
        <Plus aria-hidden="true" />
        {t("vocabulary.word.add")}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={moreRef}
            variant="outline"
            size="icon"
            aria-label={t("vocabulary.list.more")}
            className="shadow-card size-9 max-[767px]:size-10"
          >
            <Ellipsis aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-54">
          {canShare ? (
            <DropdownMenuItem onSelect={() => onOpen("share")}>
              <UserPlus aria-hidden="true" />
              {t("sharing.share")}
            </DropdownMenuItem>
          ) : null}
          {owns ? null : (
            <DropdownMenuItem onSelect={() => onOpen("copy")}>
              <Copy aria-hidden="true" />
              {t("sharing.withMe.copy")}
            </DropdownMenuItem>
          )}
          {generates ? (
            <GenerateWordsItem blocked={blocked} onSelect={() => onOpen("generate")} />
          ) : null}
          <DropdownMenuItem onSelect={() => onOpen("details")}>
            <Pencil aria-hidden="true" />
            {t("vocabulary.list.edit")}
          </DropdownMenuItem>
          {owns ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => onOpen("delete")}>
                <Trash2 aria-hidden="true" />
                {t("vocabulary.list.delete")}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
