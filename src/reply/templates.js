// Every customer-facing sentence lives here.
// Rule: numbers and product facts come from the catalog / business config only.
import { formatPrice } from './catalog.js';

export function brandName(business = {}) {
  return business.brand || business.name || 'المتجر';
}

function priceLine(product) {
  const price = formatPrice(product);
  return price || null;
}

export function greeting(business, products) {
  const top = products.slice(0, 3).map((p) => `• ${p.name}`).join('\n');
  const intro = `أهلاً وسهلاً 👋 مرحبا بك في ${brandName(business)}.`;
  return top ? `${intro}\nهادي المنتوجات اللي عندنا:\n${top}\nكتب لينا سؤالك وأنا نجاوبك.` : `${intro}\nكيفاش نقدر نعاونك؟`;
}

export function thanks() {
  return 'بلا جميل 🌸 واش شي حاجة أخرى؟';
}

export function catalogList(products) {
  const lines = products.slice(0, 10).map((p) => {
    const price = priceLine(p);
    return price ? `• ${p.name}: ${price}` : `• ${p.name}`;
  });
  return `هاد المنتوجات اللي عندنا دابا:\n${lines.join('\n')}\nأشمن واحد بغيتي تعرف عليه؟`;
}

export function productCard(product) {
  const parts = [product.name];
  const price = formatPrice(product);
  if (price) parts.push(`الثمن: ${price}`);
  if (product.note) parts.push(product.note);
  if (product.description) parts.push(product.description);
  if (product.colors.length) parts.push(`الألوان: ${product.colors.join('، ')}`);
  if (product.sizes.length) parts.push(`المقاسات: ${product.sizes.join('، ')}`);
  if (product.inStock === false) parts.push('⚠️ دابا ما كاينش فالمخزون.');
  return parts.join('\n');
}

export function priceSingle(product) {
  const price = formatPrice(product);
  const note = product.note ? ` (${product.note})` : '';
  const stock = product.inStock === false ? '\n⚠️ دابا ما كاينش فالمخزون.' : '';
  return `${product.name}: ${price}${note}${stock}`;
}

export function priceWhich(candidates) {
  const lines = candidates.map((p) => {
    const price = priceLine(p);
    return price ? `• ${p.name}: ${price}` : `• ${p.name}: الثمن ما مسجلش`;
  });
  return `عندنا كذا منتوج على هاد السؤال:\n${lines.join('\n')}\nأشمن واحد كتقصد؟`;
}

export function attributeWhich(color, size, products) {
  const what = color ? `بـ${color}` : `بمقاس ${size}`;
  const names = products.map((p) => `• ${p.name}`).join('\n');
  return `كاين ${what} فهاد المنتوجات:\n${names}\nأشمن واحد بغيتي؟`;
}

export function clarify(candidates, products) {
  if (candidates && candidates.length) {
    const names = candidates.map((p) => `• ${p.name}`).join('\n');
    return `واش كتقصد واحد من هادو؟\n${names}\nولا كتب لينا سمية المنتوج اللي بغيتي.`;
  }
  if (products && products.length) {
    const names = products.slice(0, 5).map((p) => `• ${p.name}`).join('\n');
    return `ما فهمتش مزيان 🙏 واش كتقصد واحد من هادو؟\n${names}`;
  }
  return 'ما فهمتش مزيان 🙏 كتب لينا سؤالك على المنتوج بالتفصيل.';
}

export function priceMissing(product, business) {
  return `${product.name}: الثمن ديالو ما مسجلش عندنا دابا. غادي نسول ${ownerWord(business)} ونرجع ليك بالجواب 🙏`;
}

function ownerWord(business = {}) {
  return business.ownerLabel || 'المالك';
}

export function available(product) {
  const price = formatPrice(product);
  return `أيه، ${product.name} متوفر ✅${price ? ` ثمنو ${price}.` : '.'}`;
}

export function outOfStock(product, business) {
  return `${product.name} دابا ما كاينش 😔. غادي نسول ${ownerWord(business)} على وقت الرجوع ونرجع ليك.`;
}

export function stockUnknown(product, business) {
  return `خاصني نتأكد من المخزون ديال ${product.name}. غادي نسول ${ownerWord(business)} ونرجع ليك 🙏`;
}

export function delivery(info) {
  if (info.note) {
    const note = String(info.note).trim();
    return note.startsWith('التوصيل') ? note : `التوصيل: ${note}`;
  }
  const parts = [];
  if (info.free) parts.push('التوصيل مجاني');
  if (info.etaDays) parts.push(`كياخد ${info.etaDays} أيام`);
  return `التوصيل: ${parts.join('، ')}.`;
}

export function deliveryUnknown(business) {
  return `غادي نتأكد من ${ownerWord(business)} على التوصيل ونرجع ليك بالتفاصيل 🙏`;
}

export function hours(info) {
  return `أوقات العمل: ${info.hours}`;
}

export function orderConfirmed(product, qty, business) {
  const price = formatPrice(product);
  const unit = price ? `ثمن الوحدة ${price}` : 'الثمن غادي يتأكد من المالك';
  return `سجلت طلبك: ${product.name} × ${qty} — ${unit}.\nغادي يتواصل معاك ${ownerWord(business)} لتأكيد العنوان وطريقة الدفع 🙏`;
}

export function orderWhich(candidates, business) {
  if (candidates && candidates.length) {
    const names = candidates.map((p) => `• ${p.name}`).join('\n');
    return `مزيان! أشمن منتوج بغيتي بالضبط؟\n${names}\nومن بعد قول لينا شحال بغيتي.`;
  }
  return `مزيان! كتب لينا سمية المنتوج اللي بغيتي وشحال، و${ownerWord(business)} غادي يتواصل معاك لتأكيد الطلب.`;
}

export function complaint(business) {
  return `سمح لينا على هاد المشكل 🙏. غادي يتواصل معاك ${ownerWord(business)} شخصياً دغيا باش نحلو ليك.`;
}

export function humanHandoff(business) {
  return `غادي نعلم ${ownerWord(business)} باش يتواصل معاك. شكراً على الصبر 🙏`;
}

export function escalateLowConfidence(business) {
  return `غادي يتواصل معاك ${ownerWord(business)} باش يعاونك أكثر 🙏`;
}

export function mediaReply(type) {
  const kind = type === 'image' ? 'التصويرة' : type === 'audio' ? 'الرسالة الصوتية' : 'الملف';
  return `توصلت ب${kind} ديالك. غادي يشوفها ${ownerWord({})} ونرجعو ليك 🙏 وإلا بغيتي حاجة دابا، كتب لينا بالكتابة.`;
}

export function catalogEmpty(business) {
  return `الكاتالوغ مازال ما مضبوطش. غادي نعلم ${ownerWord(business)} يرجع ليك 🙏`;
}

export function fallback(business) {
  return `ما فهمتش سؤالك مزيان 🙏 واش تقدر تعاودو بصيغة أخرى؟ ولا قول لينا واش بغيتي الثمن، التوصيل، ولا تسجل طلب.`;
}
