// Builds the static site into dist/ from the data files in data/.
// No dependencies: `node scripts/build.mjs [--data data] [--out dist] [--explicit-index]`.
// --explicit-index writes links as .../index.html, for previews on hosts without directory indexes.
// --prototype adds the local admin prototype (switch, admin page, browser storage) for previews only;
// the Netlify build never passes it.
// --offline makes a copy that opens straight from disk (e.g. a zip sent by e-mail): explicit
// index links, forms that say they do not send, and one video format instead of two.
// --env production|preview: preview builds (Netlify deploy previews and branch deploys, the
// prototype, the offline copy) mark every page noindex and leave out canonical, hreflang and the
// sitemap. Default: preview for --prototype/--offline and for Netlify contexts other than
// "production" (CONTEXT), otherwise production.
// --origin <https://…>: overrides site.json baseUrl for automated checks only. The production
// origin lives in ONE place: data/site.json "baseUrl".
// --route-map <file>: writes the generated route map (every page id with its address per language).
import { readFile, writeFile, mkdir, rm, cp, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { linker } from './lib/util.mjs';
import { layout, productPath } from './lib/components.mjs';
import * as pages from './lib/pages.mjs';
import { isVisible } from './lib/catalog.mjs';
import { proto, adminPage, previewPage, ADMIN_PATH, PREVIEW_PATH } from './lib/prototype.mjs';
import * as legal from './lib/legal.mjs';
import { releaseBlockers } from './lib/release.mjs';
import { LANGS, DEFAULT_LANG, setLang, langPrefix, isShared, sourceHash, translationState } from './lib/i18n.mjs';
import { createRouter, validateRoutes } from './lib/routes.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return resolve(root, i > -1 ? process.argv[i + 1] : fallback);
};
const dataDir = arg('data', 'data');
const out = arg('out', 'dist');
const offline = process.argv.includes('--offline');
const explicitIndex = offline || process.argv.includes('--explicit-index');
const prototype = process.argv.includes('--prototype');
// Photos and other media are published only when their usage rights are recorded as cleared
// ("rights": "cleared" on the image). --show-unverified-assets keeps the others for private
// previews; the Netlify build never passes it, so the public site shows the neutral drawing.
const showUnverified = process.argv.includes('--show-unverified-assets');

const load = async (f) => JSON.parse(await readFile(join(dataDir, f), 'utf8'));
const site = await load('site.json');
const seo = JSON.parse(await readFile(join(root, 'data', 'seo.json'), 'utf8'));
const buyingAnswers = JSON.parse(await readFile(join(root, 'data', 'buying-answers.json'), 'utf8'));
const categories = await load('categories.json');
const products = await load('products.json');
const realizations = JSON.parse(await readFile(join(root, 'data', 'realizations.json'), 'utf8'));
// The shared route map: the same page in every language (see scripts/lib/routes.mjs).
const routeMap = await load('routes.json').catch(() => JSON.parse(readFileSync(join(root, 'data', 'routes.json'), 'utf8')));
const router = createRouter(routeMap);

// Dictionaries for the language versions: i18n/<lang>/*.json, keyed by the Czech text (see
// scripts/lib/i18n.mjs). legal.json is used only by the build; the rest also goes to the browser.
export async function loadDictionaries(dir = join(root, 'i18n')) {
  const dicts = {};
  for (const lang of LANGS.filter((l) => l !== 'cs')) {
    dicts[lang] = { all: Object.create(null), client: Object.create(null) };
    const files = (await readdir(join(dir, lang)).catch(() => [])).filter((f) => f.endsWith('.json')).sort();
    for (const f of files) {
      const entries = JSON.parse(await readFile(join(dir, lang, f), 'utf8'));
      for (const [k, v] of Object.entries(entries)) {
        if (k.startsWith('//')) continue;
        dicts[lang].all[k] = v;
        if (f !== 'legal.json') dicts[lang].client[k] = v;
      }
    }
  }
  return dicts;
}
const dicts = await loadDictionaries();

