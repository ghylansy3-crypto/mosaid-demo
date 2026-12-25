// Decision layer: turns one incoming message into one reply + optional
// escalation + optional order draft. Rule based on purpose:
// it can only state what the catalog or the business config contains,
// and when it is not sure it asks instead of guessing.
import { detectIntent, detectQuantity } from './intent.js';
import { stems } from './normalize.js';
import * as T from './templates.js';

export const FALLBACK_LIMIT = 2;

// Colours customers name even when the catalog does not carry them, so the bot
// can answer "ما كاينش بـX، كاين بـY" instead of asking again.
const KNOWN_COLORS = [
  'أسود', 'أبيض', 'بوردو', 'أحمر', 'أزرق', 'أخضر', 'أصفر', 'وردي', 'بيج', 'رمادي',
  'كحلي', 'ذهبي', 'فضي', 'بني', 'برتقالي', 'موف', 'بنفسجي', 'سكري', 'نحاسي',
];

function sameValue(a, b) {
  return stems(a).join(' ') === stems(b).join(' ');
}

// Finds a catalog colour/size the customer asked about ("بالأسود", "4 سنين").
function matchAttribute(text, values) {
  if (!values || !values.length) return null;
  const tokens = new Set(stems(text));
  for (const value of values) {
    const parts = stems(value);
    if (!parts.length) continue;
    if (parts.every((part) => tokens.has(part))) return value;
    // "4 سنين" should still hit the size "4-5 سنين".
    if (/^\d+$/.test(parts[0]) && tokens.has(parts[0])) return value;
  }
  return null;
}

// Answers a colour/size question only from what the catalog records.
function attributeAnswer(product, askedColor, askedSize) {
  const lines = [];
  if (askedColor) {
    const found = product.colors.find((c) => sameValue(c, askedColor));
    if (found) lines.push(`أيه، كاين بـ${found} ✅`);
    else if (product.colors.length) {
      lines.push(`هاد الموديل ما كاينش بـ${askedColor} — كاين بـ${product.colors.join('، ')}.`);
    }
  }
  if (askedSize) {
    const found = product.sizes.find((s) => sameValue(s, askedSize));
    if (found) lines.push(`والمقاس ${found} كاين ✅`);
    else if (product.sizes.length) {
      lines.push(`المقاس ${askedSize} ما كاينش — المتوفر: ${product.sizes.join('، ')}.`);
    }
  }
  return lines.join('\n');
}

function withNote(note, body) {
  return note ? `${note}\n${body}` : body;
}

function result(base, patch) {
  return { ...base, ...patch };
}

