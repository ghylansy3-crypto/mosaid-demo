// Product catalog: validation, token index and matching.
// The bot may only state facts that exist in this catalog (price, colours, sizes, stock).
import { normalize, stems } from './normalize.js';

const CURRENCY_LABEL = { MAD: 'درهم', EUR: 'أورو', USD: 'دولار' };

function toStringArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  return [String(value).trim()].filter(Boolean);
}

export function normalizeCatalog(raw) {
  const list = Array.isArray(raw) ? raw : raw && raw.products;
  if (!Array.isArray(list)) throw new Error('catalog: expected an array of products');
  const seen = new Set();
  return list.map((item, i) => {
    const id = String(item.id ?? `p${i + 1}`);
    if (seen.has(id)) throw new Error(`catalog: duplicate product id "${id}"`);
    seen.add(id);
    const name = String(item.name ?? '').trim();
    if (!name) throw new Error(`catalog: product "${id}" has no name`);
    let price = null;
    if (item.price !== null && item.price !== undefined && item.price !== '') {
      price = Number(item.price);
      if (!Number.isFinite(price) || price < 0) throw new Error(`catalog: product "${id}" has an invalid price`);
    }
    return {
      id,
      name,
      aliases: toStringArray(item.aliases),
      tags: toStringArray(item.tags),
      price,
      currency: String(item.currency || 'MAD').toUpperCase(),
      colors: toStringArray(item.colors),
      sizes: toStringArray(item.sizes),
      image: item.image || null,
      description: item.description ? String(item.description) : '',
      note: item.note ? String(item.note) : '',
      inStock: typeof item.inStock === 'boolean' ? item.inStock : null,
    };
  });
}

export function buildIndex(products) {
  const df = new Map();
  const docs = products.map((product) => {
    const tokens = new Set([
      ...stems(product.name),
      ...product.aliases.flatMap((a) => stems(a)),
      ...product.tags.flatMap((t) => stems(t)),
    ]);
    for (const token of tokens) df.set(token, (df.get(token) || 0) + 1);
    const phrases = [product.name, ...product.aliases]
      .map((value) => stems(value).join(' '))
      .filter(Boolean);
    return { product, tokens, phrases };
  });
  const total = products.length || 1;
  // A token that every product shares ("زيت" in an all-oils catalog) barely counts;
  // a token only one product has ("شامبو") identifies it.
  const weight = (token) => {
    if (total === 1) return 2.5;
    const tokenDf = df.get(token) || 1;
    if (tokenDf >= total) return 0.3;
    return 1.5 + Math.log(total / tokenDf);
  };
  return { docs, weight };
}

export function searchProducts(index, text) {
  const queryStems = stems(text);
  if (!queryStems.length) return [];
  const padded = ` ${queryStems.join(' ')} `;
  const query = new Set(queryStems);
  return index.docs
    .map((doc) => {
      let score = 0;
      const matched = [];
      for (const token of doc.tokens) {
        if (query.has(token)) {
          score += index.weight(token);
          matched.push(token);
        }
      }
      for (const phrase of doc.phrases) {
        if (phrase.includes(' ') && padded.includes(` ${phrase} `)) {
          score += 2;
          matched.push(phrase);
        }
      }
      return { product: doc.product, score, matched };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name));
}

// match: one confident product, candidates: up to 3 products to offer back.
export function pickMatch(results, { threshold = 1.6, ratio = 1.35 } = {}) {
  const candidates = results.slice(0, 3).map((r) => r.product);
  const best = results[0];
  if (!best || best.score < threshold) return { match: null, candidates, ambiguous: false };
  const second = results[1];
  if (second && best.score < second.score * ratio) return { match: null, candidates, ambiguous: true };
  return { match: best.product, candidates, ambiguous: false };
}

export function formatPrice(product) {
  if (product.price === null || product.price === undefined) return null;
  const label = CURRENCY_LABEL[product.currency] || product.currency;
  return `${product.price} ${label}`;
}

export function createCatalog(raw, options = {}) {
  const products = normalizeCatalog(raw);
  const index = buildIndex(products);
  const vocabulary = (key) => {
    const seen = new Map();
    for (const product of products) {
      for (const value of product[key]) {
        const stemKey = stems(value).join(' ');
        if (stemKey && !seen.has(stemKey)) seen.set(stemKey, value);
      }
    }
    return [...seen.values()];
  };
  return {
    products,
    colors: vocabulary('colors'),
    sizes: vocabulary('sizes'),
    search(text) {
      return searchProducts(index, text);
    },
    // Per-call options win over the catalog defaults, so a worker can tune the
    // threshold with an env var without rebuilding the catalog.
    pick(text, callOptions = {}) {
      return pickMatch(searchProducts(index, text), { ...options, ...callOptions });
    },
  };
}
