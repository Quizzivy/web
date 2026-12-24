import { useEffect } from "react";
import { matchRoutes, type DataRouter } from "react-router";

type Connection = { saveData?: boolean };

function sparing(): boolean {
  const { connection } = navigator as Navigator & { connection?: Connection };
  return connection?.saveData === true;
}

/**
 * preloadPage fetches the code of the page at `pathname` that the router has
 * not loaded yet. It changes nothing on screen, and a failure is left for the
 * visit itself to meet.
 */
export function preloadPage(router: DataRouter, pathname: string): void {
  for (const { route } of matchRoutes(router.routes, pathname) ?? []) {
    if (typeof route.lazy === "function") void route.lazy();
  }
}

/**
 * usePagePreload fetches a page's code as soon as a link to it is pointed at,
 * touched or focused, so that it is often there by the time the link is
 * followed. It does nothing offline or for someone who asked their browser to
 * spare data.
 */
export function usePagePreload(router: DataRouter): void {
  useEffect(() => {
    let last: Element | null = null;
    const ahead = (event: Event) => {
      const link =
        event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (link === last) return;
      last = link;
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.origin !== window.location.origin || link.target === "_blank") return;
      if (!navigator.onLine || sparing()) return;
      preloadPage(router, link.pathname);
    };
    document.addEventListener("pointerover", ahead, { passive: true });
    document.addEventListener("focusin", ahead);
    return () => {
      document.removeEventListener("pointerover", ahead);
      document.removeEventListener("focusin", ahead);
    };
  }, [router]);
}