/* ---------- validate the data so mistakes fail the build, not the visitor ---------- */
const errors = [];
const slugRe = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const seen = new Set();
for (const cat of categories) if (!slugRe.test(cat.slug)) errors.push(`category "${cat.slug}": slug must be lowercase-with-dashes`);
for (const p of products) {
  const where = `product "${p.id || p.slug || p.name}"`;
  for (const k of ['id', 'slug', 'name', 'category', 'summary']) if (!p[k]) errors.push(`${where}: missing "${k}"`);
  if (p.slug && !slugRe.test(p.slug)) errors.push(`${where}: slug must be lowercase-with-dashes`);
  if (!categories.some((c) => c.slug === p.category)) errors.push(`${where}: unknown category "${p.category}"`);
  if (p.condition && !site.conditions[p.condition]) errors.push(`${where}: unknown condition "${p.condition}" (use ${Object.keys(site.conditions).join(', ')})`);
  if (p.price != null && !(Number.isInteger(p.price) && p.price > 0)) errors.push(`${where}: price must be a whole number above 0, or null for "Cena na dotaz"`);
  if (p.status && !['published', 'draft', 'hidden'].includes(p.status)) errors.push(`${where}: status must be published, draft or hidden`);
  for (const img of p.images || []) if (!img.src || !img.alt) errors.push(`${where}: every image needs "src" and "alt"`);
  const key = `${p.category}/${p.slug}`;
  if (seen.has(key) || seen.has(p.id)) errors.push(`${where}: duplicate id or slug`);
  seen.add(key); seen.add(p.id);
  p.description ??= []; p.specs ??= []; p.features ??= []; p.paymentSystems ??= []; p.images ??= [];
  for (const [lang, t] of Object.entries(p.i18n || {})) {
    if (!LANGS.includes(lang) || lang === 'cs') errors.push(`${where}: i18n.${lang}: unknown language`);
    else if (t.summary && t.sourceHash !== sourceHash(p)) console.warn(`${where}: ${lang} translation is older than the Czech text: shown in Czech until it is reviewed`);
  }
}
errors.push(...validateRoutes(routeMap, categories));
if (errors.length) {
  console.error('Data errors:\n  ' + errors.join('\n  '));
  process.exit(1);
}

const blockers = await releaseBlockers({ root, site, products });
let hiddenPhotos = 0;
if (!showUnverified) {
  for (const p of products) {
    const before = p.images.length;
    p.images = p.images.filter((img) => img.rights === 'cleared');
    hiddenPhotos += before - p.images.length;
  }
}

