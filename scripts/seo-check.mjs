// Checks the language addresses and search metadata of a build made with a known origin:
//   node scripts/build.mjs --out <dir> --origin https://www.example.com --route-map <dir>/../route-map.json
//   node scripts/seo-check.mjs --out <dir> --route-map <file> [--preview <preview build dir>]
// With no arguments it makes both builds itself in a temporary folder, with a TEST origin that is
// never used for production (the production origin is data/site.json "baseUrl").
// What it checks (build level only; live status codes need the deployed site):
// - route map: every page has an address in cs/de/sk, unique, lowercase-with-hyphens, and the file exists
// - each page: html lang matches its language; exactly one self-referencing canonical on indexable
//   pages (never the Czech one on a German or Slovak page), none on noindex pages
// - hreflang: reciprocal cs/de/sk sets including the page itself, x-default = Czech equivalent,
//   every target exists, is indexable and has the declared language
// - sitemap: well-formed, only indexable canonical URLs with the same alternates, no admin, no
//   preview, no query strings; robots.txt points to it
// - redirects: sources are not real pages, targets exist and are final (no chains or loops)
// - one origin only in every absolute URL; no preview hosts; titles and descriptions unique per
//   language and different from the Czech ones on translated pages
// - preview build: every page noindex, no canonical, no hreflang, no sitemap, X-Robots-Tag header
import { readFile, readdir, stat, mkdtemp } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argOf = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : null; };
const ORIGIN = 'https://www.example.com'; // test origin for this check only
let out = argOf('out');
let mapFile = argOf('route-map');
let previewOut = argOf('preview');
if (!out) {
  const tmp = await mkdtemp(join(tmpdir(), 'seo-check-'));
  out = join(tmp, 'site');
  mapFile = join(tmp, 'route-map.json');
  previewOut = join(tmp, 'preview');
  const run = (args, env = {}) => execFileSync(process.execPath, [join(root, 'scripts', 'build.mjs'), ...args], { stdio: 'pipe', env: { ...process.env, CONTEXT: '', SITE_ENV: '', ...env } });
  run(['--out', out, '--origin', ORIGIN, '--route-map', mapFile, '--env', 'production']);
  run(['--out', previewOut, '--origin', ORIGIN, '--env', 'preview']);
}
out = resolve(out);
const map = JSON.parse(await readFile(mapFile, 'utf8'));
const origin = map.origin;
const problems = [];
const report = (where, msg) => problems.push(`${where}: ${msg}`);
const exists = (p) => stat(p).then(() => true, () => false);
async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)])))).flat();
}
const fileOf = (dir, urlPath) => join(dir, decodeURI(urlPath), urlPath.endsWith('/') ? 'index.html' : '');
const langOfPath = (p) => (/^\/(de|sk)\//.exec(p)?.[1] || 'cs');
const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const unesc = (s) => s?.replace(/&amp;/g, '&');

if (!origin) { console.error('The route map has no origin: build with --origin (test) or set site.json baseUrl.'); process.exit(1); }

/* ---------- route map ---------- */
const SLUG = /^\/((de|sk)\/)?([a-z0-9]+(-[a-z0-9]+)*\/)*$/;
const seen = new Map();
let pagesChecked = 0;
for (const r of map.routes) {
  for (const [lang, path] of Object.entries(r.urls)) {
    if (!SLUG.test(path) && !path.includes('nahled')) report(r.id, `${lang} address ${path} is not lowercase-with-hyphens`);
    if (langOfPath(path) !== lang) report(r.id, `${lang} address ${path} is not under its language prefix`);
    if (seen.has(path)) report(r.id, `address ${path} also used by ${seen.get(path)}`);
    seen.set(path, r.id);
    if (!(await exists(fileOf(out, path)))) report(r.id, `${path} was not built`);
  }
  if (Object.keys(r.urls).length !== 3 && !/sprava-nabidky/.test(r.id)) report(r.id, `exists in ${Object.keys(r.urls).join(', ')} only`);
}

/* ---------- pages ---------- */
const pages = new Map(); // url path -> { lang, canonical, alternates, noindex, title, description }
for (const file of (await walk(out)).filter((f) => f.endsWith('.html'))) {
  const rel = '/' + relative(out, file).replace(/\\/g, '/').replace(/index\.html$/, '');
  const src = await readFile(file, 'utf8');
  const head = src.slice(0, src.indexOf('</head>'));
  const links = [...head.matchAll(/<link\b[^>]*>/g)].map((m) => m[0]);
  pages.set(rel, {
    lang: /<html lang="([^"]+)"/.exec(src)?.[1],
    canonicals: links.filter((l) => attr(l, 'rel') === 'canonical').map((l) => unesc(attr(l, 'href'))),
    alternates: links.filter((l) => attr(l, 'rel') === 'alternate' && attr(l, 'hreflang')).map((l) => [attr(l, 'hreflang'), unesc(attr(l, 'href'))]),
    noindex: /<meta name="robots" content="[^"]*noindex/.test(head),
    title: /<title>([^<]*)<\/title>/.exec(head)?.[1],
    description: /<meta name="description" content="([^"]*)"/.exec(head)?.[1],
    ogUrl: unesc(/<meta property="og:url" content="([^"]*)"/.exec(head)?.[1]),
    absolute: [...src.matchAll(/https?:\/\/[^\s"'<>)]+/g)].map((m) => m[0]),
  });
}
const byUrl = (u) => (u.startsWith(origin + '/') ? pages.get(u.slice(origin.length)) : null);
const routeOf = new Map(map.routes.flatMap((r) => Object.values(r.urls).map((p) => [p, r])));

