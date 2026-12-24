import { appBuild, checkForUpdate, fetchLatestBuild } from "@/app/boot/version";

/**
 * reloadApp follows a try that failed: a newer build gets the update card, and
 * the page is loaded again when the server answers with this same build, since
 * a browser may keep a module it once failed to fetch. Without an answer
 * nothing happens, so a lost connection never ends on the browser's own error
 * page.
 */
export async function reloadApp(): Promise<void> {
  const latest = await fetchLatestBuild();
  if (latest === appBuild) window.location.reload();
  else if (latest !== null) await checkForUpdate();
}

/**
 * reopen tries again to fetch code that did not arrive, its stylesheets first,
 * and returns null when it still does not (`reloadApp`).
 */
export async function reopen<T>(open: () => Promise<T>): Promise<T | null> {
  try {
    await reloadStyles();
    return await open();
  } catch {
    await reloadApp();
    return null;
  }
}

/**
 * reloadStyles fetches again each stylesheet that did not arrive. A page's
 * code asks for its stylesheet once and never again, so without this a page
 * opened on a second try would have no styles of its own.
 */
async function reloadStyles(): Promise<void> {
  const lost = [
    ...document.querySelectorAll<HTMLLinkElement>('head link[rel="stylesheet"]'),
  ].filter((link) => link.sheet === null);
  await Promise.all(lost.map(replaceStyle));
}

function replaceStyle(link: HTMLLinkElement): Promise<void> {
  return new Promise((resolve, reject) => {
    const again = link.cloneNode() as HTMLLinkElement;
    again.addEventListener("load", () => resolve());
    again.addEventListener("error", () =>
      reject(new Error(`Unable to load ${link.href}`)),
    );
    link.replaceWith(again);
  });
}