/* ---------- render ---------- */
// The production origin: ONE value, data/site.json "baseUrl" (https://domain, no path). Canonical,
// hreflang, Open Graph, structured data, the sitemap and robots.txt are all built from it and the
// route map. Preview and temporary hosts are refused, so they can never leak into those URLs.
// Until it is set, those URLs are left out and the build says so (--strict fails).
const originArg = process.argv.indexOf('--origin');
const base = checkOrigin(originArg > -1 ? process.argv[originArg + 1] : site.baseUrl);
function checkOrigin(value) {
  if (!value) return '';
  let u;
  try { u = new URL(value); } catch { u = null; }
  const bad = !u ? 'is not a URL'
    : u.protocol !== 'https:' ? 'must use https'
    : (u.pathname !== '/' || u.search || u.hash) ? 'must be the origin only (no path, query or #)'
    : /(^|\.)(claude\.ai|claudeusercontent\.com|localhost|netlify\.app|pages\.dev)$|^127\.|^\[?::1/.test(u.hostname) ? 'is a preview or local host, not the production domain'
    : null;
  if (bad) {
    console.error(`site.json baseUrl "${value}" ${bad}.`);
    process.exit(1);
  }
  return u.origin;
}
const env = (() => {
  const i = process.argv.indexOf('--env');
  if (i > -1) return process.argv[i + 1] === 'preview' ? 'preview' : 'production';
  if (prototype || offline) return 'preview';
  if (process.env.SITE_ENV) return process.env.SITE_ENV === 'production' ? 'production' : 'preview';
  if (process.env.CONTEXT && process.env.CONTEXT !== 'production') return 'preview';
  return 'production';
})();
const indexable = env === 'production';
const absPath = base && indexable ? (path) => `${base}/${path}` : null;

const routes = [
  { path: '', section: '', kind: 'home', render: pages.home },
  { path: 'automaty/', section: 'automaty/', kind: 'index', render: pages.categoriesIndex },
  ...categories.map((cat) => ({ path: `automaty/${cat.slug}/`, section: 'automaty/', kind: 'category', category: cat.slug, render: (c) => pages.category(c, cat) })),
  // drafts, hidden and deleted machines get no page; sold ones keep theirs, marked as sold
  ...products.filter(isVisible).map((p) => ({ path: productPath(p), section: 'automaty/', kind: 'product', id: p.id, render: (c) => pages.product(c, p), noindex: p.placeholder })),
  { path: 'repasovane-automaty/', section: 'repasovane-automaty/', render: pages.refurbished },
  { path: 'nahradni-dily/', section: 'nahradni-dily/', render: pages.parts },
  { path: 'servis/', section: 'servis/', render: pages.service },
  { path: 'o-nas/', section: 'o-nas/', render: pages.about },
  { path: 'realizace/', section: 'realizace/', render: (c) => pages.realizations(c, realizations) },
  { path: 'kontakt/', section: 'kontakt/', render: pages.contact },
  { path: pages.GUIDE_PATH, section: pages.GUIDE_PATH, kind: 'guide', render: pages.guide },
  { path: 'dekujeme/', section: '', render: pages.thanks, noindex: true },
  // Draft legal pages carry a draft notice and stay out of search engines until legal.status is "final".
  ...[['obchodni-podminky/', legal.terms], ['reklamace-a-odstoupeni/', legal.complaints], ['ochrana-osobnich-udaju/', legal.privacy], ['cookies/', legal.cookies]]
    .map(([path, render]) => ({ path, section: 'legal', render, noindex: (site.legal?.status || 'draft') !== 'final' })),
  { path: '404', file: '404.html', section: '', render: pages.notFound, noindex: true, absolute: true },
  ...(prototype ? [
    { path: ADMIN_PATH, section: ADMIN_PATH, kind: 'admin', render: adminPage, noindex: true },
    { path: PREVIEW_PATH, section: 'automaty/', kind: 'preview', render: previewPage, noindex: true },
  ] : []),
];

// Every page exists in each language under its prefix (de/, sk/), at the translated address from
// the route map (data/routes.json); product slugs and catalogue ids stay the same. Only the 404
// page and the internal admin prototype are Czech-only.
const inLang = (route, lang) => lang === 'cs' || !(route.absolute || route.kind === 'admin');
// The address of a route in a language (a site path without the leading slash).
const addressOf = (route, lang) => (route.absolute ? route.path : router.localize(route.path, lang, { strict: true }));
// A language version is listed as an equivalent (hreflang, sitemap) only when it is a real,
// indexable translation: not noindex, not a preview build, and for a machine, not a page whose
// description is still shown in Czech because its translation is missing or out of date.
const isIndexable = (route, lang) => indexable && inLang(route, lang) && !route.noindex
  && !(route.kind === 'product' && translationState(products.find((p) => p.id === route.id), lang) !== (lang === 'cs' ? 'source' : 'current'));
const alternatesOf = (route) => LANGS.filter((l) => isIndexable(route, l));
const routeIdOf = (route) => (route.kind === 'product' ? `product:${route.id}` : router.routeId(route.path) || route.path);
const missing = Object.fromEntries(LANGS.map((l) => [l, new Map()]));
await rm(out, { recursive: true, force: true });
for (const lang of LANGS) {
  setLang(lang, dicts[lang]?.all, (key) => missing[lang].set(key, (missing[lang].get(key) || 0) + 1));
  for (const route of routes.filter((r) => inLang(r, lang))) {
    const pagePath = addressOf(route, lang);
    const raw = linker(pagePath, route.absolute, explicitIndex);
    // Templates link to the Czech address; it becomes the address of that page in this language.
    const url = (target = '') => raw(router.localize(target, lang, { strict: true }));
    const own = isIndexable(route, lang);
    const alts = own ? alternatesOf(route) : [];
    const c = {
      site, seo, buyingAnswers, categories, products, page: route, url, explicitIndex, formPreview: prototype || offline, ...(prototype && { proto }),
      lang, pagePath, logicalPath: route.path,
      analyticsId: env === "production" && base === site.baseUrl && /^G-[A-Z0-9]+$/.test(site.analyticsMeasurementId || "") ? site.analyticsMeasurementId : null,
      // absolute production URL of a Czech address in this language (structured data, og:image)
      absUrl: absPath && ((target = '') => absPath(router.localize(target, lang, { strict: true }))),
      canonical: absPath && own ? absPath(pagePath) : null,
      alternates: absPath ? alts.map((l) => ({ lang: l, href: absPath(addressOf(route, l)) })) : [],
      xDefault: absPath && alts.includes(DEFAULT_LANG) ? absPath(addressOf(route, DEFAULT_LANG)) : null,
      noindex: !own,
      langPath: (l) => addressOf(route, l),
      langHref: (l) => (inLang(route, l) ? raw(addressOf(route, l)) : null),
    };
    const file = join(out, route.file || join(pagePath, 'index.html'));
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, layout(c, route.render(c)));
  }
}
setLang('cs');