for (const [path, p] of pages) {
  if (path === '/404.html') {
    if (!p.noindex) report(path, '404 page is not noindex');
    continue;
  }
  pagesChecked++;
  const lang = langOfPath(path);
  if (p.lang !== lang) report(path, `html lang="${p.lang}", expected ${lang}`);
  const r = routeOf.get(path);
  if (!r) { report(path, 'page is not in the route map'); continue; }
  const shouldIndex = r.indexable.includes(lang);
  if (shouldIndex === p.noindex) report(path, shouldIndex ? 'indexable route marked noindex' : 'noindex route without noindex');
  if (p.noindex) {
    if (p.canonicals.length || p.alternates.length) report(path, 'noindex page has canonical or hreflang links');
    continue;
  }
  if (p.canonicals.length !== 1) { report(path, `${p.canonicals.length} canonical links`); continue; }
  if (p.canonicals[0] !== origin + path) report(path, `canonical ${p.canonicals[0]} is not the page itself`);
  if (p.ogUrl && p.ogUrl !== p.canonicals[0]) report(path, `og:url ${p.ogUrl} differs from the canonical`);
  const set = new Map(p.alternates);
  const expected = r.indexable;
  if (expected.length > 1) {
    for (const l of expected) if (set.get(l) !== origin + r.urls[l]) report(path, `hreflang ${l} is ${set.get(l)}, expected ${origin + r.urls[l]}`);
    if (set.get(lang) !== origin + path) report(path, 'hreflang set does not include the page itself');
    if (expected.includes('cs') && set.get('x-default') !== origin + r.urls.cs) report(path, `x-default is ${set.get('x-default')}, expected the Czech page`);
  }
  for (const [l, href] of p.alternates) {
    if (l === 'x-default') continue;
    if (!['cs', 'de', 'sk'].includes(l)) report(path, `hreflang "${l}" is not a language-only code`);
    const t = byUrl(href);
    if (!t) { report(path, `hreflang ${l} target ${href} does not exist`); continue; }
    if (t.lang !== l) report(path, `hreflang ${l} target has html lang="${t.lang}"`);
    if (t.noindex) report(path, `hreflang ${l} target ${href} is noindex`);
    if (t.canonicals[0] !== href) report(path, `hreflang ${l} target ${href} canonicalises elsewhere`);
    // reciprocity: the target lists this page back
    if (!t.alternates.some(([ll, h]) => ll === lang && h === origin + path)) report(path, `hreflang ${l} target does not link back`);
  }
  if (lang !== 'cs' && p.canonicals[0] === origin + r.urls.cs) report(path, 'translated page canonicalises to the Czech page');
}

/* ---------- titles and descriptions ---------- */
for (const lang of ['cs', 'de', 'sk']) {
  for (const field of ['title', 'description']) {
    const seenText = new Map();
    for (const [path, p] of pages) {
      if (langOfPath(path) !== lang || path === '/404.html' || p.noindex) continue;
      if (!p[field]) { report(path, `no ${field}`); continue; }
      if (seenText.has(p[field])) report(path, `${field} duplicates ${seenText.get(p[field])}`);
      seenText.set(p[field], path);
      if (field === 'title' && !p.title.endsWith(' | Vendoplus')) report(path, `title does not follow "Page topic | Vendoplus": ${p.title}`);
    }
  }
}
for (const r of map.routes) {
  const cs = pages.get(r.urls.cs);
  for (const l of ['de', 'sk']) {
    const t = r.urls[l] && pages.get(r.urls[l]);
    if (!cs || !t || t.noindex) continue;
    // a title may legitimately read the same (Kontakt, O nás, brand and model names); the
    // description is a sentence, so an identical one means it was not translated
    if (t.description === cs.description) report(r.urls[l], 'description is the Czech one');
  }
}

/* ---------- one origin, no preview hosts ---------- */
const PREVIEW_HOSTS = /claude\.ai|claudeusercontent\.com|localhost|127\.0\.0\.1|netlify\.app|pages\.dev/;
for (const [path, p] of pages) {
  for (const u of p.absolute) {
    if (PREVIEW_HOSTS.test(u)) report(path, `preview or local host in ${u}`);
  }
  for (const u of [...p.canonicals, ...p.alternates.map((a) => a[1]), p.ogUrl].filter(Boolean)) {
    if (!u.startsWith(origin + '/')) report(path, `URL ${u} is not on ${origin}`);
  }
}

