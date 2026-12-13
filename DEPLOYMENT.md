# Language addresses, search metadata and deployment

Status 2026-12-03. Hosting: **Netlify**. Production domain: **https://vendoplus.eu** (HTTPS verified).
The production origin is configured in `data/site.json`; it enables canonical, hreflang,
Open Graph URLs, structured-data URLs and `https://vendoplus.eu/sitemap.xml` (84 indexable URLs).
Google Search Console verification uses the public `googleSiteVerification` value in the same
configuration. The homepage template includes the tag only in production builds. Keep the tag
after verification so ownership can be rechecked. The URL-prefix property covers all paths,
including `/de/` and `/sk/`. The separate Domain property remains unverified until DNS verification.

## Brand identity and AI-search content

`data/site.json` names the website Vendoplus, distinct from its operator Ing. Jan Petr. The name
is visible in the logo, homepage and footer and matches Open Graph. The production root homepage
emits one `WebSite` identity with the site URL, brand and the known individual publisher. Language
subdirectories are versions of the same website, not separate businesses. Preview builds emit none.

`data/buying-answers.json` holds cs/de/sk buying questions and factual company introductions.
Questions are rendered as native keyboard-accessible details in the initial homepage HTML, with
localized links to catalogue models, refurbishment, contact and the guide. Claims are limited to
recorded catalogue facts; payment compatibility and availability are explicitly subject to enquiry.
No review scores, fake prices, special AI schema or promises of AI recommendations are added.
Crawler access remains allowed by robots.txt. This does not guarantee indexing, ranking or citation.

## Production setup reference

| Setting | Where it goes | Current value |
|---|---|---|
| Production origin | `data/site.json` → `"baseUrl"` (the only place) | `https://vendoplus.eu` |
| Custom domain and HTTPS certificate | Netlify dashboard + DNS | Apex primary domain; www configured to redirect to primary |

The build refuses preview or local hosts as the origin (claude.ai, claudeusercontent.com,
localhost, `*.netlify.app`, `*.pages.dev`), so a temporary address can never end up in canonical,
hreflang or the sitemap.

## Address structure

Czech addresses are unchanged. German pages live under `/de/`, Slovak under `/sk/`, with translated
descriptive parts. Brand and model names (product slugs) and all catalogue ids stay the same.

| Page | cs | de | sk |
|---|---|---|---|
| Home | `/` | `/de/` | `/sk/` |
| Catalogue | `/automaty/` | `/de/gebrauchte-automaten/` | `/sk/pouzite-automaty/` |
| Category (example) | `/automaty/instantni-kavove-automaty/` | `/de/gebrauchte-automaten/automaten-fuer-instantgetraenke/` | `/sk/pouzite-automaty/automaty-na-instantne-napoje/` |
| Product (example) | `/automaty/instantni-kavove-automaty/rhea-lazio/` | `/de/gebrauchte-automaten/automaten-fuer-instantgetraenke/rhea-lazio/` | `/sk/pouzite-automaty/automaty-na-instantne-napoje/rhea-lazio/` |
| Refurbishment (service) | `/repasovane-automaty/` | `/de/generalueberholte-automaten/` | `/sk/repasovane-automaty/` |
| Spare parts | `/nahradni-dily/` | `/de/ersatzteile/` | `/sk/nahradne-diely/` |
| Service and repairs | `/servis/` | `/de/service/` | `/sk/servis/` |
| References | `/realizace/` | `/de/referenzen/` | `/sk/realizacie/` |
| About | `/o-nas/` | `/de/ueber-uns/` | `/sk/o-nas/` |
| Contact | `/kontakt/` | `/de/kontakt/` | `/sk/kontakt/` |
| Selection guide | `/pruvodce-vyberem/` | `/de/auswahlhilfe/` | `/sk/sprievodca-vyberom/` |
| Thank-you (noindex) | `/dekujeme/` | `/de/danke/` | `/sk/dakujeme/` |
| Terms (draft, noindex) | `/obchodni-podminky/` | `/de/geschaeftsbedingungen/` | `/sk/obchodne-podmienky/` |
| Complaints (draft, noindex) | `/reklamace-a-odstoupeni/` | `/de/reklamation-und-ruecktritt/` | `/sk/reklamacie-a-odstupenie/` |
| Privacy (draft, noindex) | `/ochrana-osobnich-udaju/` | `/de/datenschutz/` | `/sk/ochrana-osobnych-udajov/` |
| Cookies (draft, noindex) | `/cookies/` | `/de/cookies/` | `/sk/cookies/` |

