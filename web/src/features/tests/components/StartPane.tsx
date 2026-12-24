import { useId, useRef, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import {
  BookOpenText,
  ChevronRight,
  FileUp,
  Library,
  Plus,
  type LucideIcon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StartMenuItems } from "@/features/question-groups/components/StartMenu";
import type { GroupStart } from "@/features/question-groups/kinds";
import { useImportAvailability } from "@/features/imports/availability";
import { cn } from "@/lib/utils";

const ROW =
  "hover:bg-hover data-[state=open]:bg-hover flex w-full items-center gap-3.5 border-t px-3.5 py-3 text-left transition-colors last:rounded-b-xl disabled:opacity-50 min-[768px]:px-5 min-[768px]:py-3.75";

function RowFace({
  icon: Icon,
  label,
  hint,
}: Readonly<{ icon: LucideIcon; label: string; hint: string }>) {
  return (
    <>
      <span className="bg-muted grid size-10 flex-none place-items-center rounded-[10px]">
        <Icon aria-hidden="true" className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14.5px] leading-[1.4] font-semibold">{label}</span>
        <span className="text-muted-fg block text-[13px] leading-[1.45] text-pretty">
          {hint}
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="text-muted-fg size-4 flex-none" />
    </>
  );
}

function Row({
  face,
  className,
  ...props
}: Readonly<{ face: ComponentProps<typeof RowFace> }> & ComponentProps<"button">) {
  return (
    <button type="button" className={cn(ROW, className)} {...props}>
      <RowFace {...face} />
    </button>
  );
}

/**
 * StartPane is what the builder's editor shows while the test has no
 * question: the ways to begin, which are the outline's own buttons said in a
 * line each, and a file or pasted text where this deployment reads them and
 * `importable` says the new test would be the reader's own. It goes once the
 * test has something in it (T-R11.19).
 */
export function StartPane({
  importable,
  onCreateQuestion,
  onCreateGroup,
  onPickFromBank,
}: Readonly<{
  importable: boolean;
  onCreateQuestion: () => void;
  onCreateGroup: (start: GroupStart) => void;
  onPickFromBank: (opener: HTMLElement) => void;
}>) {
  const { t } = useTranslation();
  const heading = useId();
  const picked = useRef(false);
  const imports = useImportAvailability();
  return (
    <section aria-labelledby={heading}>
      <div className="flex flex-col gap-0.75 px-3.5 pt-3.5 pb-3 min-[768px]:px-5 min-[768px]:pt-4.5 min-[768px]:pb-4">
        <h2 id={heading} className="text-[17px] font-semibold tracking-[-0.01em]">
          {t("builder.start.title")}
        </h2>
        <p className="text-muted-fg text-[13.5px]">{t("builder.start.lead")}</p>
      </div>
      <Row
        face={{
          icon: Plus,
          label: t("builder.start.question"),
          hint: t("builder.start.questionHint"),
        }}
        onClick={onCreateQuestion}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Row
            face={{
              icon: BookOpenText,
              label: t("groups.start.button"),
              hint: t("builder.start.sharedHint"),
            }}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="w-87 max-w-(--radix-dropdown-menu-trigger-width) rounded-xl p-1.5"
          onCloseAutoFocus={(event) => {
            if (!picked.current) return;
            picked.current = false;
            event.preventDefault();
          }}
        >
          <StartMenuItems
            onPick={(start) => {
              picked.current = true;
              onCreateGroup(start);
            }}
          />
        </DropdownMenuContent>
      </DropdownMenu>
      <Row
        face={{
          icon: Library,
          label: t("builder.fromQuestionBank"),
          hint: t("builder.start.bankHint"),
        }}
        onClick={(event) => onPickFromBank(event.currentTarget)}
      />
      {importable && imports === "on" ? (
        <Link to="/teacher/imports/new" className={ROW}>
          <RowFace
            icon={FileUp}
            label={t("builder.start.import")}
            hint={t("builder.start.importHint")}
          />
        </Link>
      ) : null}
    </section>
  );
}
