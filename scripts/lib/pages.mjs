// One function per page type. Each returns { title, description, body, ... } for layout().
import { esc, kesc, html, ph, plural } from './util.mjs';
import {
  ARROW, CHECK, INFO, NEW_TAB, SERVICE_NAV, breadcrumbs, productCard, productPath, productImage, priceText, makerLine,
  conditionBadge, filledSpecs, enquiryForm, phoneLink, emailLink, photoNote, photoNoteText, mediaUrl, ctaBand, priceSlot, nowOf, relatedPromo, cateringPromo, summaryHtml, summaryPlain, czechOnlyNote,
} from './components.mjs';
import { isListed, recommended, sale, effectivePrice, discountState, SORTS } from './catalog.mjs';
import * as guideRules from './guide.mjs';
import { keep, tx, tt, getLang, productText, stripMarks } from './i18n.mjs';

// Listings show published machines that are not sold (drafts, hidden, deleted and sold ones never
// appear), in the recommended order: featured first, then the order saved in the admin, then
// photographed machines, newest first.
const real = (list) => list.filter((p) => !p.placeholder && isListed(p));
const ordered = (c, list, cat) => recommended(list, (cat && c.catOrder?.[cat]) || c.order);
const countLabel = (n) => `${n} ${plural(n, 'automat', 'automaty', 'automatů')}`;
const publishedLabel = (n) => `${n} ${plural(n, 'zveřejněný automat', 'zveřejněné automaty', 'zveřejněných automatů')}`;
const inCategory = (c, cat) => c.products.filter((p) => p.category === cat.slug && isListed(p));

/* ---------- category icons (line drawings, no fake photos) ---------- */
const ICONS = {
  'instantni-kavove-automaty': '<path d="M7 9h9v6a4 4 0 0 1-4 4h-1a4 4 0 0 1-4-4V9z"/><path d="M16 11h1.5a2 2 0 0 1 0 4H16M9 3c0 1.5 1 1.5 1 3M12.5 3c0 1.5 1 1.5 1 3"/>',
  'automaty-na-zrnkovou-kavu': '<ellipse cx="12" cy="12" rx="6" ry="8.5" transform="rotate(30 12 12)"/><path d="M8.5 6.5c3 2 4 7 7 11"/>',
  'snackove-automaty': '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8 7h8M8 11h8M8 15h5"/><circle cx="16" cy="17.5" r="1"/>',
  'napojove-automaty': '<path d="M10 3h4v3l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3V3z"/><path d="M8 13h8"/>',
  'kombinovane-automaty': '<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M12 3v18M6 7h3M6 11h3M6 15h3M15 8h3v5h-3z"/>',
};
const catIcon = (slug) => `<svg class="cat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[slug] || ICONS['kombinovane-automaty']}</svg>`;

/* ---------- shared listing parts ---------- */

// One short line above every listing: published machines are not a stock confirmation, and
// reference photos show similar models.
const listingNotice = (list) => {
  const illustrative = list.some((p) => p.images[0]?.illustrative);
  return html`<div class="notice" role="note">${INFO}<p><strong>Aktuální nabídka.</strong> Stav, cenu a dostupnost konkrétního kusu vám potvrdíme v odpovědi na poptávku.${illustrative ? ' Fotografie jsou ilustrační a ukazují podobné modely.' : ''}</p></div>`;
};

const productGrid = (c, list, { headingLevel = 3, label }) =>
  html`<ul class="card-grid" aria-label="${esc(label)}">${list.map((p, i) => productCard(c, p, { headingLevel, order: i }))}</ul>`;

// Categories without published machines: plainly "na dotaz", no counts or photos that would make
// them look like populated catalogues. Each links to its category page, which carries the form.
function askCards(c, cats, { headingLevel = 3 } = {}) {
  const h = `h${headingLevel}`;
  return html`<ul class="ask-grid">${cats.map((cat) => html`<li class="ask-card">
    ${catIcon(cat.slug)}
    <${h}><a href="${c.url(`automaty/${cat.slug}/`)}">${esc(cat.name)}</a></${h}>
    <p>${esc(cat.short)}</p>
    <p class="ask-state">Na dotaz</p>
    <span class="ask-go" aria-hidden="true">Poptat ${ARROW}</span>
  </li>`)}</ul>`;
}

const accessoryCategories = (c) => c.categories.filter((cat) => cat.accessory);

// Reviewed, language-specific answers rendered in the initial HTML, with links to the source details.
function buyingAnswers(c) {
  const copy = c.buyingAnswers[c.lang];
  return html`<section class="section section-alt" id="otazky" aria-labelledby="answers-title" lang="${c.lang}">
  <div class="wrap buying-answers">
    <h2 id="answers-title">${esc(copy.heading)}</h2>
    <p>${esc(copy.intro)}</p>
    ${copy.items.map((item) => html`<details id="otazka-${item.id}">
      <summary>${esc(item.q)}</summary>
      <div><p>${esc(item.a)}</p><p><a href="${c.url(item.path)}">${esc(item.link)}</a></p></div>
    </details>`)}
  </div>
</section>`;
}

const emptyCategory = (c, cat, h = 'h2') => html`<div class="empty-state">
  ${catIcon(cat.slug)}
  <div>
    <${h}>V této kategorii zatím nemáme zveřejněné žádné automaty</${h}>
    <p>Nabídka se průběžně mění. Napište nám, jaký automat hledáte, a ozveme se, jakmile bude k dispozici.</p>
    <div class="empty-actions">
      <a class="btn btn-primary" href="#poptavka">Poptat ${esc(cat.name.toLowerCase())}</a>
      <a class="btn btn-secondary" href="${c.url('automaty/')}">Zveřejněné automaty</a>
    </div>
  </div>
</div>`;

const serviceSubnav = (c) => html`<ul class="subnav" aria-label="Repase a servis">${SERVICE_NAV.map(([path, label]) =>
  html`<li><a href="${c.url(path)}"${c.page.section === path ? ' aria-current="page"' : ''}>${label}</a></li>`)}</ul>`;

const placeholderNotice = (list) =>
  list.some((p) => p.placeholder) &&
  html`<div class="notice" role="note"><strong>Ukázkový katalog.</strong> Položky níže jsou vzorové a ukazují jen rozvržení katalogu. Skutečné automaty, fotografie a ceny doplníme.</div>`;

/* ---------- catalogue listing with data-driven controls ----------
   "Seřadit podle" is there whenever there is more than one machine. A filter is rendered only when
   the data gives it something to do: category, availability, condition or manufacturer need at
   least two different values, the price range needs two priced machines, "Pouze ve slevě" a
   discount that is running or scheduled, search a large enough catalogue. `list` comes in the
   recommended order. The controls start hidden and assets/js/catalogue.js reveals them, so
   without JS the full list shows in the recommended order. */