for (const dir of ['css', 'js', 'img', 'video', 'products', 'fonts']) {
  await cp(join(root, 'assets', dir), join(out, 'assets', dir), { recursive: true }).catch((e) => {
    if (e.code !== 'ENOENT') throw e;
  });
}

// The guide's rules run in the browser too: the same modules, with browser-friendly names, and
// as one classic script (window.GuideRules), because browsers refuse module imports for pages
// opened from disk.
await mkdir(join(out, 'assets', 'js', 'lib'), { recursive: true });
const bundle = [];
for (const f of ['catalog', 'guide']) {
  const src = await readFile(join(root, 'scripts', 'lib', `${f}.mjs`), 'utf8');
  await writeFile(join(out, 'assets', 'js', 'lib', `${f}.js`), src.replace(/from '\.\/(\w+)\.mjs'/g, "from './$1.js'"));
  bundle.push(src.replace(/^import .*$/gm, '').replace(/^export (const|function|let) /gm, '$1 '));
}
// The translations the page scripts need, as one classic script per language (window.PAi18n).
{
  const src = (await readFile(join(root, 'scripts', 'lib', 'i18n.mjs'), 'utf8')).replace(/^import .*$/gm, '').replace(/^export (const|function|let|async function) /gm, '$1 ');
  await mkdir(join(out, 'assets', 'js', 'i18n'), { recursive: true });
  for (const [lang, d] of Object.entries(dicts)) {
    await writeFile(join(out, 'assets', 'js', 'i18n', `${lang}.js`), `// Generated by scripts/build.mjs from scripts/lib/i18n.mjs and i18n/${lang}/*.json (legal texts excluded).
(() => {
${src}
const dict = Object.assign(Object.create(null), ${JSON.stringify(d.client)});
setLang(${JSON.stringify(lang)}, dict);
// missing: texts the page asked for that have no translation (shown in Czech), for the checks
const missing = new Set();
const t = (s) => {
  if (s == null) return s;
  const v = lookupText(String(s), dict);
  if (v == null) missing.add(stripMarks(String(s)));
  return stripMarks(v ?? String(s));
};
window.PAi18n = { lang: ${JSON.stringify(lang)}, dict, missing, t, html: (s) => translateHtml(s, dict, { report: (k) => missing.add(k) }) };
})();
`);
  }
}
const guideSrc = await readFile(join(root, 'scripts', 'lib', 'guide.mjs'), 'utf8');
const guideNames = [...guideSrc.matchAll(/^export (?:const|function|let) (\w+)/gm)].map((m) => m[1]);
await writeFile(join(out, 'assets', 'js', 'lib', 'guide-rules.js'),
  `// Generated by scripts/build.mjs from scripts/lib/catalog.mjs and guide.mjs.\n(() => {\n${bundle.join('\n')}\nwindow.GuideRules = { ${guideNames.join(', ')} };\n})();\n`);

