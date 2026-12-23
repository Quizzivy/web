// Writes web/src/features/landing/assets/share.png from share.html beside this
// file, with the browser Playwright installs. Run it from web/.
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const here = import.meta.dirname;
const web = path.resolve(here, "../../../web");
const { chromium } = createRequire(path.join(web, "package.json"))(
  "@playwright/test",
);

// The shapes are masks, which a page opened from a file may not read without this.
const browser = await chromium.launch({
  args: ["--allow-file-access-from-files"],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(pathToFileURL(path.join(here, "share.html")).href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({
  path: path.join(web, "src/features/landing/assets/share.png"),
});
await browser.close();
