import { productText } from './i18n.mjs';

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
