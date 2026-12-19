import { useMemo, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Trash2, Volume2 } from "lucide-react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { ProgressBar } from "@/components/shared/stats/ProgressBar";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import type { BulkSelection } from "@/components/shared/BulkSelection";
import { useContentWidthAtLeast } from "@/layouts/shell/contentWidth";
import { useLocale } from "@/lib/i18n/useLocale";
import { cn } from "@/lib/utils";
import type { WordRow } from "../api";
import { canPronounce, pronounce, type Pronounced } from "../speech";
import { formatPercent } from "@/features/learning/figures";
import { PronounceButton } from "./PronounceButton";

/** EXAMPLE_FROM is the content width from which a word's example has its own column. */
export const EXAMPLE_FROM = 880;

/** KNOW_FROM is the content width from which "Students know it" has its own column. */
export const KNOW_FROM = 600;

/** WordAct is what a row's menu asks the page to do. */
export type WordAct = "edit" | "delete";

function heard(word: WordRow): Pronounced {
  return { term: word.term, audioUrl: word.audio?.url ?? null };
}

function BandPill({
  word,
  className,
}: Readonly<{ word: WordRow; className?: string }>) {
  const { t } = useTranslation();
  if (word.band !== "hard" && word.band !== "not_started") return null;
  return (
    <Badge
      variant={word.band === "hard" ? "danger" : "secondary"}
      className={cn(word.band === "not_started" && "bg-muted text-muted-fg", className)}
    >
      {t(`vocabulary.band.${word.band}`)}
    </Badge>
  );
}

function Term({ word }: Readonly<{ word: WordRow }>) {
  const { t } = useTranslation();
  return (
    <span className="block min-w-0">
      <span className="flex items-center gap-1.5 font-semibold">
        <span lang="en" title={word.term} className="truncate">
          {word.term}
        </span>
        <PronounceButton word={heard(word)} />
      </span>
      {word.partOfSpeech === null ? null : (
        <span className="text-muted-fg block text-xs italic">
          {t(`vocabulary.pos.${word.partOfSpeech}`)}
        </span>
      )}
    </span>
  );
}

function Meaning({
  word,
  shown,
}: Readonly<{ word: WordRow; shown: ReadonlySet<string> }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  return (
    <span className="block min-w-0 wrap-anywhere">
      <span className="block">{word.meaning}</span>
      {shown.has("example") || word.example === null ? null : (
        <span lang="en" className="text-muted-fg text-meta mt-0.5 block text-pretty">
          {word.example}
        </span>
      )}
      {shown.has("know") || word.band === null ? null : (
        <span className="text-muted-fg mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
          {word.band === "not_started" || word.knownPercent === null
            ? null
            : t("vocabulary.table.knowIt", {
                pct: formatPercent(word.knownPercent, locale),
              })}
          <BandPill word={word} className="h-5 px-1.75" />
        </span>
      )}
    </span>
  );
}

function Known({ word }: Readonly<{ word: WordRow }>) {
  const { t } = useTranslation();
  const locale = useLocale();
  if (word.band === "not_started") return <BandPill word={word} className="px-2" />;
  const known = word.knownPercent;
  return (
    <span className="flex items-center gap-2">
      {known === null ? (
        <span aria-hidden="true" className="bg-muted h-1.5 flex-1 rounded-md" />
      ) : (
        <ProgressBar
          value={known}
          label={t("vocabulary.table.knownBar", { term: word.term })}
          className="flex-1"
        />
      )}
      <span className="text-meta w-8.5 text-right tabular-nums">
        {known === null ? "—" : formatPercent(known, locale)}
      </span>
      <BandPill word={word} className="px-2" />
    </span>
  );
}

function wordColumns(
  t: (key: string) => string,
  roomy: boolean,
): readonly DataColumn<WordRow>[] {
  return [
    {
      id: "word",
      header: t("vocabulary.table.word"),
      track: roomy ? "minmax(120px,1fr)" : "minmax(0,1fr)",
      cell: (word) => <Term word={word} />,
    },
    {
      id: "meaning",
      header: t("vocabulary.table.meaning"),
      track: roomy ? "minmax(140px,1.2fr)" : "minmax(0,1fr)",
      cell: (word, shown) => <Meaning word={word} shown={shown} />,
    },
    {
      id: "example",
      header: t("vocabulary.table.example"),
      track: "minmax(200px,2.2fr)",
      showFrom: EXAMPLE_FROM,
      cell: (word) => (
        <span
          lang="en"
          className="text-muted-fg block min-w-0 text-sm text-pretty wrap-anywhere"
        >
          {word.example}
        </span>
      ),
    },
    {
      id: "know",
      header: t("vocabulary.table.know"),
      track: "190px",
      showFrom: KNOW_FROM,
      cell: (word) => <Known word={word} />,
    },
  ];
}

/**
 * WordTable is a list's words. The example has a column from 880px of content
 * and "Students know it" from 600px; narrower, both go under the meaning. The
 * bars have one colour, and "Hard" or "Not started" is said in words; the
 * figure is a dash while no class has the list. Without `onAct` the reader
 * may not edit, so a row has neither a checkbox nor a menu.
 */
export function WordTable({
  label,
  words,
  selection,
  onAct,
  empty,
  footer,
}: Readonly<{
  label: string;
  words: readonly WordRow[];
  selection: BulkSelection<WordRow>;
  onAct?:
    | ((act: WordAct, word: WordRow, opener: RefObject<HTMLElement | null>) => void)
    | undefined;
  empty?: ReactNode;
  footer?: ReactNode;
}>) {
  const { t } = useTranslation();
  const roomy = useContentWidthAtLeast(KNOW_FROM);
  const columns = useMemo(() => wordColumns(t, roomy), [t, roomy]);
  return (
    <DataTable
      label={label}
      columns={columns}
      rows={words}
      rowSize={{ padY: 10 }}
      padX={roomy ? 16 : 12}
      selection={onAct === undefined ? undefined : selection}
      rowName={(word) => word.term}
      menuTrack="36px"
      menuLabel={(word) => t("vocabulary.table.menu", { term: word.term })}
      menu={
        onAct === undefined
          ? undefined
          : (word, { triggerRef }) => (
              <>
                <DropdownMenuItem onSelect={() => onAct("edit", word, triggerRef)}>
                  <Pencil aria-hidden="true" />
                  {t("vocabulary.word.edit")}
                </DropdownMenuItem>
                {canPronounce(heard(word)) ? (
                  <DropdownMenuItem onSelect={() => pronounce(heard(word))}>
                    <Volume2 aria-hidden="true" />
                    {t("vocabulary.table.play")}
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => onAct("delete", word, triggerRef)}
                >
                  <Trash2 aria-hidden="true" />
                  {t("vocabulary.word.delete")}
                </DropdownMenuItem>
              </>
            )
      }
      empty={empty}
      footer={footer}
    />
  );
}
