import { expect, type Locator, type Page } from "@playwright/test";

/**
 * look is how the focused control and what stands around it are drawn. A ring
 * may be on the control, on the label or the row that holds it, or beside a
 * hidden input.
 */
function look(element: Element): string {
  const around: (Element | null)[] = [element, element.nextElementSibling];
  let at = element.parentElement;
  for (let n = 0; at !== null && n < 3; n += 1) {
    around.push(at);
    at = at.parentElement;
  }
  return around
    .filter((part) => part !== null)
    .map((part) => {
      const s = getComputedStyle(part);
      return [s.outline, s.boxShadow, s.borderColor, s.backgroundColor].join(" ");
    })
    .join(" | ");
}

/**
 * tabTo moves to `target` with Tab alone, as someone without a mouse does, and
 * fails when it cannot be reached. Every stop on the way has to look different
 * with the focus from how it looks once the focus has moved on.
 */
export async function tabTo(page: Page, target: Locator, most = 60): Promise<void> {
  await expect(target).toBeVisible();
  const unseen: string[] = [];
  for (let press = 0; press <= most; press += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) {
      expect(unseen, "stops that do not show they have the focus").toEqual([]);
      return;
    }
    const stop = await page.evaluateHandle(
      () => document.activeElement ?? document.body,
    );
    const focused = await stop.evaluate(look);
    await page.keyboard.press("Tab");
    // A ring arrives and leaves with a short transition.
    await page.waitForTimeout(200);
    // Only what Tab stops at: a page's main region takes the focus from the
    // router, and says so with its heading.
    const html = await stop.evaluate((element) =>
      element.isConnected && element instanceof HTMLElement && element.tabIndex >= 0
        ? element.outerHTML.slice(0, 160)
        : null,
    );
    if (html !== null && (await stop.evaluate(look)) === focused) unseen.push(html);
  }
  throw new Error(`Tab did not reach ${target.toString()} in ${most} presses`);
}
