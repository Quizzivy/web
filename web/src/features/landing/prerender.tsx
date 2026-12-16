import { prerenderToNodeStream } from "react-dom/static";
import { I18nextProvider } from "react-i18next";

import { landingI18n } from "./i18n";
import { CANONICAL, pageOf, titleOf } from "./head";
import { LandingApp } from "./LandingApp";
import { renderAt } from "./navigation";
import { contacts, siteOrigin } from "./site";

/**
 * The landing site's pages rendered ahead of time, in Vietnamese and the
 * light theme, so the HTML a crawler or a slow phone receives already holds
 * the page's words (issue 192 of Quizzivy/web). The build runs this module in Node
 * (scripts/prerender-landing.mjs) and writes what it returns into each listed
 * page; in the browser main.tsx draws the page over it.
 */

/** Prerendered is one page's markup and the head it names. */
export type Prerendered = {
  html: string;
  title: string;
  canonical: string | null;
  structuredData: string | null;
};

async function markup(): Promise<string> {
  const { prelude } = await prerenderToNodeStream(
    <I18nextProvider i18n={landingI18n}>
      <LandingApp />
    </I18nextProvider>,
  );
  const chunks: Buffer[] = [];
  for await (const chunk of prelude) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * structuredData is the Landing's JSON-LD: the site and the centre that runs
 * it, so a search engine can name both. It is in a data block, which the
 * site's Content-Security-Policy does not run.
 */
function structuredData(site: string): string {
  const centre = contacts("vi");
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${site}/#website`,
        url: `${site}/`,
        name: "Quizzivy",
        inLanguage: "vi",
        publisher: { "@id": `${site}/#organization` },
      },
      {
        "@type": "Organization",
        "@id": `${site}/#organization`,
        name: centre.name,
        url: `${site}/`,
        logo: `${site}/favicon.svg`,
        ...(centre.email === null ? {} : { email: centre.email }),
        ...(centre.phone === null ? {} : { telephone: centre.phone }),
        ...(centre.address === null ? {} : { address: centre.address }),
      },
    ],
  };
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

/** render renders the page at path, with its head. */
export async function render(path: string): Promise<Prerendered> {
  renderAt(path);
  if (landingI18n.language !== "vi") await landingI18n.changeLanguage("vi");
  const page = pageOf(path);
  const site = siteOrigin();
  const canonical = CANONICAL[page];
  return {
    html: await markup(),
    title: titleOf(page, landingI18n.t),
    canonical: site === null || canonical === null ? null : `${site}${canonical}`,
    structuredData: site === null || page !== "landing" ? null : structuredData(site),
  };
}
