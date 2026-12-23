import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** What WCAG 2.2 asks at levels A and AA, as far as a program can check it. */
const LEVELS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * decorated says the words an element shows are in its name once what is not
 * a word of its label is left out: the initials that stand for a portrait,
 * the key caps of a shortcut, and a figure such as "4 · 3/8". axe counts them
 * as the label, and nobody says "BN" or "Control K" to press the button.
 */
async function decorated(page: Page, selector: string): Promise<boolean> {
  return page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const words = (text: string) =>
        (text.toLowerCase().match(/[\p{L}\p{N}%]+/gu) ?? []).join(" ");
      const copy = element.cloneNode(true) as Element;
      for (const part of copy.querySelectorAll("[data-slot='avatar'], kbd"))
        part.remove();
      const shown = [...copy.querySelectorAll("*")]
        .filter((part) => part.children.length === 0)
        .map((part) => part.textContent)
        .join(" ");
      const name = words(element.getAttribute("aria-label") ?? "");
      const label = words(shown || (copy.textContent ?? ""));
      if (name === "" || name.includes(label)) return name !== "";
      // "4 · 3/8" is a figure and not words to say: the name spells it out,
      // with the same numbers in the same order.
      return (
        !/\p{L}/u.test(label) && (name.match(/\d+/g) ?? []).join(" ").includes(label)
      );
    });
}

async function findings(page: Page, only?: string): Promise<string[]> {
  const axe = new AxeBuilder({ page });
  const { violations } = await (
    only === undefined ? axe.withTags(LEVELS) : axe.withRules([only])
  ).analyze();
  const found: string[] = [];
  for (const rule of violations) {
    for (const node of rule.nodes) {
      if (
        rule.id === "label-content-name-mismatch" &&
        (await decorated(page, String(node.target[0])))
      )
        continue;
      const check = node.any[0] ?? node.all[0] ?? node.none[0];
      found.push(
        `${rule.id}: ${check?.message ?? rule.help}\n    ${node.html.slice(0, 200)}`,
      );
    }
  }
  return found;
}

/**
 * settled waits until the page has drawn what it opened for: the splash has
 * faded and no skeleton is on the screen (a hidden section may keep its own).
 * Half-faded text has no contrast to speak of.
 */
async function settled(page: Page): Promise<void> {
  await expect(
    page.locator(".qz-boot, [data-slot='skeleton']").filter({ visible: true }),
  ).toHaveCount(0, { timeout: 15_000 });
}

/**
 * flipTheme switches the theme by its class and waits for the colours to
 * arrive. A live dot's pulse never ends, so what repeats for ever is not
 * waited for.
 */
async function flipTheme(page: Page): Promise<void> {
  await page.evaluate(async () => {
    document.documentElement.classList.toggle("dark");
    const ending = document
      .getAnimations()
      .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.allSettled(ending.map((a) => a.finished));
  });
}

/**
 * expectAccessible scans the page as it stands with axe, then its colours
 * again in the other theme, and fails with each element at fault. The theme is
 * switched by its class, so nothing is saved on the account; what differs
 * between the two themes is colour alone.
 */
export async function expectAccessible(page: Page, name: string): Promise<void> {
  await settled(page);
  expect.soft(await findings(page), `${name}: axe`).toEqual([]);
  await flipTheme(page);
  expect
    .soft(await findings(page, "color-contrast"), `${name}: the other theme`)
    .toEqual([]);
  await flipTheme(page);
}
