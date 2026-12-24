import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { RotateCw, WifiOff } from "lucide-react";
import { ErrorActions, ErrorScreen } from "@/app/pages/ErrorScreen";
import { UnexpectedErrorArt } from "@/app/pages/errorArt";
import { EmptyState } from "@/components/shared/ListState";
import { Button } from "@/components/ui/button";
import { useAppState } from "@/stores/appState";

/** UnreachedFrame is where the card stands: in a console's page, or as a whole screen. */
export type UnreachedFrame = "page" | "screen";

/** How long after the browser is back online each try is made: the first often comes too early. */
const TRIES_MS = [0, 2_000, 5_000] as const;

function watchOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * Unreached stands where a page's code did not arrive: inside the console,
 * whose bar and tabs stay, or as a screen of its own. It tries again on the
 * button and by itself once the browser is back online. When a newer build is
 * the reason, the update card opens over it.
 */
export function Unreached({
  frame,
  onRetry,
}: Readonly<{ frame: UnreachedFrame; onRetry: () => Promise<void> }>) {
  const { t } = useTranslation();
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine);
  const updateReady = useAppState((s) => s.updateReady);
  const [trying, setTrying] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    if (updateReady) useAppState.getState().showOverlay({ kind: "update" });
  }, [updateReady]);

  const again = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setTrying(true);
    await onRetry();
    busy.current = false;
    setTrying(false);
  }, [onRetry]);

  useEffect(() => {
    let timers: number[] = [];
    const clear = () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers = [];
    };
    const tryAgain = () => void again();
    const onOnline = () => {
      clear();
      timers = TRIES_MS.map((after) => window.setTimeout(tryAgain, after));
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", clear);
    return () => {
      clear();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", clear);
    };
  }, [again]);

  const title = t(online ? "unreached.title" : "unreached.offlineTitle");
  const body = t(online ? "unreached.body" : "unreached.offlineBody");
  const retry = (
    <Button
      variant={frame === "screen" ? "default" : "outline"}
      className={frame === "screen" ? undefined : "h-9 max-[767px]:h-10"}
      disabled={trying}
      onClick={() => void again()}
    >
      <RotateCw aria-hidden="true" className={trying ? "animate-spin" : undefined} />
      {t("common.retry")}
    </Button>
  );

  if (frame === "screen")
    return (
      <ErrorScreen art={<UnexpectedErrorArt />} title={title} body={body}>
        <ErrorActions>{retry}</ErrorActions>
      </ErrorScreen>
    );
  return (
    <div
      role="alert"
      className="in-[.student-surface]:mx-auto in-[.student-surface]:max-w-205"
    >
      <EmptyState icon={WifiOff} level={1} hint={body} action={retry}>
        {title}
      </EmptyState>
    </div>
  );
}