// Offline copy: keep the MP4 of each video (every current browser plays it) and drop the WebM twins.
if (offline) {
  const { readdir, unlink } = await import('node:fs/promises');
  const vdir = join(out, 'assets', 'video');
  const files = await readdir(vdir).catch(() => []);
  const dropped = files.filter((f) => f.endsWith('.webm') && files.includes(f.replace(/\.webm$/, '.mp4')) && !f.startsWith('bg-'));
  for (const f of dropped) await unlink(join(vdir, f));
  const walk = async (dir) => (await readdir(dir, { withFileTypes: true })).flatMap((e) => (e.isDirectory() ? [] : [join(dir, e.name)])).concat(
    ...(await Promise.all((await readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory() && e.name !== 'assets').map((e) => walk(join(dir, e.name))))));
  for (const file of (await walk(out)).filter((f) => f.endsWith('.html'))) {
    const html = await readFile(file, 'utf8');
    // scripts go inline: mail services such as Gmail and Outlook reject archives that contain .js files
    const scripts = new Map();
    const inline = async (m, src) => {
      const path = join(dirname(file), src);
      if (!scripts.has(path)) scripts.set(path, await readFile(path, 'utf8'));
      return `<script>\n${scripts.get(path)}</script>`;
    };
    let next = html.replace(/\s*<source[^>]*video\/([\w.-]+\.webm)"[^>]*>/g, (m, name) => (dropped.includes(name) ? '' : m));
    const tags = [...next.matchAll(/<script src="([^"]+\.js)" defer><\/script>/g)];
    for (const [m, src] of tags) next = next.replace(m, await inline(m, src));
    if (next !== html) await writeFile(file, next);
  }
  await rm(join(out, 'assets', 'js'), { recursive: true, force: true });
}

// The prototype runs the same page templates in the browser, on one shared catalogue: the data
// as built (seed) plus whatever was saved in this browser.
if (prototype) {
  const dir = join(out, 'assets', 'proto');
  await mkdir(join(dir, 'lib'), { recursive: true });
  for (const f of ['util', 'catalog', 'components', 'pages', 'guide', 'i18n', 'routes']) {
    const src = await readFile(join(root, 'scripts', 'lib', `${f}.mjs`), 'utf8');
    await writeFile(join(dir, 'lib', `${f}.js`), src.replace(/from '\.\/(\w+)\.mjs'/g, "from './$1.js'"));
  }
  await writeFile(join(dir, 'seed.js'), `// Generated by scripts/build.mjs from data/*.json.\nexport default ${JSON.stringify({ site, categories, products, routes: routeMap })};\n`);
  for (const f of ['proto.js', 'admin.js', 'store.js', 'proto.css']) await cp(join(root, 'assets', 'proto', f), join(dir, f));
}

// Sitemap: the final canonical address of every indexable page in every language, each with its
// language alternates. No lastmod: the data has no reliable modification dates for every page.
const xmlEsc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sitemapRoutes = routes.filter((r) => alternatesOf(r).length);
if (absPath) {
  const entries = sitemapRoutes.flatMap((r) => {
    const alts = alternatesOf(r);
    const links = alts.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${xmlEsc(absPath(addressOf(r, l)))}"/>`)
      .concat(alts.includes(DEFAULT_LANG) ? [`    <xhtml:link rel="alternate" hreflang="x-default" href="${xmlEsc(absPath(addressOf(r, DEFAULT_LANG)))}"/>`] : []);
    return alts.map((l) => `  <url>\n    <loc>${xmlEsc(absPath(addressOf(r, l)))}</loc>\n${links.join('\n')}\n  </url>`);
  });
  await writeFile(join(out, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join('\n')}\n</urlset>\n`);
}
// robots.txt: crawling allowed everywhere, so search engines can also read the noindex of preview
// builds (robots.txt alone never keeps a URL out of the index). The sitemap only with the origin.
await writeFile(join(out, 'robots.txt'), `User-agent: *\nAllow: /\n${absPath ? `\nSitemap: ${absPath('sitemap.xml')}\n` : ''}`);

// llms.txt (https://llmstxt.org): a plain-language summary of the site for AI assistants and other
// readers, production only. Built from the same data as the pages: no claim that the site lacks.
if (absPath) {
  const ct = site.contact || {};
  const op = site.operator || {};
  const shown = products.filter((p) => isVisible(p) && !p.placeholder);
  const lines = [
    `# ${site.name}`,
    '',
    `> ${site.name} (Vendo Plus) prodává použité a repasované prodejní automaty (vending): automaty na kávu a instantní nápoje, nápojové, spirálové a karuselové automaty, automaty na mražené zboží, mincovníky a platební terminály. Nabízí také servis, opravy a náhradní díly.`,
    '',
    `- ${site.business?.warrantyBeyondLaw || ''}`.trim(),
    '- Ceny se uvádějí u jednotlivých automatů, nebo na dotaz; poptávka přes formulář je nezávazná. Web neumí online objednávku ani platbu.',
    '- Web je v češtině; německá verze: ' + absPath('de/') + ', slovenská verze: ' + absPath('sk/'),
    '',
    '## Nabídka',
    '',
    `- [Všechny automaty](${absPath('automaty/')})`,
    ...categories.map((cat) => `- [${cat.name}](${absPath(`automaty/${cat.slug}/`)})`),
    '',
    '## Automaty v nabídce',
    '',
    ...shown.map((p) => `- [${p.name}](${absPath(productPath(p))})${p.availability === 'Prodáno' ? ' (prodáno)' : ''}`),
    '',
    '## Služby',
    '',
    `- [Repasované automaty: jak probíhá repase](${absPath('repasovane-automaty/')})`,
    `- [Servis a opravy](${absPath('servis/')})`,
    `- [Náhradní díly](${absPath('nahradni-dily/')})`,
    `- [Průvodce výběrem automatu](${absPath('pruvodce-vyberem/')})`,
    `- [Realizace](${absPath('realizace/')})`,
    '',
    '## Kontakt',
    '',
    `- [Kontakt a poptávkový formulář](${absPath('kontakt/')})`,
    ...(ct.phone ? [`- Telefon: ${ct.phone}`] : []),
    ...(ct.email ? [`- E-mail: ${ct.email}`] : []),
    ...(op.legalName ? [`- Provozovatel: ${op.legalName}${ct.companyId ? `, IČO ${ct.companyId}` : ''}`] : []),
    '',
    '## Optional',
    '',
    `- [Obchodní podmínky](${absPath('obchodni-podminky/')})`,
    `- [Reklamace a odstoupení](${absPath('reklamace-a-odstoupeni/')})`,
    ...(site.related?.url ? [`- [${site.related.name}](${site.related.url}): nové automaty od stejného provozovatele`] : []),
    ...(site.catering?.url ? [`- [${site.catering.name}](${site.catering.url}): firemní stravování, výdej chlazených a mražených jídel`] : []),
    '',
  ].filter((l, k, a) => !(l === '' && a[k - 1] === ''));
  await writeFile(join(out, 'llms.txt'), lines.join('\n'));
}

// Permanent server-side redirects (Netlify _redirects; Netlify keeps the query string). Earlier
// German and Slovak addresses used the Czech slugs (/de/automaty/…); each goes straight to its
// final address, never through another redirect. /cs/… is not a language prefix: it goes to the
// Czech address. Unknown addresses are NOT redirected: Netlify answers them with 404.html (404).
const redirects = new Map();
for (const lang of LANGS.filter((l) => l !== DEFAULT_LANG)) {
  for (const route of routes.filter((r) => inLang(r, lang) && r.kind !== 'preview')) {
    const old = langPrefix(lang) + route.path;
    const now = addressOf(route, lang);
    if (old !== now) redirects.set(old, now);
  }
}
for (const [old, target] of Object.entries(routeMap.legacy || {})) {
  if (old.startsWith('_')) continue;
  // "de:page:contact", "sk:category:mincovniky", "cs:product:rhea-lazio"
  const i = target.indexOf(':');
  const [lang, id] = [target.slice(0, i), target.slice(i + 1)];
  if (!LANGS.includes(lang)) { console.error(`routes.json legacy "${old}": start the target with cs:, de: or sk:`); process.exit(1); }
  const route = routes.find((r) => routeIdOf(r) === id);
  if (!route) { console.error(`routes.json legacy "${old}": unknown page "${target}"`); process.exit(1); }
  redirects.set(old.replace(/^\//, ''), addressOf(route, lang));
}
if (!prototype && !offline) {
  const lines = [...redirects].map(([from, to]) => `/${from}  /${to}  301`);
  await writeFile(join(out, '_redirects'), `# Generated by scripts/build.mjs from data/routes.json. Permanent redirects of earlier addresses.\n# Netlify passes the query string (?…) on to the new address.\n${lines.join('\n')}\n/cs  /  301\n/cs/*  /:splat  301\n`);
  // Deploy previews and branch deploys: noindex on every response, files included.
  if (!indexable) await writeFile(join(out, '_headers'), '/*\n  X-Robots-Tag: noindex\n');
}
if (process.argv.includes('--route-map')) {
  const map = routes.filter((r) => !r.absolute).map((r) => ({
    id: routeIdOf(r),
    noindex: Boolean(r.noindex),
    urls: Object.fromEntries(LANGS.filter((l) => inLang(r, l)).map((l) => [l, '/' + addressOf(r, l)])),
    indexable: alternatesOf(r),
  }));
  await writeFile(arg('route-map', 'route-map.json'), JSON.stringify({ origin: base || null, env, routes: map, redirects: Object.fromEntries([...redirects].map(([a, b]) => ['/' + a, '/' + b])) }, null, 1));
}

if (process.argv.includes('--i18n-report')) {
  await writeFile(arg('i18n-report', 'i18n-missing.json'), JSON.stringify(Object.fromEntries(Object.entries(missing).map(([l, m]) => [l, [...m.keys()]])), null, 1));
}
for (const [lang, keys] of Object.entries(missing)) {
  if (keys.size) console.warn(`${lang}: ${keys.size} text(s) without a translation, shown in Czech (node scripts/i18n-check.mjs lists them)`);
}
if (hiddenPhotos) console.log(`${hiddenPhotos} photo(s) without cleared usage rights left out (use --show-unverified-assets for private previews).`);
if (blockers.length) console.warn(`Release blockers (${blockers.length}), see LEGAL-AUDIT.md:\n  - ${blockers.join('\n  - ')}`);
if (blockers.length && process.argv.includes('--strict')) process.exit(2);
if (!base) console.warn('PENDING: production domain. data/site.json "baseUrl" is empty, so canonical, hreflang, og:url, the sitemap and the robots.txt sitemap line are left out.');
if (!base && process.argv.includes('--strict')) process.exit(2);
console.log(`Built ${LANGS.reduce((n, l) => n + routes.filter((r) => inLang(r, l)).length, 0)} pages (${LANGS.join(', ')}) into ${out}, ${env} build${base ? ` for ${base}` : ' without a production origin'}${indexable ? '' : ' (every page noindex)'}, ${redirects.size} redirects`);
