import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, copyFileSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const fromRepo = (path) => fileURLToPath(new URL('../../' + path, import.meta.url));

test('production Product markup requires a real offer and leaves breadcrumbs intact', (t) => {
  const temp = mkdtempSync(join(tmpdir(), 'vendoplus-product-seo-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const data = join(temp, 'data');
  const out = join(temp, 'site');
  const mapPath = join(temp, 'routes.json');
  mkdirSync(data);
  for (const name of ['site.json', 'categories.json', 'routes.json']) {
    copyFileSync(fromRepo('data/' + name), join(data, name));
  }
  const fixtures = new Map([
    ['rhea-lazio', { price: null, availability: null }],
    ['rhea-xs', { price: 25000, availability: 'Skladem' }],
    ['rhea-xm', { price: 30000, availability: 'Prodáno' }],
  ]);
  const products = JSON.parse(readFileSync(fromRepo('data/products.json'), 'utf8'));
  for (const [id, fixture] of fixtures) {
    const product = products.find((p) => p.id === id);
    assert.ok(product, id);
    Object.assign(product, fixture, { status: 'published', discount: null });
  }
  writeFileSync(join(data, 'products.json'), JSON.stringify(products));
  execFileSync(process.execPath, [
    fromRepo('scripts/build.mjs'), '--data', data, '--out', out, '--route-map', mapPath,
    '--origin', 'https://www.example.com', '--env', 'production',
  ], { stdio: 'pipe' });

  const map = JSON.parse(readFileSync(mapPath, 'utf8'));
  for (const [id, fixture] of fixtures) {
    const route = map.routes.find((r) => r.id === 'product:' + id);
    assert.ok(route, id);
    for (const language of ['cs', 'de', 'sk']) {
      const url = route.urls[language];
      const html = readFileSync(join(out, url, 'index.html'), 'utf8');
      const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
        .map((match) => JSON.parse(match[1]));
      const label = id + ' (' + language + ')';
      assert.ok(ld.some((node) => node['@type'] === 'BreadcrumbList'), label);
      const entries = ld.filter((node) => node['@type'] === 'Product');
      if (fixture.price === null || fixture.availability === 'Prodáno') {
        assert.equal(entries.length, 0, label);
      } else {
        assert.equal(entries.length, 1, label);
        assert.equal(entries[0].offers.price, 25000, label);
        assert.equal(entries[0].offers.priceCurrency, 'CZK', label);
        assert.equal(entries[0].offers.url, 'https://www.example.com' + url, label);
      }
      if (language === 'cs' && fixture.price === null) {
        assert.match(html, /Cena na dotaz/);
        assert.match(html, /name="form-name" value="poptavka"/);
      }
    }
  }
});
