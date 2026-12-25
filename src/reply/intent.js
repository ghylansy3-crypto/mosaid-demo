// Intent detection. Rules are ordered: the first matching rule wins, so
// complaint / human handoff always beat a plain price question.
import { hasPhrase, normalize } from './normalize.js';

const RULES = [
  {
    intent: 'complaint',
    phrases: [
      'مشكل', 'مشكل ف', 'عندي مشكل', 'شكايه', 'شكاية', 'خايب', 'خاسر', 'مكسور', 'مكسوره', 'خايبه', 'خرايب', 'ناقص', 'ناقصه',
      'ما عجبنيش', 'ما وصلني', 'ما توصلت', 'تأخر', 'تاخر', 'تأخرت', 'تاخرت', 'نصب', 'كذاب', 'كذوب', 'تعويض',
      'رجع لي فلوسي', 'بغيت نرجع', 'ارجاع', 'إرجاع', 'ماشي هو', 'غلط', 'غالط',
      'refund', 'plainte', 'probleme', 'problème', 'arnaque', 'litige',
    ],
  },
  {
    intent: 'human',
    phrases: [
      'بغيت نهضر مع شي حد', 'بغيت نهضر مع انسان', 'بغيت شي حد', 'عيط لي', 'عيطو لي',
      'المالك', 'مول المتجر', 'مول المحل', 'مسؤول', 'بشري', 'انسان', 'حد بشري',
      'human', 'agent', 'parler a quelqu un',
    ],
  },
  {
    intent: 'order',
    phrases: [
      'بغيت نشري', 'بغيت نطلب', 'بغيت ناخد', 'بغيت واحد', 'نطلب', 'طلبية', 'طلبيه', 'طلب',
      'نشري', 'شري', 'خلصن', 'نخلص', 'كيفاش نخلص', 'الدفع',
      'commande', 'commander', 'acheter', 'order',
    ],
  },
  {
    intent: 'delivery',
    phrases: [
      'التوصيل', 'توصيل', 'الشحن', 'شحن', 'التوريد', 'شحال كياخد', 'شحال كتاخد', 'امتى يوصل',
      'فوقاش يوصل', 'livraison', 'delivery', 'shipping', 'colis',
    ],
  },
  {
    intent: 'price',
    phrases: [
      'بشحال', 'شحال', 'بشحال كاين', 'الثمن', 'ثمن', 'السعر', 'سعر', 'بكم', 'بشمن',
      'prix', 'combien', 'price', 'how much', 'tarif',
    ],
  },
  {
    intent: 'catalog',
    phrases: [
      'شنو عندكم', 'اش عندكم', 'شني عندكم', 'شنو كاين', 'المنتوجات', 'المنتجات', 'الكاتالوغ',
      'كاتالوغ', 'كاطالوغ', 'liste', 'produits', 'catalogue', 'what do you sell',
    ],
  },
  {
    intent: 'availability',
    phrases: [
      'واش كاين', 'كاين', 'متوفر', 'متوفرة', 'كاينمنو', 'واش عندكم', 'عندكم', 'باقي',
      'dispo', 'disponible', 'stock', 'available', 'in stock',
    ],
  },
  {
    intent: 'hours',
    phrases: ['الوقت', 'ساعات العمل', 'امتى خدامين', 'فوقاش خدامين', 'ouvert', 'horaire', 'hours'],
  },
  {
    intent: 'thanks',
    phrases: ['شكرا', 'شكرا بزاف', 'الله يخليك', 'تبارك الله عليك', 'merci', 'thanks', 'thank you'],
  },
  {
    intent: 'greeting',
    phrases: ['سلام', 'السلام عليكم', 'صباح الخير', 'مسا الخير', 'مساء الخير', 'اهلا', 'أهلا', 'مرحبا', 'bonjour', 'salut', 'hello', 'hi', 'salam'],
  },
];

export function detectIntent(text) {
  const normalized = normalize(text);
  if (!normalized) return { intent: 'unknown', phrase: null };
  for (const rule of RULES) {
    for (const phrase of rule.phrases) {
      if (hasPhrase(normalized, phrase)) return { intent: rule.intent, phrase };
    }
  }
  return { intent: 'unknown', phrase: null };
}

const NUMBER_WORDS = new Map([
  ['واحد', 1], ['وحده', 1], ['جوج', 2], ['زوج', 2], ['تنين', 2], ['تلاته', 3], ['ثلاثه', 3],
  ['ربعه', 4], ['اربعه', 4], ['خمسه', 5], ['سته', 6], ['سبعه', 7], ['تمنيه', 8],
  ['ثمانيه', 8], ['تسعه', 9], ['عشره', 10], ['دزينه', 12],
]);

// Quantity for order messages only. Returns null when the text carries no number.
export function detectQuantity(text) {
  const tokens = normalize(text).split(' ');
  for (const token of tokens) {
    if (/^\d{1,3}$/.test(token)) {
      const n = Number(token);
      if (n > 0 && n <= 100) return n;
    }
    const word = NUMBER_WORDS.get(token);
    if (word) return word;
  }
  return null;
}
