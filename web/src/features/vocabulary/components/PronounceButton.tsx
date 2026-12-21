import { useTranslation } from "react-i18next";
import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { canPronounce, pronounce, type Pronounced } from "../speech";

/**
 * PronounceButton plays a word: its recording when it has one, else the
 * browser's own English voice. It is not drawn when there is neither.
 */
export function PronounceButton({
  word,
  className,
}: Readonly<{ word: Pronounced; className?: string | undefined }>) {
  const { t } = useTranslation();
  if (!canPronounce(word)) return null;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={t("vocabulary.table.playOf", { term: word.term })}
      title={t("vocabulary.table.play")}
      className={cn("text-muted-fg hover:text-fg flex-none", className)}
      onClick={() => pronounce(word)}
    >
      <Volume2 aria-hidden="true" />
    </Button>
  );
}
