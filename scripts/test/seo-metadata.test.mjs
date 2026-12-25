import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pageMetadata, websiteIdentity } from '../lib/seo.mjs';
import { setLang } from '../lib/i18n.mjs';

const load = (name) => JSON.parse(readFileSync(new URL(`../../data/${name}.json`, import.meta.url), 'utf8'));
const seo = load('seo');
const products = load('products');
const categories = load('categories');

test('one truthful site identity is emitted on the production root, never previews or subdirectories', () => {
  const c = { site: load('site'), canonical: 'https://vendoplus.eu/', lang: 'cs', page: { kind: 'home' } };
  const graph = websiteIdentity(c)['@graph'];
  const site = graph.find((n) => n['@type'] === 'WebSite');
  const org = graph.find((n) => n['@type'] === 'Organization');
  assert.equal(site.name, 'Vendoplus');
  assert.equal(site.url, c.canonical);
  assert.deepEqual(site.alternateName, ['Vendo Plus', 'vendoplus.eu']);
  assert.equal(site.publisher['@id'], org['@id']);
  assert.equal(org.name, 'Vendoplus');
  assert.equal(org.founder['@type'], 'Person');
  assert.equal(org.founder.name, c.site.operator.legalName);
  assert.equal(org.identifier.value, c.site.contact.companyId);
  // no street address until it is confirmed which address is public premises
  assert.equal(org.address, undefined);
  assert.equal(websiteIdentity({ ...c, canonical: null }), null);
  assert.equal(websiteIdentity({ ...c, lang: 'de', canonical: c.canonical + 'de/' }), null);
  assert.equal(websiteIdentity({ ...c, page: { kind: 'product' } }), null);
});

test('all languages have reviewed page and category metadata with matching coverage', () => {
  for (const lang of ['cs', 'de', 'sk']) {
    assert.deepEqual(Object.keys(seo[lang].pages).sort(), Object.keys(seo.cs.pages).sort());
    assert.deepEqual(Object.keys(seo[lang].categories).sort(), categories.map((c) => c.slug).sort());
    for (const entry of [...Object.values(seo[lang].pages), ...Object.values(seo[lang].categories)]) {
      assert.ok(entry[0] && entry[1]);
      assert.ok(!entry.join(' ').includes('undefined'));
    }
    const home = pageMetadata({ seo, lang, page: {}, logicalPath: '' });
    assert.deepEqual(home, { title: seo[lang].pages[''][0], description: seo[lang].pages[''][1] });
    const category = pageMetadata({ seo, lang, page: { kind: 'category', category: categories[0].slug } });
    assert.equal(category.title, seo[lang].categories[categories[0].slug][0]);
  }
});

test('product metadata uses the current translated summary and a language-specific type', () => {
  for (const lang of ['cs', 'de', 'sk']) {
    setLang(lang);
    for (const p of products.filter((p) => !p.placeholder)) {
      const meta = pageMetadata({ seo, lang, products, page: { kind: 'product', id: p.id } });
      const summary = lang === 'cs' ? p.summary : p.i18n[lang].summary;
      assert.ok(meta.description.includes(summary.split(/(?<=[.!?])\s+/u)[0]));
      assert.ok(meta.title.endsWith(seo[lang].categories[p.category][2]));
      assert.ok(meta.description.endsWith(seo[lang].productCta));
    }
  }
  setLang('cs');
});

test('sold machines do not invite a price enquiry for the sold unit', () => {
  setLang('de');
  const sold = { ...products[0], availability: 'Prodáno' };
  const meta = pageMetadata({ seo, lang: 'de', products: [sold], page: { kind: 'product', id: sold.id } });
  assert.ok(meta.description.endsWith(seo.de.soldCta));
  assert.ok(!meta.description.endsWith(seo.de.productCta));
  setLang('cs');
});

test('homepage copy prioritizes refurbishment and explains the spaced brand in every language', () => {
  const answers = load('buying-answers');
  for (const [lang, word] of Object.entries({cs: 'Repasované', sk: 'Repasované', de: 'Generalüberholte'})) {
    assert.ok(seo[lang].pages['repasovane-automaty/'][0].startsWith(word));
    assert.notEqual(seo[lang].pages[''][0], seo[lang].pages['repasovane-automaty/'][0]);
    assert.ok(answers[lang].home.title.startsWith(word));
    assert.ok(answers[lang].home.lead.includes('Vendoplus (Vendo Plus)'));
  }
});