/* ---------- sitemap and robots ---------- */
const sitemap = await readFile(join(out, 'sitemap.xml'), 'utf8').catch(() => null);
let sitemapUrls = [];
if (!sitemap) report('sitemap.xml', 'missing');
else {
  if (!/^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml">/.test(sitemap)) report('sitemap.xml', 'unexpected header');
  const opens = (sitemap.match(/<url>/g) || []).length;
  const closes = (sitemap.match(/<\/url>/g) || []).length;
  if (opens !== closes || !sitemap.trimEnd().endsWith('</urlset>')) report('sitemap.xml', 'not well-formed');
  if (/&(?!amp;|lt;|gt;|quot;|apos;)/.test(sitemap)) report('sitemap.xml', 'unescaped &');
  const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
  sitemapUrls = entries.map((e) => /<loc>([^<]+)<\/loc>/.exec(e)?.[1]);
  const shouldBe = map.routes.flatMap((r) => r.indexable.map((l) => origin + r.urls[l])).sort();
  const listed = [...sitemapUrls].sort();
  if (JSON.stringify(shouldBe) !== JSON.stringify(listed)) {
    for (const u of shouldBe) if (!listed.includes(u)) report('sitemap.xml', `missing ${u}`);
    for (const u of listed) if (!shouldBe.includes(u)) report('sitemap.xml', `should not list ${u}`);
  }
  if (new Set(listed).size !== listed.length) report('sitemap.xml', 'duplicate <loc>');
  for (const [i, e] of entries.entries()) {
    const loc = sitemapUrls[i];
    const p = byUrl(loc);
    if (!p) { report('sitemap.xml', `${loc} does not exist`); continue; }
    if (p.noindex || p.canonicals[0] !== loc) report('sitemap.xml', `${loc} is noindex or not canonical`);
    if (/[?#]|sprava-nabidky|nahled|dekujeme|danke|dakujeme/.test(loc)) report('sitemap.xml', `${loc} should not be listed`);
    const alts = [...e.matchAll(/hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    if (JSON.stringify(alts.sort()) !== JSON.stringify([...p.alternates].sort())) report('sitemap.xml', `${loc}: alternates differ from the page`);
  }
}
const robots = await readFile(join(out, 'robots.txt'), 'utf8').catch(() => '');
if (!robots.includes(`Sitemap: ${origin}/sitemap.xml`)) report('robots.txt', 'no absolute sitemap line');
if (/Disallow: \/\s*$/m.test(robots)) report('robots.txt', 'blocks the whole site');

/* ---------- redirects ---------- */
const redirects = await readFile(join(out, '_redirects'), 'utf8').catch(() => '');
const rules = redirects.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.trim().split(/\s+/));
const sources = new Set(rules.map((r) => r[0]));
for (const [from, to, code] of rules) {
  if (code !== '301') report('_redirects', `${from} is not a permanent (301) redirect`);
  if (from.includes('*')) continue;
  if (from === '/' || to === '/' && from !== '/cs') report('_redirects', `${from} -> ${to}: no catch-all redirects to the homepage`);
  if (await exists(fileOf(out, from))) report('_redirects', `${from} is a real page (Netlify would serve the file, not the redirect)`);
  if (!(await exists(fileOf(out, to)))) report('_redirects', `${from} -> ${to}: target does not exist`);
  if (sources.has(to) || sources.has(to.replace(/\/$/, ''))) report('_redirects', `${from} -> ${to}: chain or loop`);
}
for (const [from, to] of Object.entries(map.redirects || {})) {
  if (!rules.some((r) => r[0] === from && r[1] === to)) report('_redirects', `missing ${from} -> ${to}`);
}

/* ---------- preview build ---------- */
let previewChecked = 0;
if (previewOut) {
  for (const file of (await walk(previewOut)).filter((f) => f.endsWith('.html'))) {
    const src = await readFile(file, 'utf8');
    const where = 'preview ' + relative(previewOut, file);
    previewChecked++;
    if (!/<meta name="robots" content="noindex">/.test(src)) report(where, 'preview page is not noindex');
    if (/rel="canonical"|hreflang="[a-z-]+" href="https?:/.test(src)) report(where, 'preview page has canonical or hreflang URLs');
  }
  if (await exists(join(previewOut, 'sitemap.xml'))) report('preview', 'preview build has a sitemap');
  const headers = await readFile(join(previewOut, '_headers'), 'utf8').catch(() => '');
  if (!/X-Robots-Tag: noindex/.test(headers)) report('preview', '_headers without X-Robots-Tag: noindex');
}

if (problems.length) {
  console.error(`${problems.length} problem(s):\n  ` + problems.join('\n  '));
  process.exit(1);
}
console.log(`SEO check passed (test origin ${origin}): ${map.routes.length} routes, ${pagesChecked} pages, ${sitemapUrls.length} sitemap URLs, ${rules.length} redirect rules${previewOut ? `, ${previewChecked} preview pages noindex` : ''}.`);
