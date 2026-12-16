import type { TFunction } from "i18next";

/*
 * What each page of the landing site names in the head of the document:
 * LandingApp sets it in the browser, and prerender.tsx writes it into the
 * built HTML (issue 192 of Quizzivy/web).
 */

/** Page is one of the site's pages. */
export type Page = "landing" | "privacy" | "status" | "notFound";

/** pageOf is which page an address shows. */
export function pageOf(pathname: string): Page {
  const path =
    pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (path === "/") return "landing";
  if (path === "/privacy") return "privacy";
  if (path === "/status") return "status";
  return "notFound";
}

/**
 * CANONICAL is the address a page names as its own, under the site's
 * published address: the Landing and the notice. The status page and the
 * not-found page name none.
 */
export const CANONICAL = {
  landing: "/",
  privacy: "/privacy",
  status: null,
  notFound: null,
} as const;

/** titleOf is the tab's title for page. */
export function titleOf(page: Page, t: TFunction): string {
  const titles = {
    landing: t("landing.meta.title"),
    privacy: `${t("privacy.title")} · ${t("app.name")}`,
    status: `${t("landing.footer.status")} · ${t("app.name")}`,
    notFound: `${t("notFound.title")} · ${t("app.name")}`,
  };
  return titles[page];
}
