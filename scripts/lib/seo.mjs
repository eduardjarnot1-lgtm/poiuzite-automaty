import { productText } from './i18n.mjs';

// One site identity on the production root homepage, not separate brands for /de/ and /sk/.
// WebSite + Organization (the Vendoplus brand, run by a sole trader). Only facts stored in
// site.json; no street address until it is confirmed which address is public premises.
export function websiteIdentity(c) {
  if (!c.canonical || c.lang !== 'cs' || c.page.kind !== 'home') return null;
  const op = c.site.operator || {};
  const ct = c.site.contact || {};
  const orgId = `${c.canonical}#organization`;
  const organization = {
    '@type': 'Organization',
    '@id': orgId,
    name: c.site.name,
    alternateName: 'Vendo Plus',
    url: c.canonical,
    ...(c.site.tagline && { description: c.site.tagline }),
    ...(ct.phone && { telephone: ct.phone }),
    ...(ct.email && { email: ct.email }),
    ...(ct.companyId && { identifier: { '@type': 'PropertyValue', propertyID: 'IČO', value: ct.companyId } }),
    ...(op.vatId && { vatID: op.vatId }),
    ...(op.legalName && { founder: { '@type': 'Person', '@id': `${c.canonical}#operator`, name: op.legalName } }),
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${c.canonical}#website`,
        name: c.site.name,
        alternateName: ['Vendo Plus', new URL(c.canonical).hostname],
        url: c.canonical,
        inLanguage: ['cs', 'de', 'sk'],
        publisher: { '@id': orgId },
      },
      organization,
    ],
  };
}

// Metadata is separate from visible headings. Logical paths stay Czech in every language.
export function pageMetadata(c) {
  const copy = c.seo?.[c.lang];
  if (!copy) return null;
  if (c.page.kind === 'product') {
    const product = c.products.find((p) => p.id === c.page.id);
    if (!product || product.placeholder) return null;
    const category = copy.categories[product.category];
    if (!category) throw new Error(`Missing ${c.lang} SEO category: ${product.category}`);
    // Manufacturer/model names stay unchanged; Czech descriptive suffixes aren't brand names.
    const name = product.model && product.manufacturer
      ? `${product.manufacturer} ${product.model}` : product.manufacturer || product.name;
    const summary = productText(product, 'summary').value || '';
    const firstSentence = summary.split(/(?<=[.!?])\s+/u)[0];
    return {
      title: `${name} – ${category[2]}`,
      description: `${name}: ${firstSentence} ${product.availability === 'Prodáno' ? copy.soldCta : copy.productCta}`,
    };
  }
  const entry = c.page.kind === 'category'
    ? copy.categories[c.page.category] : copy.pages[c.logicalPath];
  if (!entry) return null; // Noindex/legal pages retain their translated template metadata.
  return { title: entry[0], description: entry[1] };
}