function catalogue(c, list, { headingLevel = 2, label = 'Automaty', categories = false } = {}) {
  const distinct = (key) => [...new Set(list.map((p) => p[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'cs'));
  const makers = distinct('manufacturer');
  const conds = Object.keys(c.site.conditions).filter((k) => list.some((p) => p.condition === k));
  const types = distinct('type');
  const cats = categories ? c.categories.filter((cat) => list.some((p) => p.category === cat.slug)) : [];
  const avail = ['Skladem', 'Na objednávku', 'Rezervováno'].filter((a) => list.some((p) => p.availability === a));
  const priced = list.filter((p) => effectivePrice(p, nowOf(c)) != null).length >= 2;
  const discounts = list.some((p) => ['active', 'scheduled'].includes(discountState(p, nowOf(c))));
  const search = list.length >= c.site.catalogue.searchMinProducts;
  const select = (name, text, opts) => html`<div class="tool">
      <label for="f-${name}">${text}</label>
      <select id="f-${name}" name="${name}" data-filter="${name}"><option value="">Vše</option>${opts.map(([v, t]) => html`<option value="${esc(v)}">${esc(t)}</option>`)}</select>
    </div>`;
  const hasFilters = search || makers.length > 1 || conds.length > 1 || types.length > 1 || cats.length > 1 || avail.length > 1 || priced || discounts;

  return html`<div class="catalogue" data-catalogue>
  ${list.length > 1 && html`<form class="cat-tools" hidden data-cat-tools role="search" aria-label="Filtrovat a řadit automaty">
    ${search && html`<div class="tool tool-search"><label for="f-q">Hledat</label><input id="f-q" type="search" name="q" data-filter="q" placeholder="Název, výrobce, model"></div>`}
    ${cats.length > 1 && select('category', 'Druh automatu', cats.map((cat) => [cat.slug, cat.name]))}
    ${makers.length > 1 && select('manufacturer', 'Výrobce', makers.map((m) => [m, keep(m)]))}
    ${conds.length > 1 && select('condition', 'Stav', conds.map((k) => [k, c.site.conditions[k].label]))}
    ${types.length > 1 && select('type', 'Typ automatu', types.map((t) => [t, t]))}
    ${avail.length > 1 && select('availability', 'Dostupnost', avail.map((a) => [a, a]))}
    ${priced && html`<fieldset class="tool tool-price"><legend>Cena (Kč)</legend>
      <label class="visually-hidden" for="f-pmin">Cena od</label><input id="f-pmin" type="number" min="0" step="1000" inputmode="numeric" placeholder="od" data-filter="pmin">
      <span aria-hidden="true">–</span>
      <label class="visually-hidden" for="f-pmax">Cena do</label><input id="f-pmax" type="number" min="0" step="1000" inputmode="numeric" placeholder="do" data-filter="pmax">
    </fieldset>`}
    ${discounts && html`<div class="tool tool-check"><label><input type="checkbox" data-filter="sale" value="1"> Pouze ve slevě</label></div>`}
    <div class="tool">
      <label for="f-sort">Seřadit podle</label>
      <select id="f-sort" name="sort" data-sort>
        ${SORTS.map(([v, t]) => html`<option value="${v}">${t}</option>`)}
      </select>
    </div>
    ${hasFilters && html`<button class="btn btn-ghost tool-reset" type="reset">Zrušit filtry</button>`}
  </form>`}
  <p class="cat-status" aria-live="polite" data-cat-status></p>
  <ul class="card-grid" data-cat-list aria-label="${esc(label)}">
    ${list.map((p, i) => productCard(c, p, { headingLevel, order: i }))}
  </ul>
  <div class="cat-empty" hidden data-cat-empty><p>Zvoleným filtrům neodpovídá žádný automat.</p><button class="btn btn-secondary" type="button" data-cat-clear>Zrušit filtry</button></div>
</div>`;
}

/* ================================================================ */

export function home(c) {
  const machines = ordered(c, real(c.products));
  const onRequest = accessoryCategories(c);
  const shown = c.products.filter(isListed);
  const hero = shown.find((p) => p.id === c.site.home?.heroProduct) || shown.find((p) => p.images[0]);
  const img = hero?.images[0];
  const heroPhotos = c.site.home?.heroPhotos || [];
  return {
    title: 'Použité a repasované prodejní automaty',
    description: 'Prodej nápojových, spirálových, karuselových a dalších automatů po kompletní repasi s roční zárukou.',
    head: heroPhotos.length >= 3 ? html`<link rel="preload" as="image" href="${mediaUrl(c, heroPhotos[0].src)}">\n` : img ? html`<link rel="preload" as="image" href="${mediaUrl(c, img.src)}">\n` : '',
    bodyClass: 'is-home',
    body: html`
<section class="hero" aria-labelledby="hero-title">
  <div class="wrap hero-grid">
    <div class="hero-text">
      <p class="eyebrow">${kesc(c.site.name)} · ${kesc(c.buyingAnswers[c.lang].home.eyebrow)}</p>
      <h1 id="hero-title">${kesc(c.buyingAnswers[c.lang].home.title)}</h1>
      <p class="hero-lead">${kesc(c.buyingAnswers[c.lang].home.lead)}</p>
      <div class="hero-actions">
        <a class="btn btn-primary btn-lg" href="${c.url('repasovane-automaty/')}">Prohlédnout repasované automaty</a>
        <a class="btn btn-secondary btn-lg" href="${c.url(GUIDE_PATH)}">Poradit s výběrem</a>
      </div>
      <ul class="hero-points">
        ${machines.length > 0 && html`<li>${CHECK}${publishedLabel(machines.length)}</li>`}
        <li>${CHECK}Záruka 12 měsíců</li>
        <li>${CHECK}Servis a náhradní díly</li>
      </ul>
    </div>
    ${heroPhotos.length >= 3 ? html`<figure class="hero-mosaic">
      ${heroPhotos.slice(0, 3).map((ph, i) => html`<div class="hero-tile hero-tile-${i + 1}"><img src="${mediaUrl(c, ph.src)}" alt="${esc(ph.alt)}" width="${ph.width}" height="${ph.height}"${i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"></div>`)}
      <figcaption><a href="${c.url('realizace/')}">Fotky z našich realizací ${ARROW}</a></figcaption>
    </figure>` : img && html`<figure class="hero-media">
      <div class="hero-well"><img src="${mediaUrl(c, img.src)}" data-fallback="${c.url('assets/img/placeholder-automat.svg')}" alt="${esc(img.alt || hero.name)}" width="${img.width || 800}" height="${img.height || 800}" fetchpriority="high" decoding="async"></div>
      <figcaption>${kesc(hero.name)}${img.illustrative ? html` · ilustrační foto podobného modelu${img.credit && html` · zdroj <a href="${esc(img.credit.url)}" rel="noopener nofollow" target="_blank">${esc(img.credit.label)}<span class="visually-hidden"> (otevře se v novém okně)</span></a>`}` : ''}</figcaption>
    </figure>`}
  </div>
</section>

<section class="section section-tight" id="nabidka" aria-labelledby="offer-title">
  <div class="wrap">
    <div class="section-head">
      <div class="section-head-text">
        <h2 id="offer-title">Aktuální nabídka</h2>
        <p>Vyberte typ automatu a prohlédněte si jednotlivé modely.</p>
      </div>
      <a class="text-link" href="${c.url('automaty/')}">Všechny kategorie ${ARROW}</a>
    </div>
    ${machines.length > 0 && productGrid(c, machines.slice(0, 3), { headingLevel: 3, label: 'Zveřejněné automaty' })}
    <p><a class="btn btn-primary" href="${c.url('repasovane-automaty/')}">Prohlédnout repasované automaty</a></p>
  </div>
</section>

${relatedPromo(c)}
${cateringPromo(c)}
${buyingAnswers(c)}

${onRequest.length > 0 && html`<section class="section section-alt" id="na-dotaz" aria-labelledby="ask-title">
  <div class="wrap">
    <div class="section-head"><div class="section-head-text">
      <h2 id="ask-title">Mincovníky a platební terminály</h2>
      <p>Napište nám model automatu a typ plateb, který potřebujete.</p>
    </div></div>
    ${askCards(c, onRequest)}
  </div>
</section>`}

<section class="section" id="jak-poptat" aria-labelledby="how-title">
  <div class="wrap">
    <div class="section-head"><div class="section-head-text">
      <h2 id="how-title">Jak poptávka funguje</h2>
      <p>Poptávka je nezávazná. Na jejím základě vám připravíme nabídku.</p>
    </div></div>
    <ol class="how">
      <li><h3>Vyberte automat nebo popište, co hledáte</h3><p>Otevřete detail automatu z nabídky, nebo nám napište, jaký automat a pro jaký provoz potřebujete.</p></li>
      <li><h3>Pošlete poptávku</h3><p>Vyplníte krátký formulář. Když poptáváte z detailu automatu, jeho název se do poptávky doplní sám.</p></li>
      <li><h3>Ozveme se s nabídkou</h3><p>Na poptávku odpovíme a upřesníme stav, cenu a dostupnost konkrétního automatu.</p></li>
    </ol>
  </div>
</section>

<section class="section section-alt" id="repase-a-servis" aria-labelledby="service-title">
  <div class="wrap service-split">
    <div>
      <h2 id="service-title">Repase a servis</h2>
      <p class="lead">Automaty z nabídky prošly kompletní repasí. Jsou vyčištěné a odzkoušené. Poskytujeme na ně záruku 12 měsíců.</p>
      <a class="text-link" href="${c.url('repasovane-automaty/')}">Jak automaty připravujeme ${ARROW}</a>
    </div>
    <ul class="service-list">
      <li class="service-link"><h3><a href="${c.url('repasovane-automaty/')}">Repasované automaty</a></h3><p>Kompletní repase a záruka 12 měsíců.</p>${ARROW}</li>
      <li class="service-link"><h3><a href="${c.url('servis/')}">Servis a opravy</a></h3><p>Diagnostika závad, opravy a pravidelná údržba prodejních automatů.</p>${ARROW}</li>
      <li class="service-link"><h3><a href="${c.url('nahradni-dily/')}">Náhradní díly</a></h3><p>Napište výrobce a model automatu a díl, který potřebujete. Ověříme dostupnost a cenu.</p>${ARROW}</li>
    </ul>
  </div>
</section>

${insideLook(c)}

${ctaBand(c)}`,
    scripts: ['assets/js/inside.js', ...(machines.length > 1 ? ['assets/js/catalogue.js'] : [])],
  };
}

/* An illustrative 3D animation of a machine opening into an exploded view. Labelled as a
   visualisation, not footage of a real inspection. assets/js/inside.js plays it once when half of
   it is in view and adds the play / pause / replay control; without JS the native controls show. */
// The stages of the illustrative 3D animation, as they appear in the footage (seconds). The same
// list drives the scroll-controlled video and the explanation next to it (assets/js/inside.js).
// Describes only what is visible; the animation is not a specific machine.
export const INSIDE_DURATION = 25.17;
export const INSIDE_STEPS = [
  { from: 0, to: 1.3, title: 'Celý automat', text: 'Výchozí pohled na zavřený automat: prosklená dvířka se zbožím, dotykový displej a platební panel na pravé straně.' },
  { from: 1.3, to: 10.6, title: 'Otevření a rozložení', text: 'Dvířka se otevřou a horní kryt, boční panely i elektronika se oddálí od rámu. Rozložený automat se pomalu otáčí, aby byly vidět jednotlivé díly.' },
  { from: 10.6, to: 13.8, title: 'Police se zbožím a ovládací panel', text: 'Bližší pohled na police se spirálami, ve kterých stojí zboží, a na ovládací panel s displejem a platebním terminálem.' },
  { from: 13.8, to: 16.8, title: 'Spodní část automatu', text: 'Ve spodní části rámu je technická jednotka s ventilátorem a kompresorem. Pod policemi je výdejní přihrádka, do které zboží padá.' },
  { from: 16.8, to: 20.9, title: 'Mincovník', text: 'Detail mincovníku s tubami na mince a schránky pod ním, vedle nejnižší police s nápoji.' },
  { from: 20.9, to: INSIDE_DURATION, title: 'Zpět v celku', text: 'Díly se vrátí na své místo a automat se znovu zavře.' },
];

function insideLook(c) {
  const n = INSIDE_STEPS.length;
  const num = (i) => String(i + 1).padStart(2, '0');
  return html`<section class="section inside" id="pohled-dovnitr" aria-labelledby="inside-title" data-inside data-duration="${INSIDE_DURATION}">
  <div class="inside-track" data-inside-track>
  <div class="wrap inside-grid" data-inside-stage>
    <div class="inside-text">
      <p class="eyebrow">Technický pohled</p>
      <h2 id="inside-title">Podívejte se dovnitř automatu.</h2>
      <div class="inside-step-head">
        <p class="inside-count" data-inside-count><span class="visually-hidden">Krok </span><span data-inside-current>01</span> / ${num(n - 1)}</p>
        <div class="inside-progress" aria-hidden="true"><span data-inside-bar></span>${INSIDE_STEPS.slice(1).map((s) => html`<i style="left:${((s.from / INSIDE_DURATION) * 100).toFixed(2)}%"></i>`)}</div>
      </div>
      <div class="inside-steps" data-inside-steps>
        ${INSIDE_STEPS.map((s, i) => html`<div class="inside-step${i === 0 ? ' is-active' : ''}" data-from="${s.from}" data-to="${s.to}"${i === 0 ? '' : ' hidden'}>
          <h3>${esc(s.title)}</h3>
          <p>${esc(s.text)}</p>
        </div>`)}
      </div>
      <p class="inside-hint" data-inside-hint hidden>Posouvejte dolů a prohlédněte si jednotlivé části.</p>
      <div class="inside-nav" data-inside-nav hidden>
        <button class="btn btn-secondary btn-sm" type="button" data-inside-prev>Předchozí krok</button>
        <button class="btn btn-secondary btn-sm" type="button" data-inside-next>Další krok</button>
      </div>
      <p class="visually-hidden" aria-live="polite" data-inside-live></p>
      <details class="inside-all" data-inside-all>
        <summary>Zobrazit celý popis</summary>
        <ol>${INSIDE_STEPS.map((s) => html`<li><strong>${esc(s.title)}.</strong> ${esc(s.text)}</li>`)}</ol>
      </details>
      <a class="btn btn-primary btn-lg inside-cta" href="${c.url('kontakt/')}#formular">Zeptat se na konkrétní automat</a>
    </div>
    <figure class="inside-media">
      <div class="inside-frame" data-inside-frame>
        <video controls muted playsinline preload="none" width="1024" height="756"
          poster="${c.url('assets/img/automat-zevnitr-poster.webp')}"
          aria-label="Ilustrační animace: automat se otevře, rozloží na hlavní části a znovu složí">
          <source src="${c.url('assets/video/automat-zevnitr.webm')}" type="video/webm">
          <source src="${c.url('assets/video/automat-zevnitr.mp4')}" type="video/mp4">
        </video>
      </div>
      <figcaption>Ilustrační 3D vizualizace. Konstrukce jednotlivých modelů se může lišit.</figcaption>
    </figure>
  </div>
  </div>
</section>`;
}

export function realizations(c, groups) {
  return {
    title: 'Realizace',
    description: 'Fotografie instalací, polepů a prodejních automatů v provozu.',
    body: html`<div class="page-head"><div class="wrap">
      ${breadcrumbs(c, [['realizace/', 'Realizace']])}
      <h1>Realizace</h1>
      <p class="lead">Prohlédněte si instalace automatů, příklady polepů a sestavy z různých provozů.</p>
    </div></div>
    ${groups.map((group) => html`<section class="section section-tight" aria-labelledby="${esc(group.id)}">
      <div class="wrap">
        <h2 id="${esc(group.id)}">${esc(group.title)}</h2>
        <ul class="realization-grid">
          ${group.images.map((img) => html`<li class="${img.width / img.height > 2 ? 'is-pano' : img.width > img.height ? 'is-wide' : ''}"><figure>
            <a href="${mediaUrl(c, img.src)}"><img src="${mediaUrl(c, img.src)}" alt="${esc(img.alt)}" width="${img.width}" height="${img.height}" loading="lazy" decoding="async"></a>
            <figcaption>${esc(img.alt)}</figcaption>
          </figure></li>`)}
        </ul>
      </div>
    </section>`)}`,
  };
}

export function categoriesIndex(c) {
  const machines = ordered(c, real(c.products));
  const onRequest = accessoryCategories(c);
  return {
    title: 'Kategorie prodejních automatů',
    scripts: machines.length > 1 ? ['assets/js/catalogue.js'] : [],
    description: 'Nabídka nápojových, spirálových, karuselových a mrazicích automatů, mincovníků a platebních terminálů.',
    body: html`
<div class="page-head">
  <div class="wrap">
    ${breadcrumbs(c, [['automaty/', 'Nabídka automatů']])}
    <h1>Aktuální nabídka automatů</h1>
    <p class="lead">Prohlédněte si modely po kompletní repasi. Mincovníky a platební terminály poptáte podle typu automatu.</p>
    <ul class="subnav" aria-label="Kategorie nabídky">
      ${c.categories.filter((cat) => !cat.parent).map((cat) => html`<li><a href="${c.url(`automaty/${cat.slug}/`)}">${esc(cat.name)}</a></li>`)}
    </ul>
  </div>
</div>
${machines.length > 0 && html`<section class="section section-tight" aria-label="Prodejní automaty">
  <div class="wrap">
    ${listingNotice(machines)}
    ${catalogue(c, machines, { label: 'Prodejní automaty', categories: true })}
  </div>
</section>`}
${onRequest.length > 0 && html`<section class="section section-alt" aria-labelledby="ask-title">
  <div class="wrap">
    <div class="section-head"><div class="section-head-text">
      <h2 id="ask-title">Mincovníky a platební terminály</h2>
      <p>Napište nám model automatu a typ plateb, který potřebujete.</p>
    </div></div>
    ${askCards(c, onRequest)}
  </div>
</section>`}
${ctaBand(c)}`,
  };
}

export function category(c, cat) {
  const children = c.categories.filter((child) => child.parent === cat.slug);
  const parent = c.categories.find((group) => group.slug === cat.parent);
  const list = children.length ? children.flatMap((child) => inCategory(c, child)) : inCategory(c, cat);
  const n = real(list).length;
  return {
    title: cat.name,
    description: cat.metaDescription,
    scripts: list.length > 1 ? ['assets/js/catalogue.js'] : [],
    body: html`
<div class="page-head">
  <div class="wrap">
    ${breadcrumbs(c, [['automaty/', 'Nabídka automatů'], ...(parent ? [[`automaty/${parent.slug}/`, parent.name]] : []), [`automaty/${cat.slug}/`, cat.name]])}
    <h1>${esc(cat.name)}</h1>
    <p class="lead">${esc(cat.intro)}</p>
    <p class="page-count">${n > 0 ? publishedLabel(n) : 'Na dotaz'}</p>
    ${children.length > 0 && html`<ul class="subnav" aria-label="Druhy nápojových automatů">
      ${children.map((child) => html`<li><a href="${c.url(`automaty/${child.slug}/`)}">${esc(child.name)}</a></li>`)}
    </ul>`}
  </div>
</div>
${!cat.accessory && html`<section class="section section-tight" aria-label="${list.length ? 'Automaty v kategorii' : 'Automaty na dotaz'}">
  <div class="wrap">
    ${list.length
      ? html`${placeholderNotice(list)}${listingNotice(list)}${catalogue(c, ordered(c, list, cat.slug), { headingLevel: 2, label: cat.name, categories: children.length > 0 })}`
      : emptyCategory(c, cat, 'h2')}
  </div>
</section>`}
<div class="section section-alt"><div class="wrap">
  ${enquiryForm(c, {
    title: list.length ? 'Nenašli jste vhodný automat?' : `Poptat: ${cat.name.toLowerCase()}`,
    intro: cat.accessory ? 'Napište model automatu a jaké platby potřebujete přijímat.' : 'Popište, jaký automat hledáte a kam ho chcete umístit. Ozveme se s nabídkou.',
    kind: `kategorie: ${cat.name}`,
    messagePlaceholder: cat.accessory ? 'Výrobce a model automatu, stávající platební systém…' : 'Jaký automat hledáte a kam ho chcete umístit…',
  })}
</div></div>`,
  };
}

export function product(c, p) {
  const cat = c.categories.find((x) => x.slug === p.category);
  const cond = p.condition && c.site.conditions[p.condition];
  const sold = p.availability === 'Prodáno';
  const related = (p.related?.length
    ? real(p.related.map((id) => c.products.find((x) => x.id === id)).filter(Boolean))
    : ordered(c, real(c.products.filter((x) => x.category === p.category && x.id !== p.id)), p.category)
  ).slice(0, 3);
  const s = sale(p, nowOf(c));
  const maker = makerLine(p);
  const filled = filledSpecs(p);
  const missing = p.specs.filter((s) => !filled.includes(s)).map((s) => s.label);
  const desc = productText(p, 'description');
  // Google Product snippets need an offer or real review data. Quote-only and sold items have neither.
  const ld = c.absUrl && !p.placeholder && p.price != null && !sold && {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: stripMarks(productText(p, 'summary').value || ''),
    ...(p.manufacturer && { brand: { '@type': 'Brand', name: p.manufacturer } }),
    ...(p.model && { model: p.model }),
    ...(p.images.some((i) => !i.illustrative) && { image: p.images.filter((i) => !i.illustrative).map((i) => mediaUrl({ url: c.absUrl }, i.src)) }),
    offers: { '@type': 'Offer', price: s ? s.final : p.price, priceCurrency: c.site.catalogue.currency, url: c.absUrl(productPath(p)), itemCondition: p.condition === 'pouzity' ? 'https://schema.org/UsedCondition' : 'https://schema.org/RefurbishedCondition' },
  };
  const facts = [
    ['Kategorie', html`<a href="${c.url(`automaty/${cat.slug}/`)}">${esc(cat.name)}</a>`],
    ['Stav', cond ? esc(cond.label) : ph('doplní se')],
    ['Typ automatu', p.type ? esc(p.type) : null],
    ['Rok výroby', p.year ? esc(p.year) : null],
    ['Dostupnost', p.availability ? esc(p.availability + (p.stock > 1 && p.availability === 'Skladem' ? ` (${p.stock} ks)` : '')) : null],
    ['Umístění', p.location ? esc(p.location) : null],
  ].filter(([, v]) => v);

  return {
    // "Rhea Lazio – Instantní nápoje": the machine and its category, in the page's language
    title: `${keep(p.name)} – ${tx(cat.name)}`,
    description: (p.placeholder ? 'Vzorová položka katalogu. ' : '') + `${keep(p.name)}${maker ? ` (${keep(maker)})` : ''}: ${summaryPlain(p)} Technické parametry, stav a poptávka.`,
    scripts: p.images.length > 1 ? ['assets/js/gallery.js'] : [],
    ogImage: p.images[0]?.src,
    body: html`
<div class="wrap product-crumbs">
  ${breadcrumbs(c, [['automaty/', 'Nabídka automatů'], [`automaty/${cat.slug}/`, cat.name], [productPath(p), keep(tt(p.name))]])}
</div>
<article class="product">
  <div class="wrap product-top">
    <div class="gallery" data-gallery>
      <figure class="gallery-main">${productImage(c, p, { eager: true, sizes: '(max-width: 900px) 100vw, 680px' })}</figure>
      ${p.images.length ? (photoNote(p) || (p.images.some((i) => i.illustrative) ? html`<p class="photo-note" data-gallery-note hidden></p>` : '')) : html`<p class="photo-note">Fotografie tohoto automatu bude doplněna.</p>`}
      ${p.video && html`<p class="product-video"><a class="text-link" href="${esc(p.video)}" rel="noopener nofollow" target="_blank">Video automatu<span class="visually-hidden"> (otevře se v novém okně)</span>${ARROW}</a></p>`}
      ${p.images.length > 1 && html`<ul class="gallery-thumbs" aria-label="Další fotografie">
        ${p.images.map((img, i) => html`<li><a href="${mediaUrl(c, img.src)}" data-full="${mediaUrl(c, img.src)}" data-alt="${esc(img.alt ? tx(img.alt) : keep(p.name))}" data-note="${esc(photoNoteText(img))}"${i === 0 ? ' aria-current="true"' : ''}>
          <img src="${mediaUrl(c, img.thumb || img.src)}" alt="${esc(`Fotografie ${i + 1}: ${img.alt ? tx(img.alt) : keep(p.name)}`)}" width="120" height="90" loading="lazy" decoding="async"></a></li>`)}
      </ul>`}
    </div>
    <div class="product-summary">
      <div class="card-badges">${sold ? '<span class="badge badge-sold">Prodáno</span>' : conditionBadge(c, p)}</div>
      ${maker && html`<p class="product-maker">${kesc(maker)}</p>`}
      <h1>${kesc(tt(p.name))}</h1>
      ${sold && html`<div class="notice notice-sold" role="note">${INFO}<p><strong>Tento automat je už prodaný.</strong> ${related.length ? 'Podobné automaty najdete níže na této stránce, ' : ''}celou nabídku najdete v kategorii <a href="${c.url(`automaty/${cat.slug}/`)}">${esc(cat.name)}</a>.</p></div>`}
      <p class="product-lead">${summaryHtml(p)}</p>
      ${desc.fallback && czechOnlyNote()}
      <dl class="facts">${facts.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
      <div class="price-box">
        ${priceSlot(c, p, 'detail')}
        ${sold
          ? html`<p class="price-hint">Napište nám, jaký automat hledáte, a nabídneme vám podobný.</p>
        <a class="btn btn-primary btn-lg btn-block" href="${related.length ? '#related-title' : '#poptavka'}">${related.length ? 'Zobrazit podobné automaty' : 'Poptat podobný automat'}</a>`
          : html`<p class="price-hint">Stav, cenu a dostupnost konkrétního kusu vám potvrdíme v odpovědi na poptávku.</p>
        <a class="btn btn-primary btn-lg btn-block" href="#poptavka">Poptat tento automat</a>`}
        ${(c.site.contact.phone || c.site.contact.email) && html`<div class="price-direct">${c.site.contact.phone && phoneLink(c)}${c.site.contact.email && emailLink(c)}</div>`}
      </div>
      <ul class="product-jump" aria-label="Na této stránce">
        <li><a href="#parametry">Parametry</a></li>
        <li><a href="#stav">Stav</a></li>
        <li><a href="#poptavka">Poptávka</a></li>
      </ul>
    </div>
  </div>

  <div class="wrap product-details">
    <section class="detail-box detail-box-wide" aria-labelledby="popis">
      <h2 id="popis">Popis</h2>
      ${desc.fallback
        ? html`<div lang="cs">${desc.value.map((t) => html`<p>${esc(t)}</p>`)}</div>`
        : desc.value.map((t) => html`<p>${desc.lang === 'cs' ? esc(t) : kesc(t)}</p>`)}
    </section>
    <section class="detail-box" aria-labelledby="parametry">
      <h2 id="parametry">Technické parametry</h2>
      ${(p.manufacturer || p.model || filled.length > 0) && html`<table class="spec-table">
        <caption class="visually-hidden">Technické parametry: ${kesc(tt(p.name))}</caption>
        <tbody>
          ${p.manufacturer && html`<tr><th scope="row">Výrobce</th><td>${kesc(p.manufacturer)}</td></tr>`}
          ${p.model && html`<tr><th scope="row">Model</th><td>${kesc(p.model)}</td></tr>`}
          ${filled.map((s) => html`<tr><th scope="row">${esc(s.label)}</th><td>${esc(s.value)}</td></tr>`)}
        </tbody>
      </table>`}
      ${missing.length > 0 && html`<p class="spec-missing"><strong>${filled.length ? 'Zatím neuvedeno' : 'Parametry zatím nejsou zveřejněné'}:</strong> ${kesc(missing.map((l) => (getLang() === 'de' ? tt(l) : tt(l).toLowerCase())).join(', '))}. Pokud je potřebujete znát, uveďte to v poptávce.</p>`}
    </section>
    <section class="detail-box" aria-labelledby="stav">
      <h2 id="stav">Stav a repase</h2>
      ${cond
        ? html`<p><strong>${esc(cond.label)}.</strong> ${cond.verified ? esc(cond.description) : ph(cond.description)}</p>`
        : html`<p>${ph('Stav automatu doplníme.')}</p>`}
      ${p.conditionDetails && html`<p>${esc(p.conditionDetails)}</p>`}
      ${p.defects && html`<h3>Známé vady a opotřebení</h3><p>${esc(p.defects)}</p>`}
      <p><a class="text-link" href="${c.url('repasovane-automaty/')}">Jak automaty připravujeme ${ARROW}</a></p>
    </section>
    ${(p.features.length > 0 || p.paymentSystems.length > 0) && html`<section class="detail-box" aria-labelledby="vybaveni">
      <h2 id="vybaveni">Vybavení a platební systémy</h2>
      ${p.features.length > 0 && html`<h3>Vybavení</h3><ul class="ticks">${p.features.map((f) => html`<li>${esc(f)}</li>`)}</ul>`}
      ${p.paymentSystems.length > 0 && html`<h3>Kompatibilní platební systémy</h3><ul class="ticks">${p.paymentSystems.map((f) => html`<li>${esc(f)}</li>`)}</ul>`}
    </section>`}
    ${p.warranty && html`<section class="detail-box" aria-labelledby="zaruka"><h2 id="zaruka">Záruka</h2><p>${esc(p.warranty)}</p></section>`}
    ${p.delivery && html`<section class="detail-box" aria-labelledby="doprava"><h2 id="doprava">Doprava a předání</h2><p>${esc(p.delivery)}</p></section>`}
  </div>

  <div class="section section-alt"><div class="wrap">
    ${enquiryForm(c, {
      title: sold ? 'Hledáte podobný automat?' : 'Poptat tento automat',
      intro: 'Napište nám, co vás zajímá, nebo si vyžádejte cenovou nabídku. Ozveme se vám.',
      kind: 'automat',
      product: p,
      submit: 'Poslat poptávku',
      messagePlaceholder: 'Dobrý den, mám zájem o tento automat. Prosím o nabídku…',
    })}
  </div></div>

  ${related.length > 0 && html`<section class="section" aria-labelledby="related-title">
    <div class="wrap">
      <div class="section-head"><h2 id="related-title">${sold ? 'Podobné automaty v nabídce' : 'Další automaty v nabídce'}</h2>
        <a class="text-link" href="${c.url(`automaty/${cat.slug}/`)}">${esc(cat.name)} ${ARROW}</a></div>
      ${productGrid(c, related, { headingLevel: 3, label: 'Další automaty v nabídce' })}
    </div>
  </section>`}
</article>
${ld && html`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`}`,
  };
}

export function refurbished(c) {
  const list = ordered(c, c.products.filter((p) => isListed(p) && (p.condition === 'repasovany')));
  const v = (f) => c.url(`assets/video/${f}`);
  return {
    title: 'Repasované automaty',
    description: 'Prodejní automaty po kompletní repasi, vyčištění a odzkoušení. Na automaty poskytujeme záruku 12 měsíců.',
    head: html`<link rel="stylesheet" href="${c.url('assets/css/servis.css')}">
<script>
  (function () {
    var v = document.createElement('video');
    var playable = v.canPlayType && (v.canPlayType('video/mp4; codecs="avc1.640028"') || v.canPlayType('video/webm; codecs="vp9"'));
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    // a short screen (a phone held sideways) gets the readable static layout instead of a cramped pinned frame
    var short = window.innerHeight < 500;
    if (playable && !still && !short) document.documentElement.classList.add('js-scrub');
  })();
</script>
`,
    scripts: ['assets/js/scrub.js', ...(list.length > 1 ? ['assets/js/catalogue.js'] : [])],
    body: html`
<div class="page-head">
  <div class="wrap">
    ${breadcrumbs(c, [['repasovane-automaty/', 'Repasované automaty']])}
    <p class="eyebrow">${kesc(c.site.name + ' (Vendo Plus)')}</p>
    <h1>Repasované automaty</h1>
    <p class="lead">Automaty z nabídky prošly kompletní repasí. Jsou vyčištěné a odzkoušené. Poskytujeme na ně záruku 12 měsíců.</p>
    ${serviceSubnav(c)}
  </div>
</div>

<section class="section section-tight" id="nabidka" aria-labelledby="refurb-list">
  <div class="wrap">
    <h2 id="refurb-list">Repasované automaty v nabídce</h2>
    ${list.length
      ? html`${listingNotice(list)}${catalogue(c, list, { headingLevel: 3, label: 'Repasované automaty', categories: true })}`
      : html`<div class="empty-state is-plain">
          <p>Momentálně nemáme zveřejněné žádné automaty po kompletní repasi. Stav každého automatu najdete u jeho popisu v katalogu.</p>
          <a class="btn btn-primary" href="${c.url('automaty/')}">Prohlédnout všechny automaty</a>
        </div>`}
  </div>
</section>

<section class="section section-tight" aria-labelledby="stavy">
  <div class="wrap">
    <h2 id="stavy">Kompletní repase a roční záruka</h2>
    <ul class="condition-grid">
      ${Object.entries(c.site.conditions).map(([k, cond]) => html`<li class="condition-card">
        <span class="badge badge-${esc(k)}">${esc(cond.label)}</span>
        <p>${cond.verified ? esc(cond.description) : ph(cond.description)}</p>
      </li>`)}
    </ul>
  </div>
</section>

<!-- Servis: scroll-controlled presentation of how machines are prepared.
     Copy is plain HTML; edit freely. data-from / data-to are seconds in the video where each panel shows.
     Scrolling first folds away the service cover (--cover-distance), then scrubs the video
     (--scrub-distance); both lengths live in assets/css/servis.css. -->
<section class="scrub" id="postup" aria-labelledby="scrub-title" data-duration="25.17">
  <div class="scrub-sticky">
    <div class="scrub-media" aria-hidden="true">
      <video class="scrub-video" id="scrubVideo" muted playsinline preload="none"
             disablepictureinpicture disableremoteplayback tabindex="-1"
             poster="${v('servis-scrub-start.jpg')}">
        <source data-src="${v('servis-scrub-720.mp4')}" media="(max-width: 760px)" type="video/mp4">
        <source data-src="${v('servis-scrub-720.webm')}" media="(max-width: 760px)" type="video/webm">
        <source data-src="${v('servis-scrub-1280.mp4')}" type="video/mp4">
        <source data-src="${v('servis-scrub-1280.webm')}" type="video/webm">
      </video>
      <img class="scrub-poster" src="${v('servis-scrub-poster.jpg')}" alt="" width="1280" height="944" loading="lazy" decoding="async">
    </div>

    <div class="scrub-content">
      <div class="scrub-panels">
        <!-- 0–1.8 s: the closed machine, its door starting to open -->
        <article class="scrub-panel scrub-intro" data-from="0" data-to="1.8">
          <h2 id="scrub-title">Druhá šance začíná důkladnou péčí.</h2>
          <p>Podívejte se, jak připravujeme použité automaty na další provoz.</p>
          <p class="scrub-hint">Posuňte dolů a prohlédněte si postup</p>
        </article>
        <!-- 1.8–10.7 s: panels lift off and the inner parts are laid out -->
        <article class="scrub-panel" data-from="1.8" data-to="10.7">
          <span class="scrub-no">01</span>
          <h3>Důkladná kontrola</h3>
          <p>Automat otevřeme a zkontrolujeme, jak funguje výdej, ovládání a podle výbavy také chlazení a platby. Zjistíme, které díly jsou opotřebené nebo potřebují opravu.</p>
        </article>
        <!-- 10.7–20.7 s: close-ups of shelves, control board, cooling unit, dispenser and coin box -->
        <article class="scrub-panel" data-from="10.7" data-to="20.7">
          <span class="scrub-no">02</span>
          <h3>Čištění a opravy</h3>
          <p>Vyčistíme vnitřek automatu i části, kterými prochází zboží nebo nápoj. Vadné díly opravíme nebo vyměníme a automat znovu sestavíme.</p>
        </article>
        <!-- 20.7–23.7 s: the parts come back together and the door closes -->
        <article class="scrub-panel" data-from="20.7" data-to="23.7">
          <span class="scrub-no">03</span>
          <h3>Závěrečné testování</h3>
          <p>Vyzkoušíme výdej od výběru položky až po její převzetí. Podle výbavy ověříme také platbu nebo to, že chlazení drží nastavenou teplotu.</p>
        </article>
        <!-- 23.7 s to the end: the complete machine -->
        <article class="scrub-panel scrub-closing" data-from="23.7">
          <h3>Připravený na další provoz.</h3>
          <a class="btn btn-primary btn-lg" href="#nabidka">Prohlédnout dostupné automaty ${ARROW}</a>
        </article>
      </div>

      <div class="scrub-progress" aria-hidden="true">
        <span class="scrub-track"><span class="scrub-fill"></span></span>
        <span class="scrub-marks"><span data-step="1">01</span><span data-step="2">02</span><span data-step="3">03</span></span>
      </div>
      <p class="scrub-note">Ilustrační animace</p>
    </div>

    <!-- Service cover: folds away as the section is entered (assets/js/scrub.js). Decorative only. -->
    <div class="scrub-cover" aria-hidden="true">
      <div class="cover-dim"></div>
      <div class="cover-leaf cover-top">
        <span class="cover-mark"><svg viewBox="0 0 32 32"><path d="M27 4C14 4 5 10 5 20c0 3 1 5.5 2.5 7.5C9 18 15 13 22 10 16 14 11 19 9 28.5 11 29.5 13 30 15 30c9 0 14-8 12-26z" fill="currentColor"/></svg></span>
        <div class="cover-leaf cover-bottom"><span class="cover-handle"></span></div>
      </div>
    </div>
  </div>
</section>



<div class="section section-alt"><div class="wrap">
  ${enquiryForm(c, { title: 'Poptat repasovaný automat', intro: 'Napište, jaký automat hledáte. Ozveme se s nabídkou.', kind: 'repasovany automat' })}
</div></div>`,
  };
}

export function parts(c) {
  return {
    title: 'Náhradní díly a příslušenství pro prodejní automaty',
    description: 'Náhradní díly a příslušenství pro prodejní automaty. Napište výrobce a model automatu a díl, který potřebujete, a my ověříme dostupnost.',
    body: html`
<div class="page-head">
  <div class="wrap">
    ${breadcrumbs(c, [['nahradni-dily/', 'Náhradní díly']])}
    <h1>Náhradní díly a příslušenství</h1>
    <p class="lead">Sháníte díl nebo příslušenství do svého automatu? Napište nám, co potřebujete, a ověříme dostupnost a cenu.</p>
    ${serviceSubnav(c)}
  </div>
</div>
<section class="section section-tight">
  <div class="wrap">
    <div>
      <h2>Co nám do poptávky napsat</h2>
      <ol class="steps">
        <li><strong>Výrobce a model automatu.</strong> Najdete je na typovém štítku, obvykle uvnitř dveří.</li>
        <li><strong>Název nebo číslo dílu</strong>, pokud je znáte. Pomůže i popis, k čemu díl slouží.</li>
        <li><strong>Počet kusů</strong> a kam díl potřebujete dodat.</li>
      </ol>
      <p>Fotografii štítku nebo dílu nám můžete poslat e-mailem.</p>
    </div>
  </div>
</section>
<div class="section section-alt"><div class="wrap">
  ${enquiryForm(c, {
    title: 'Poptat náhradní díl',
    kind: 'nahradni dil',
    submit: 'Odeslat poptávku dílu',
    messagePlaceholder: 'Výrobce a model automatu, název nebo číslo dílu, počet kusů…',
  })}
</div></div>`,
  };
}

export function service(c) {
  return {
    title: 'Opravy, servis a údržba prodejních automatů',
    description: 'Opravy, servis a pravidelná údržba prodejních automatů. Popište závadu a ozveme se s dalším postupem.',
    body: html`
<div class="page-head">
  <div class="wrap">
    ${breadcrumbs(c, [['servis/', 'Servis']])}
    <h1>Opravy, servis a údržba</h1>
    <p class="lead">Pomůžeme s diagnostikou závad, opravami a pravidelnou údržbou prodejních automatů.</p>
    ${serviceSubnav(c)}
  </div>
</div>
<section class="section section-tight">
  <div class="wrap">
    <ul class="service-grid">
      <li class="service-card"><h2>Diagnostika a opravy</h2><p>Zjistíme příčinu závady a navrhneme opravu nebo výměnu dílu.</p></li>
      <li class="service-card"><h2>Pravidelná údržba</h2><p>Čištění a kontrola automatu pomáhají předcházet poruchám a výpadkům prodeje.</p></li>
      <li class="service-card"><h2>Výměna opotřebených dílů</h2><p>Opotřebené díly vyměníme a ověříme, že automat funguje, jak má.</p></li>
    </ul>
    <div class="split split-top">
      <div>
        <h2>Jak postupujeme</h2>
        <ol class="steps">
          <li><strong>Popíšete nám závadu</strong> a automat: výrobce, model a co přesně nefunguje.</li>
          <li><strong>Ozveme se</strong> a domluvíme další postup.</li>
          <li><strong>Automat opravíme</strong> a před předáním otestujeme.</li>
        </ol>
      </div>
      <aside class="side-box">
        <h2>Značky a oblast působnosti</h2>
        <p>${ph('Doplňte, které značky automatů servisujete, v jaké oblasti jezdíte a jak se účtuje výjezd.')}</p>
      </aside>
    </div>
  </div>
</section>
<div class="section section-alt"><div class="wrap">
  ${enquiryForm(c, {
    title: 'Objednat servis',
    kind: 'servis',
    submit: 'Odeslat požadavek na servis',
    messagePlaceholder: 'Výrobce a model automatu, popis závady, kde automat stojí…',
  })}
</div></div>`,
  };
}

export function about(c) {
  return {
    title: 'O nás',
    description: `${c.site.name}: prodej použitých a repasovaných prodejních automatů, náhradní díly a servis.`,
    body: html`
<div class="page-head">
  <div class="wrap">
    ${breadcrumbs(c, [['o-nas/', 'O nás']])}
    <h1>O nás</h1>
    <p class="lead">Prodáváme použité a repasované prodejní automaty a staráme se o jejich servis.</p>
  </div>
</div>
<section class="section section-tight">
  <div class="wrap split">
    <div class="prose">
      <h2>Kdo jsme</h2>
      <p lang="${c.lang}">${esc(c.buyingAnswers[c.lang].about)}</p>
      <h2>Co děláme</h2>
      <ul class="ticks">
        <li>Prodej použitých a repasovaných prodejních automatů</li>
        <li>Náhradní díly a příslušenství</li>
        <li>Opravy, servis a údržba</li>
      </ul>
    </div>
    <aside class="side-box">
      <h2>Firemní údaje</h2>
      <dl class="facts">
        <div><dt>Název</dt><dd>${kesc(c.site.name)}</dd></div>
        <div><dt>Provozovatel</dt><dd>${kesc(c.site.operator.legalName)}</dd></div>
        <div><dt>IČO</dt><dd>${c.site.contact.companyId ? kesc(c.site.contact.companyId) : ph('doplní se')}</dd></div>
        <div><dt>Adresa</dt><dd>${c.site.contact.address ? kesc(c.site.contact.address) : ph('doplní se')}</dd></div>
      </dl>
      <a class="btn btn-primary btn-block" href="${c.url('kontakt/')}">Kontakt</a>
    </aside>
  </div>
</section>
${ctaBand(c, { title: 'Chcete se na něco zeptat?', text: 'Napište nám nebo pošlete poptávku. Rádi poradíme s výběrem automatu, náhradními díly i servisem.' })}`,
  };
}

export function contact(c) {
  const ct = c.site.contact;
  return {
    title: 'Kontakt',
    description: `Kontaktujte ${c.site.name}: telefon, e-mail a poptávkový formulář. Rádi poradíme s výběrem automatu, dílů i servisu.`,
    body: html`
<div class="page-head">
  <div class="wrap">
    ${breadcrumbs(c, [['kontakt/', 'Kontakt']])}
    <h1>Kontakt</h1>
    <p class="lead">Zavolejte, napište e-mail nebo vyplňte formulář. Rádi poradíme s výběrem automatu, náhradními díly i servisem.</p>
  </div>
</div>
<section class="section section-tight">
  <div class="wrap">
    <ul class="contact-grid">
      <li class="contact-card"><h2>Telefon</h2>${phoneLink(c, 'contact-big')}</li>
      <li class="contact-card"><h2>E-mail</h2>${emailLink(c, 'contact-big')}</li>
      <li class="contact-card"><h2>Adresa</h2><p>${ct.address ? kesc(ct.address) : ph('Adresa doplníme')}</p>
        <p class="muted">${ct.hours ? esc(ct.hours) : 'Návštěvu si prosím domluvte předem.'}</p></li>
    </ul>
  </div>
</section>
<div class="section section-alt"><div class="wrap">
  ${enquiryForm(c, { id: 'formular', title: 'Napište nám', intro: 'Odpovíme vám e-mailem nebo telefonicky.', kind: 'kontakt', submit: 'Odeslat zprávu' })}
</div></div>`,
  };
}

export function thanks(c) {
  return {
    title: 'Děkujeme za poptávku',
    description: 'Vaši poptávku jsme přijali.',
    body: html`
<section class="section"><div class="wrap narrow center">
  <h1>Děkujeme, zprávu jsme přijali</h1>
  <p class="lead">Ozveme se vám co nejdříve.</p>
  <p><a class="btn btn-primary" href="${c.url('automaty/')}">Zpět na nabídku automatů</a></p>
</div></section>`,
  };
}

export function notFound(c) {
  return {
    title: 'Stránka nenalezena',
    description: 'Požadovaná stránka neexistuje.',
    body: html`
<section class="section" data-not-found><div class="wrap narrow center">
  <h1>Stránku jsme nenašli</h1>
  <p class="lead">Odkaz je možná zastaralý nebo automat už není v nabídce.</p>
  <p class="center-actions"><a class="btn btn-primary" href="${c.url('automaty/')}">Prohlédnout automaty</a> <a class="btn btn-ghost" href="${c.url('kontakt/')}">Kontaktujte nás</a></p>
  <p class="lang-alt"><a href="${c.url('de/')}" lang="de" hreflang="de">Seite nicht gefunden: zur deutschen Startseite</a><br><a href="${c.url('sk/')}" lang="sk" hreflang="sk">Stránka sa nenašla: na slovenskú úvodnú stránku</a></p>
</div></section>`,
  };
}

/* ---------- "Pomůžeme vám vybrat automat": the selection guide ----------
   Five short steps, then a result built from the shared catalogue (scripts/lib/guide.mjs), then
   an optional written enquiry on the usual form. The questions are plain HTML radio groups;
   assets/js/guide.js shows one step at a time, keeps the answers in memory (choices only, no
   free text, also in sessionStorage so a visit to a machine's page and back keeps them) and
   renders the result. Without JS the page offers the written enquiry directly. */
export const GUIDE_PATH = 'pruvodce-vyberem/';

const gOption = (name, [value, title, desc], type = 'radio') => html`<label class="g-option">
  <input type="${type}" name="${name}" value="${esc(value)}">
  <span class="g-option-text"><span class="g-option-title">${esc(title)}</span>${desc && html`<span class="g-option-desc">${esc(desc)}</span>`}</span>
</label>`;
const gGroup = (name, legend, options, { hint, optional, cls = '', when, compact } = {}) => html`<fieldset class="g-q${cls ? ` ${cls}` : ''}" data-q="${name}"${when ? ` data-when="${when}" hidden` : ''}${hint ? ` aria-describedby="g-${name}-hint"` : ''}>
  <legend class="g-legend">${esc(legend)}${optional ? html` <span class="opt">(nepovinné)</span>` : ''}</legend>
  ${hint && html`<p class="g-hint" id="g-${name}-hint">${hint}</p>`}
  <div class="g-options${compact ? ' is-compact' : ''}">${options.map((o) => gOption(name, o))}</div>
  <p class="field-error g-error" id="g-${name}-error" hidden></p>
</fieldset>`;
const gText = (name, labelText, { when, hint, multiline, inputmode, maxlength = 200 } = {}) => html`<div class="field g-field"${when ? ` data-when="${when}" hidden` : ''}>
  <label for="g-${name}">${esc(labelText)} <span class="opt">(nepovinné)</span></label>
  ${hint && html`<p class="g-hint" id="g-${name}-hint">${hint}</p>`}
  ${multiline
    ? html`<textarea id="g-${name}" name="${name}" rows="3" maxlength="${maxlength}"${hint ? ` aria-describedby="g-${name}-hint"` : ''}></textarea>`
    : html`<input id="g-${name}" name="${name}" type="text" maxlength="${maxlength}"${inputmode ? ` inputmode="${inputmode}"` : ''}${hint ? ` aria-describedby="g-${name}-hint"` : ''} autocomplete="off">`}
  <p class="field-error g-error" id="g-${name}-error" hidden></p>
</div>`;

export function guide(c) {
  const G = guideRules;
  const steps = G.STEPS;
  const head = (i) => html`<h2 class="g-step-title" tabindex="-1">${esc(steps[i].title)}</h2>`;
  // Machines that could appear in a result, in the catalogue's own order per category. The cards
  // are rendered here with the same price, photo and credit line as the catalogue.
  const listed = c.categories.flatMap((cat) => ordered(c, real(inCategory(c, cat)), cat.slug));
  const data = {
    categories: c.categories.map(({ slug, name, short }) => ({ slug, name, short, url: c.url(`automaty/${slug}/`) })),
    order: listed.map((p) => p.id),
    related: c.site.related ? { name: c.site.related.name, url: c.site.related.machinesUrl } : null,
    products: listed.map((p) => ({
      id: p.id, name: stripMarks(tt(p.name)), category: p.category, status: p.status, deletedAt: p.deletedAt, placeholder: p.placeholder,
      availability: p.availability, price: p.price, discount: p.discount, specs: p.specs, paymentSystems: p.paymentSystems,
    })),
  };
  return {
    title: 'Pomůžeme vám vybrat automat',
    description: 'Krátký průvodce výběrem prodejního automatu: odpovězte na několik otázek, uvidíte vhodný směr výběru a připravíte si přehled požadavků. Bez telefonování a bez zadávání kontaktu.',
    body: html`
<div class="page-head guide-head">
  <div class="wrap">
    ${breadcrumbs(c, [[GUIDE_PATH, 'Poradit s výběrem']])}
    <h1>Pomůžeme vám vybrat automat</h1>
    <p class="lead">Odpovězte na několik jednoduchých otázek. Ukážeme vám vhodný směr výběru a připravíme přehled požadavků. Bez telefonování a bez zadávání kontaktu před zobrazením výsledku.</p>
    ${c.site.related && html`<div class="guide-kind" role="group" aria-labelledby="guide-kind-title">
      <p class="guide-kind-title" id="guide-kind-title">Hledáte použitý, nebo nový automat?</p>
      <div class="guide-kind-options">
        <a class="guide-kind-opt" href="#pruvodce"><strong>Použitý nebo repasovaný</strong><span>Pokračujte krátkými otázkami níže.</span></a>
        <a class="guide-kind-opt guide-kind-new" href="${esc(c.site.related.machinesUrl)}" target="_blank" rel="noopener noreferrer"><strong>Nový automat <span aria-hidden="true">↗</span></strong><span>Stravovací automaty a výdejní boxy na ${esc(c.site.related.name)}.</span>${NEW_TAB}</a>
      </div>
    </div>`}
    <p class="guide-alt"><a class="text-link" href="${c.url('kontakt/')}#formular">Vím, co potřebuji — napsat zprávu ${ARROW}</a></p>
  </div>
</div>

<section class="section section-tight guide" id="pruvodce" aria-label="Průvodce výběrem automatu" data-guide>
  <div class="wrap">
    <noscript><div class="notice" role="note">${INFO}<p>Průvodce potřebuje zapnutý JavaScript. Své požadavky nám můžete napsat přímo v <a href="${c.url('kontakt/')}#formular">kontaktním formuláři</a>.</p></div></noscript>
    <div class="guide-panel" data-guide-panel hidden>
      <div class="guide-top">
        <p class="guide-count" data-guide-count aria-hidden="true"></p>
        <a class="guide-leave" href="${c.url('')}" data-guide-leave>Ukončit průvodce</a>
      </div>
      <div class="guide-progress" data-guide-progress aria-hidden="true"><span></span></div>
      <p class="visually-hidden" aria-live="polite" data-guide-live></p>

      <form class="guide-form" data-guide-form novalidate>
        <section class="g-step" data-step="nabidka" aria-labelledby="g-t-0" hidden>
          ${head(0).replace('<h2', '<h2 id="g-t-0"')}
          ${gGroup('offer', 'Vyberte jednu možnost', G.OFFER, { cls: 'g-q-main' })}
          ${gGroup('coffee', 'Máte představu o typu kávy?', G.COFFEE, { when: 'coffee', optional: true })}
        </section>

        <section class="g-step" data-step="misto" aria-labelledby="g-t-1" hidden>
          ${head(1).replace('<h2', '<h2 id="g-t-1"')}
          ${gGroup('place', 'Vyberte jednu možnost', G.PLACE, { cls: 'g-q-main' })}
          ${gText('placeOther', 'Upřesněte místo', { when: 'placeOther', maxlength: 120 })}
          ${gGroup('people', 'Kolik lidí ho bude přibližně využívat?', G.PEOPLE, { optional: true, compact: true })}
          ${Object.entries(G.USAGE).map(([scale, opts]) => gGroup(`usage-${scale}`, scale === 'drinks' ? 'Víte, kolik nápojů denně čekáte?' : scale === 'items' ? 'Víte, kolik nákupů denně čekáte?' : 'Víte, kolik nápojů nebo nákupů denně čekáte?', opts, { optional: true, compact: true, when: `usage-${scale}`, hint: 'Stačí hrubý odhad. Počet lidí ani druh místa o vhodném automatu sám nerozhoduje, kapacitu konkrétního automatu ověříme.' }))}
        </section>

        <section class="g-step" data-step="vydej" aria-labelledby="g-t-2" hidden>
          ${head(2).replace('<h2', '<h2 id="g-t-2"')}
          ${gGroup('mode', 'Vyberte jednu možnost', G.MODE, { cls: 'g-q-main' })}
          ${gGroup('payment', 'Jaké placení preferujete?', G.PAYMENT, { when: 'payment', optional: true, compact: true, hint: 'Berme to jako váš požadavek. Jaké placení umí konkrétní automat, případně zda jde doplnit, ověříme u daného modelu.' })}
        </section>

        <section class="g-step" data-step="rozpocet" aria-labelledby="g-t-3" hidden>
          ${head(3).replace('<h2', '<h2 id="g-t-3"')}
          ${gGroup('budget', 'Rozpočet je nepovinný', G.BUDGET, { hint: 'Rozpočet nám pomůže při přípravě nabídky. Cenu konkrétního automatu vám potvrdíme individuálně.' })}
          ${gText('budgetMax', `Maximální částka v Kč ${c.site.catalogue.pricesIncludeVat ? 'včetně' : 'bez'} DPH`, { when: 'budgetMax', inputmode: 'numeric', maxlength: 15, hint: `Například 80 000. Ceny v katalogu uvádíme ${c.site.catalogue.pricesIncludeVat ? 'včetně' : 'bez'} DPH.` })}
        </section>

        <section class="g-step" data-step="doplneni" aria-labelledby="g-t-4" hidden>
          ${head(4).replace('<h2', '<h2 id="g-t-4"')}
          <p class="g-intro">Vše na tomto kroku je nepovinné, klidně ho přeskočte. Technické možnosti ověříme před přípravou nabídky. Adresu ani kontakt teď nepotřebujeme.</p>
          ${gGroup('placement', 'Kde bude automat umístěný?', G.PLACEMENT, { optional: true, compact: true })}
          ${gText('space', 'Kolik máte pro automat místa, případně maximální rozměry', { maxlength: 160, hint: 'Například „výška do 190 cm, šířka 80 cm“.' })}
          ${gGroup('water', 'Je na místě přípojka vody?', G.WATER, { optional: true, compact: true, when: 'water' })}
          <div class="field g-field">
            <label for="g-when">Kdy byste automat potřebovali? <span class="opt">(nepovinné)</span></label>
            <select id="g-when" name="when"><option value="">Neuvádím</option>${G.WHEN.map(([v, t]) => html`<option value="${v}">${esc(t)}</option>`)}</select>
          </div>
          ${gText('region', 'Přibližná oblast dodání (kraj nebo město)', { maxlength: 80, hint: 'Celou adresu nepotřebujeme.' })}
          ${gText('other', 'Další požadavky', { multiline: true, maxlength: 1000 })}
        </section>

        <div class="guide-nav" data-guide-nav>
          <button class="btn btn-secondary" type="button" data-guide-back>Zpět</button>
          <button class="btn btn-primary" type="submit" data-guide-next>Pokračovat</button>
        </div>
      </form>

      <div class="guide-result" data-guide-result hidden></div>

      <div class="guide-enquiry" data-guide-enquiry hidden>
        <p class="guide-backlink"><button class="link-button" type="button" data-guide-to-result>← Zpět na výsledek</button></p>
        ${enquiryForm(c, { id: 'poptavka-pruvodce', title: 'Připravit nezávaznou poptávku', intro: 'Pokud chcete poradit s konkrétní nabídkou, doplňte e-mail. Telefon není potřeba.', kind: 'pruvodce', nameRequired: false, messageLabel: 'Shrnutí požadavků a zpráva', messageRows: 12, submit: 'Odeslat nezávaznou poptávku', messagePlaceholder: '' })}
        <div class="guide-tools">
          <p>Shrnutí si můžete uložit i bez odeslání:</p>
          <button class="btn btn-secondary btn-sm" type="button" data-guide-copy>Zkopírovat shrnutí</button>
          <button class="btn btn-ghost btn-sm" type="button" data-guide-download>Stáhnout jako text</button>
          <p class="g-tool-status" role="status" data-guide-tool-status></p>
        </div>
      </div>
    </div>
    ${listed.map((p) => html`<template data-guide-card="${esc(p.id)}">${productCard(c, p, { headingLevel: 5 })}</template>`)}
    <script type="application/json" id="guide-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
  </div>
</section>`,
    scripts: ['assets/js/lib/guide-rules.js', 'assets/js/guide.js'],
  };
}
