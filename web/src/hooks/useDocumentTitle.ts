import { useEffect } from "react";
import { useTranslation } from "react-i18next";

/**
 * useDocumentTitle names the browser tab after the page, "{page} · Quizzivy",
 * or with the product's name alone while the page has no name yet. The
 * teacher and Admin consoles name theirs from the breadcrumb trail
 * (`ConsoleShell`); this is for every page outside them.
 */
export function useDocumentTitle(page: string | null | undefined): void {
  const { t } = useTranslation();
  const app = t("app.name");
  const title = page ? `${page} · ${app}` : app;
  useEffect(() => {
    document.title = title;
  }, [title]);
}