export function decide({ text = '', type = 'text', conversation = {}, catalog, business = {}, config = {} }) {
  const streak = Number(conversation.fallback_streak || 0);
  const threshold = Number(config.matchThreshold || 1.6);
  const base = {
    intent: 'unknown',
    confidence: 0,
    reply: null,
    escalate: null,
    order: null,
    fallbackStreak: 0,
    matchedProductId: null,
  };

  if (!catalog || !catalog.products.length) {
    return result(base, {
      intent: 'catalog_empty',
      reply: { body: T.catalogEmpty(business) },
      escalate: { reason: 'catalog_empty', summary: 'الكاتالوغ خاوي ولا ما تحملش' },
    });
  }

  if (type !== 'text') {
    return result(base, {
      intent: 'media',
      reply: { body: T.mediaReply(type) },
      escalate: { reason: 'media', summary: `توصلات رسالة من نوع ${type}` },
    });
  }

  const { intent } = detectIntent(text);
  const results = catalog.search(text);
  const pick = catalog.pick(text, { threshold });
  const candidates = pick.candidates;
  const confidence = results[0] ? results[0].score : 0;
  base.confidence = confidence;

  const askedColor = matchAttribute(text, [...new Set([...catalog.colors, ...KNOWN_COLORS])]);
  const askedSize = matchAttribute(text, catalog.sizes);

  // "واش كاين بالأسود؟" names no product: when exactly one product carries
  // that colour or size, that is the product the customer means.
  let product = pick.match;
  if (!product && (askedColor || askedSize) && catalog.products.length === 1) {
    product = catalog.products[0];
  }
  const holders =
    askedColor || askedSize
      ? catalog.products.filter(
          (p) =>
            (askedColor && p.colors.some((c) => sameValue(c, askedColor))) ||
            (askedSize && p.sizes.some((s) => sameValue(s, askedSize))),
        )
      : [];
  if (!product && holders.length === 1) product = holders[0];

  // Colour / size questions are answered from the product record only.
  const note = product ? attributeAnswer(product, askedColor, askedSize) : '';

  const askAgain = () => {
    // A colour/size several products carry is a useful answer, not a miss.
    if (!product && holders.length > 1) {
      return result(base, {
        intent,
        reply: { body: T.attributeWhich(askedColor, askedSize, holders) },
        fallbackStreak: streak,
      });
    }
    const next = streak + 1;
    if (next >= FALLBACK_LIMIT) {
      return result(base, {
        intent,
        reply: { body: T.escalateLowConfidence(business) },
        escalate: { reason: 'low_confidence', summary: text.slice(0, 300) },
        fallbackStreak: next,
      });
    }
    return result(base, {
      intent,
      reply: { body: T.clarify(candidates, catalog.products) },
      fallbackStreak: next,
    });
  };

  if (intent === 'complaint') {
    return result(base, {
      intent,
      reply: { body: T.complaint(business) },
      escalate: { reason: 'complaint', summary: text.slice(0, 300) },
    });
  }

  if (intent === 'human') {
    return result(base, {
      intent,
      reply: { body: T.humanHandoff(business) },
      escalate: { reason: 'human_request', summary: text.slice(0, 300) },
    });
  }

  if (intent === 'order') {
    if (!product) {
      return result(base, {
        intent,
        reply: { body: T.orderWhich(candidates, business) },
        escalate: candidates.length ? null : { reason: 'order_unclear', summary: text.slice(0, 300) },
        fallbackStreak: candidates.length ? streak + 1 : 0,
      });
    }
    if (product.price === null) {
      return result(base, {
        intent,
        matchedProductId: product.id,
        reply: { body: T.priceMissing(product, business) },
        escalate: { reason: 'price_missing', summary: `طلب على ${product.name} بلا ثمن فالمخزون` },
      });
    }
    const qty = detectQuantity(text) || 1;
    return result(base, {
      intent,
      matchedProductId: product.id,
      reply: { body: withNote(note, T.orderConfirmed(product, qty, business)) },
      order: {
        productId: product.id,
        productName: product.name,
        qty,
        unitPrice: product.price,
        currency: product.currency,
        note: text.slice(0, 300),
      },
      escalate: { reason: 'order', summary: `طلب جديد: ${product.name} × ${qty}` },
    });
  }

  if (intent === 'price') {
    if (!product) return askAgain();
    if (product.price === null) {
      return result(base, {
        intent,
        matchedProductId: product.id,
        reply: { body: T.priceMissing(product, business) },
        escalate: { reason: 'price_missing', summary: `${product.name}: الثمن ما مسجلش` },
      });
    }
    return result(base, {
      intent,
      matchedProductId: product.id,
      reply: { body: withNote(note, T.priceSingle(product)) },
    });
  }

  if (intent === 'availability') {
    if (!product) return askAgain();
    if (product.inStock === true) {
      return result(base, { intent, matchedProductId: product.id, reply: { body: withNote(note, T.available(product)) } });
    }
    if (product.inStock === false) {
      return result(base, {
        intent,
        matchedProductId: product.id,
        reply: { body: T.outOfStock(product, business) },
        escalate: { reason: 'out_of_stock', summary: `${product.name}: ما كاينش فالمخزون` },
      });
    }
    return result(base, {
      intent,
      matchedProductId: product.id,
      reply: { body: T.stockUnknown(product, business) },
      escalate: { reason: 'stock_unknown', summary: `${product.name}: المخزون ما مسجلش` },
    });
  }

  if (intent === 'delivery') {
    const info = business.delivery;
    if (info && (info.note || info.free || info.etaDays)) {
      return result(base, { intent, reply: { body: T.delivery(info) } });
    }
    return result(base, {
      intent,
      reply: { body: T.deliveryUnknown(business) },
      escalate: { reason: 'delivery_unknown', summary: 'سؤال على التوصيل بلا معلومات فالإعدادات' },
    });
  }

  if (intent === 'hours') {
    if (business.hours) return result(base, { intent, reply: { body: T.hours(business) } });
    return result(base, {
      intent,
      reply: { body: T.humanHandoff(business) },
      escalate: { reason: 'hours_unknown', summary: 'سؤال على أوقات العمل بلا إعدادات' },
    });
  }

  if (intent === 'catalog') {
    return result(base, { intent, reply: { body: T.catalogList(catalog.products) } });
  }

  if (intent === 'thanks') {
    return result(base, { intent, reply: { body: T.thanks() } });
  }

  if (intent === 'greeting') {
    return result(base, { intent, reply: { body: T.greeting(business, catalog.products) } });
  }

  // No recognised intent: a confidently matched product still gets its card.
  if (product) {
    return result(base, {
      intent: 'product_info',
      matchedProductId: product.id,
      reply: { body: withNote(note, T.productCard(product)) },
    });
  }

  if (results.length === 0 && !text.trim()) {
    return result(base, {
      intent,
      reply: { body: T.fallback(business) },
      fallbackStreak: streak + 1,
    });
  }

  return askAgain();
}
