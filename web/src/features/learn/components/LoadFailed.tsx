import { useTranslation } from "react-i18next";
import { CloudOff, RotateCw } from "lucide-react";
import { EmptyState } from "@/components/shared/ListState";
import { Button } from "@/components/ui/button";

/** LoadFailed is a read of Learn's that failed: one sentence, what to check, and "Thử lại". */
export function LoadFailed({
  children,
  onRetry,
}: Readonly<{ children: string; onRetry: () => void }>) {
  const { t } = useTranslation();
  return (
    <div role="alert">
      <EmptyState
        icon={CloudOff}
        hint={t("student.learn.failedHint")}
        action={
          <Button variant="outline" className="max-[767px]:h-10" onClick={onRetry}>
            <RotateCw aria-hidden="true" />
            {t("common.retry")}
          </Button>
        }
      >
        {children}
      </EmptyState>
    </div>
  );
}
