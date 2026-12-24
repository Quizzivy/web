import { useTranslation } from "react-i18next";
import { useRouteError } from "react-router";
import { reloadApp } from "@/app/boot/reopen";
import { Unreached } from "@/app/Unreached";
import { Gone } from "@/components/shared/Gone";
import { homePathFor } from "@/features/auth/home";
import { isGone } from "@/lib/api/errors";
import { useAuthStore } from "@/stores/auth";

/** What Chromium, Firefox, Safari and Vite's loader say of code that did not arrive. */
const LOST_CODE =
  /dynamically imported module|importing a module script failed|unable to preload css/i;

/**
 * PageBoundary is the error boundary of a page inside a console. Something
 * the API does not have, or does not show this reader, gets the "not found"
 * card, and a part of the page whose code did not arrive the lost connection
 * one; the bar and the destinations stay. Anything else is `ErrorBoundary`'s.
 */
export function PageBoundary() {
  const error = useRouteError();
  const { t } = useTranslation();
  const home = useAuthStore((s) => homePathFor(s.user));
  if (isGone(error))
    return (
      <Gone title={t("gone.title")} hint={t("gone.hint")} to={home}>
        {t("notFound.action")}
      </Gone>
    );
  if (error instanceof Error && LOST_CODE.test(error.message))
    return <Unreached frame="page" onRetry={reloadApp} />;
  throw error;
}
