import { useTranslation } from "react-i18next";
import { CircleAlert, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** MediaFailed is a lesson's file that cannot be had: one sentence and "Thử lại". */
export function MediaFailed({
  children,
  onRetry,
}: Readonly<{ children: string; onRetry: () => void }>) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="bg-danger-soft text-ui flex flex-wrap items-center gap-2.5 rounded-xl px-3.5 py-2.5"
    >
      <CircleAlert aria-hidden="true" className="text-danger-ink size-4 flex-none" />
      <span className="min-w-0 flex-[1_1_180px] text-pretty">{children}</span>
      <Button variant="outline" onClick={onRetry}>
        <RotateCw aria-hidden="true" />
        {t("common.retry")}
      </Button>
    </div>
  );
}
