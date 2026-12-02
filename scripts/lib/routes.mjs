// Language addresses. One shared route map (data/routes.json) connects the same page in every
// language through stable ids: page ids ("contact"), category slugs and product ids. The templates
// keep linking to the Czech address ("kontakt/", "automaty/<category>/<product>/"); localize()
// turns it into the address of the page in the language being rendered:
//   localize('automaty/instantni-kavove-automaty/rhea-lazio/', 'de')
//     -> 'de/gebrauchte-automaten/automaten-fuer-instantgetraenke/rhea-lazio/'
// Product slugs (brand and model) and catalogue records never change; only the descriptive parts
// of the address are translated. No dependencies: runs in Node (build, checks) and in the browser
// (admin prototype).
import { LANGS, DEFAULT_LANG, langPrefix, isShared, splitLang } from './i18n.mjs';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Checks the map against the categories, so a missing or clashing address fails the build.
export function validateRoutes(map, categories = []) {
  const errors = [];
  const pages = map?.pages || {};
  if (!pages.home || !pages.catalogue) errors.push('routes.json: pages.home and pages.catalogue are required');
  for (const lang of LANGS) {
    const seen = new Map();
    for (const [id, t] of Object.entries(pages)) {
      const s = t?.[lang];
      if (s == null) { errors.push(`routes.json: page "${id}" has no ${lang} address`); continue; }
      if (id === 'home') { if (s !== '') errors.push('routes.json: home must be "" in every language'); continue; }
      if (!SLUG.test(s)) errors.push(`routes.json: page "${id}" ${lang} "${s}" must be lowercase-with-hyphens (a-z, 0-9)`);
      if (seen.has(s)) errors.push(`routes.json: ${lang} address "${s}" used by both "${seen.get(s)}" and "${id}"`);
      seen.set(s, id);
      if (lang !== DEFAULT_LANG && LANGS.includes(s)) errors.push(`routes.json: page "${id}" ${lang} address "${s}" clashes with a language prefix`);
    }
    if (lang === DEFAULT_LANG) continue;
    const cats = new Map();
    for (const cat of categories) {
      const s = map?.categories?.[cat.slug]?.[lang];
      if (!s) { errors.push(`routes.json: category "${cat.slug}" has no ${lang} address`); continue; }
      if (!SLUG.test(s)) errors.push(`routes.json: category "${cat.slug}" ${lang} "${s}" must be lowercase-with-hyphens`);
      if (cats.has(s)) errors.push(`routes.json: ${lang} category address "${s}" used twice`);
      cats.set(s, cat.slug);
    }
  }
  for (const slug of Object.keys(map?.categories || {})) {
    if (!categories.some((c) => c.slug === slug)) errors.push(`routes.json: category "${slug}" does not exist in categories.json`);
  }
  return errors;
}

export function createRouter(map) {
  const pages = map?.pages || {};
  const byCs = new Map(Object.entries(pages).map(([id, t]) => [t.cs, id]));
  const catalogueCs = pages.catalogue?.cs || 'automaty';

  // The address of a Czech (logical) site path in lang. A path that already starts with a language
  // prefix ("de/…", used by the 404 page) is localized into that language. Shared files (assets/,
  // the admin prototype) stay as they are. strict: unknown pages throw, so the build cannot emit a
  // link to an address that has no route.
  function localize(target = '', lang = DEFAULT_LANG, { strict = false } = {}) {
    const cut = target.search(/[?#]/);
    const [path, rest] = cut > -1 ? [target.slice(0, cut), target.slice(cut)] : [target, ''];
    if (isShared(path) || /^[a-z]+:/.test(path)) return target;
    const explicit = splitLang(path);
    if (explicit.lang !== DEFAULT_LANG) { lang = explicit.lang; }
    const logical = explicit.path;
    const segs = logical.split('/').filter(Boolean);
    const slash = logical === '' || logical.endsWith('/') ? '/' : '';
    if (!segs.length) return langPrefix(lang) + rest;
    const id = byCs.get(segs[0]);
    if (!id) {
      if (strict) throw new Error(`No route for "${target}" (add it to data/routes.json)`);
      return langPrefix(lang) + logical + rest;
    }
    const out = [pages[id][lang] ?? segs[0]];
    if (segs[0] === catalogueCs && segs[1]) {
      out.push(lang === DEFAULT_LANG ? segs[1] : map.categories?.[segs[1]]?.[lang] ?? segs[1]);
      out.push(...segs.slice(2));
    } else {
      out.push(...segs.slice(1));
    }
    return langPrefix(lang) + out.join('/') + slash + rest;
  }

  // Stable id of a Czech page path: "page:contact", "category:<slug>", "product:<category>/<slug>".
  function routeId(logical) {
    const segs = logical.split(/[?#]/)[0].split('/').filter(Boolean);
    if (!segs.length) return 'page:home';
    const id = byCs.get(segs[0]);
    if (!id) return null;
    if (segs[0] === catalogueCs && segs.length === 2) return `category:${segs[1]}`;
    if (segs[0] === catalogueCs && segs.length === 3) return `product:${segs[1]}/${segs[2]}`;
    return segs.length === 1 ? `page:${id}` : null;
  }

  return { localize, routeId };
}