Category addresses: `napojove-automaty` = `getraenkeautomaten` / `napojove-automaty`,
`automaty-na-zrnkovou-kavu` = `automaten-fuer-bohnenkaffee` / `automaty-na-zrnkovu-kavu`,
`spiralove-automaty` = `spiralautomaten` / `spiralove-automaty`, `karuselove-automaty` =
`karussellautomaten` / `karuselove-automaty`, `ostatni-prodejni-automaty` =
`weitere-verkaufsautomaten` / `ostatne-predajne-automaty`, `mincovniky` = `muenzpruefer` /
`mincovniky`, `platebni-terminaly` = `zahlungsterminals` / `platobne-terminaly`.

Bistro 24 links are unchanged and point to bistro24.eu exactly as before (no invented translated
addresses on that site). The 404 page and the admin prototype exist only in Czech.

## How it works

- **Route map** `data/routes.json`: page id → cs/de/sk address; category id → de/sk address. The
  build validates it (every page and category in every language, lowercase-with-hyphens, no
  duplicates). Products: `<catalogue>/<category>/<product slug>/`.
- **Links** `scripts/lib/routes.mjs`: templates keep linking to Czech addresses;
  `localize()` turns each into the address in the page's language. Navigation, breadcrumbs,
  product and category cards, the language switch, enquiry links, form actions and the guide's
  result links all go through it. An address without a route fails the build.
- **Canonical**: every indexable page gets one absolute, self-referencing canonical
  (`https://<origin>/<final address>/`, trailing slash). German and Slovak pages canonicalise to
  themselves. noindex pages (thank-you, draft legal pages, 404) have none. Filter and sort variants
  (`?druh=…&razeni=…`) are the same page and canonicalise to the address without the query; they are
  never in the sitemap and are not blocked.
- **hreflang**: for each set of equivalent indexable pages, reciprocal `cs`, `de`, `sk` links
  including the page itself, plus `x-default` = the Czech equivalent of that page (not the
  homepage). A language version is left out of the set (and marked noindex) when it is not a real
  translation: today this applies to a product whose description translation is missing or older
  than the Czech text.
- **Titles**: `<page topic> | Vendoplus` in the page's language; product pages
  `<manufacturer/model> – <machine type> | Vendoplus`. Reviewed page/category titles and descriptions
  live in `data/seo.json` (cs/de/sk), separate from visible headings. Product descriptions use
  the first sentence of the current translated summary and a localized enquiry line; sold machines
  use a sold notice instead. `scripts/lib/seo.mjs` resolves these values for the layout.
  Meta descriptions, `og:title`, `og:description`,
  `og:locale` (+ `og:locale:alternate`), `og:url`, `og:image` and JSON-LD breadcrumbs follow the page
  language and final address.
- **Delivered HTML**: every language version is a static HTML file with its content, `lang`,
  title and metadata in the HTML. No language redirect by preference, IP or browser language;
  the earlier "remember my language on the Czech homepage" redirect was removed, so an explicit
  address always shows its language. The language switch is a plain link to the equivalent page;
  JavaScript only adds the query, the position and typed form values.
- **Sitemap** `sitemap.xml`: final canonical URLs of indexable pages in all three languages, each
  with its `xhtml:link` alternates. No `lastmod` (no reliable modification dates for every page).
  Excludes admin, previews, thank-you pages, draft legal pages, deleted/draft/hidden machines,
  filter combinations and guide answers.
