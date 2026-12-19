import { useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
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
  Users,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAiAvailable, useAiBlock } from "@/features/ai/useAiAvailable";
import { useCan } from "@/features/auth/permissions";
import { AssignDialog } from "@/features/learning/components/AssignDialog";
import { ShareDialog, useCanShare } from "@/features/sharing";
import { useCrumbs } from "@/layouts/shell/crumbs";
import { ApiError } from "@/lib/api/errors";
import { useLocale } from "@/lib/i18n/useLocale";
import { notify } from "@/lib/toast";
import {
  WORD_LISTS_KEY,
  addWordListClasses,
  copyWordList,
  deleteWordList,
  refreshWordList,
  wordListClassesQuery,
  wordListDetailsKey,
  wordListKey,
  wordListQuery,
  type WordList,
} from "../../api";
import { ClassesPanel } from "../../components/ClassesPanel";
import { EmptyCard } from "@/features/learning/components/EmptyCard";
import { GenerateWords, GenerateWordsItem } from "../../components/GenerateWords";
import { NewWordListDialog } from "../../components/NewWordListDialog";
import { PracticeFields } from "../../components/PracticeFields";
import { ListSkeleton } from "../../components/Skeletons";
import { WordDialog } from "../../components/WordDialog";
import { WordListHead } from "../../components/WordListHead";
import { WordsPanel } from "../../components/WordsPanel";
import { FIRST_PRACTICE } from "../../input";
import { deleteRefusal } from "../../words";

const VOCABULARY = "/teacher/vocabulary";

const HEAD_BUTTON = "shadow-card h-9 max-[767px]:h-10";

const TAB = "h-10.5 gap-2 pb-0 text-base";

type Dialog =
  "add" | "assign" | "share" | "details" | "delete" | "copy" | "generate" | null;

function notFound(cause: unknown): boolean {
  return cause instanceof ApiError && (cause.status === 404 || cause.status === 400);
}

/**
 * WordListPage is one word list at /teacher/vocabulary/:id: its words, and
 * on a second tab (`?tab=classes`) the reader's classes that have it with
 * their progress. Its buttons follow the reader's access: the owner adds
 * words, by hand or from a text, shares, edits the name and level and deletes; Can edit does the same
 * but for sharing and deleting, and may make a copy; Can use only makes a
 * copy. All three give the list to their own classes with
 * `teaching.assignments.write`. A list that is gone, or is no longer shared,
 * leads back to Vocabulary.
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
  const assigns = useCan("teaching.assignments.write");
  const canShare = useCanShare()(list);
  useCrumbs([{ label: list.name }]);
  const classes = useQuery(wordListClassesQuery(list.id));
  const names = classes.data?.items.map((one) => one.class.name);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string | null>(null);
  const more = useRef<HTMLButtonElement>(null);
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "classes" ? "classes" : "words";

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
          <ListActions
            list={list}
            canShare={canShare}
            assigns={assigns}
            moreRef={more}
            onOpen={open}
          />
        }
      />
      <Tabs
        value={tab}
        onValueChange={(next) =>
          setParams(next === "classes" ? { tab: next } : {}, { replace: true })
        }
        className="flex min-w-0 flex-col gap-4"
      >
        <TabsList aria-label={list.name} className="gap-5.5">
          <TabsTrigger value="words" className={TAB}>
            {t("vocabulary.tab.words")} <Count>{list.wordCount}</Count>
          </TabsTrigger>
          <TabsTrigger value="classes" className={TAB}>
            {t("learning.classes.tab")}{" "}
            {names === undefined ? null : <Count>{names.length}</Count>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="words">
          <WordsPanel
            list={list}
            assigned={(names?.length ?? 0) > 0}
            onAdd={() => open("add")}
          />
        </TabsContent>
        <TabsContent value="classes">
          <ClassesPanel list={list} classes={classes} onAssign={() => open("assign")} />
        </TabsContent>
      </Tabs>

      <AssignDialog
        open={dialog === "assign"}
        onOpenChange={close}
        title={t("vocabulary.assign.title", { name: list.name })}
        description={t("vocabulary.assign.body")}
        assigned={new Set(classes.data?.items.map((one) => one.class.id))}
        initial={FIRST_PRACTICE}
        fields={(value, change) => (
          <PracticeFields value={value} words={list.wordCount} onChange={change} />
        )}
        onAssign={(classIds, settings) =>
          addWordListClasses(list.id, classIds, settings)
        }
        onAssigned={(count) => {
          setDialog(null);
          notify.success(t("learning.assign.done", { count }));
          setParams({ tab: "classes" }, { replace: true });
          void refreshWordList(client, list.id);
        }}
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
        description={t("sharing.withMe.copyBody", { owner: list.owner.name })}
        confirmLabel={t("sharing.withMe.copy")}
        pending={copy.isPending}
        error={error}
        onConfirm={() => copy.mutate()}
      />
    </div>
  );
}

function Count({ children }: Readonly<{ children: number }>) {
  const figure = new Intl.NumberFormat(useLocale());
  return (
    <span className="bg-muted text-muted-fg rounded-full px-1.75 py-px text-xs leading-normal font-medium tabular-nums">
      {figure.format(children)}
    </span>
  );
}

function ListActions({
  list,
  canShare,
  assigns,
  moreRef,
  onOpen,
}: Readonly<{
  list: WordList;
  canShare: boolean;
  assigns: boolean;
  moreRef: RefObject<HTMLButtonElement | null>;
  onOpen: (dialog: Dialog) => void;
}>) {
  const { t } = useTranslation();
  const assign = assigns ? (
    <Button className={HEAD_BUTTON} onClick={() => onOpen("assign")}>
      <Users aria-hidden="true" />
      {t("learning.assign.open")}
    </Button>
  ) : null;
  const generates = useAiAvailable();
  const blocked = useAiBlock(generates);
  if (list.access === "use")
    return (
      <>
        <Button
          variant="outline"
          className={HEAD_BUTTON}
          onClick={() => onOpen("copy")}
        >
          <Copy aria-hidden="true" />
          {t("sharing.withMe.copy")}
        </Button>
        {assign}
      </>
    );
  const owns = list.access === "owner";
  return (
    <>
      <Button variant="outline" className={HEAD_BUTTON} onClick={() => onOpen("add")}>
        <Plus aria-hidden="true" />
        {t("vocabulary.word.add")}
      </Button>
      {assign}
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