- **robots.txt**: `Allow: /` and `Sitemap: https://<origin>/sitemap.xml`.
- **Previews**: Netlify deploy previews and branch deploys (`netlify.toml` contexts →
  `SITE_ENV=preview`), `--prototype` and `--offline` builds: every page `noindex`, an
  `X-Robots-Tag: noindex` header via `_headers`, no canonical, hreflang or sitemap. Crawling is
  not blocked, so search engines can read the noindex.

## Redirects and 404 (Netlify)

`node scripts/build.mjs` writes `dist/_redirects`:

- 57 permanent (301) redirects from the earlier German and Slovak addresses that used Czech slugs
  (e.g. `/de/automaty/` → `/de/gebrauchte-automaten/`; addresses that did not change, such as
  `/sk/o-nas/`, have no rule) straight to the
  final address. Netlify passes the query string on and matches with or without the trailing slash.
- `/cs` and `/cs/*` → the Czech address (301).
- No catch-all: unknown addresses get Netlify's `404.html` with a real 404 status. The 404 page
  links to the catalogue, contact and the German and Slovak homepages.
- More old addresses can be added in `routes.json` → `legacy` (`"old/path/": "de:page:contact"`).
- Assets use relative paths, so they load at every depth; the 404 page uses root-absolute paths.

These redirects and status codes are prepared, not yet observed live: the preview artifact cannot
run server redirects or return status codes.

## Checks

| Command | What |
|---|---|
| `node scripts/seo-check.mjs` | Builds with a test origin (`https://www.example.com`, check only) and a preview build; checks route map, html lang, canonical, reciprocal hreflang + x-default, titles/descriptions, single origin, sitemap, robots, redirects (no chains, loops or redirected real pages), preview noindex |
| `node scripts/check.mjs` | Every internal link, anchor, title, description, h1 and alt text |
| `node scripts/i18n-check.mjs` | Missing German/Slovak texts and placeholders |
| `node --test scripts/test/*.test.mjs` | Unit tests |

## After deployment (Google Search Console)

1. Set `baseUrl` in `data/site.json`, deploy to production, confirm the custom domain serves HTTPS
   and the other host form (www / bare) and `*.netlify.app` redirect to it.
2. Spot-check live: `curl -I https://<domain>/de/automaty/` → `301` to `/de/gebrauchte-automaten/`;
   `curl -I https://<domain>/nic-takoveho/` → `404`; `/sitemap.xml` and `/robots.txt` → `200`.
3. Add a Domain property in Search Console (DNS TXT verification), then submit
   `https://<domain>/sitemap.xml` under Sitemaps.
4. URL Inspection → "Test live URL" for `/`, `/de/`, `/sk/`, one category and one product in each
   language: check "User-declared canonical" equals the page, the page is indexable, and request
   indexing for the main pages.
5. After a few days: Pages report (indexed / excluded reasons), Sitemaps report (discovered URLs).
   Google decides what to index and may show other titles or descriptions; nothing here guarantees
   indexing or rankings.
6. When the legal pages become final (`legal.status`), they become indexable and enter the sitemap
   automatically on the next build.

## GA4 and enquiry measurement

- The production domain and explicit analytics opt-in are required. The Google tag isn't loaded on previews, local builds served on another origin, or before consent. Visitors can change their choice from the footer. The analytics setting lives in data/site.json; set analyticsMeasurementId to null to build without the feature.
- Verify that the configured Measurement ID belongs to the vendoplus.eu stream before publishing. The website sends generate_lead only after a successful Netlify form response with consent, without form fields. This is a client-side signal, not proof of Netlify spam classification, inbox delivery, or ad attribution.
- In the GA4 web stream, review enhanced measurement and disable Form interactions if not needed so that generic form submits aren't confused with lead counts. Do not mark generic form_submit or thank-you pageviews as the lead conversion.
- Before using this event for Google Ads bidding, review the privacy/cookies notices and GA settings, verify one permitted end-to-end test in Netlify and GA4 DebugView, then configure generate_lead as a GA4 key event and use one corresponding Ads conversion if desired. The website change itself creates no Ads conversion and enables no advertising consent.
