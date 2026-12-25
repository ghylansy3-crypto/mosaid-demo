// Text normalisation for Moroccan Darija / Arabic / French / English input.
// Pure functions, no runtime dependencies: safe in Workers and in Node tests.

const COMBINING = /[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed]/g;
const TATWEEL = /\u0640/g;

export function normalize(value) {
  if (value === null || value === undefined) return '';
  let s = String(value);
  // Arabic-Indic and Persian digits -> ASCII
  s = s.replace(/[\u0660-\u0669]/g, (d) => String(d.codePointAt(0) - 0x0660));
  s = s.replace(/[\u06f0-\u06f9]/g, (d) => String(d.codePointAt(0) - 0x06f0));
  // strip harakat and Latin accents, drop tatweel
  s = s.normalize('NFKD').replace(COMBINING, '').replace(TATWEEL, '');
  s = s.toLowerCase();
  // unify Arabic letter shapes
  s = s.replace(/\u0649/g, '\u064a').replace(/\u0629/g, '\u0647');
  // anything that is not a letter or a digit becomes a separator
  s = s.replace(/[^\p{L}\p{N}]+/gu, ' ');
  return s.trim().replace(/\s+/g, ' ');
}

export function tokenize(value) {
  const n = normalize(value);
  return n ? n.split(' ') : [];
}

const PREFIXES = ['وال', 'بال', 'كال', 'فال', 'ال', 'لل'];

// "الزيت" -> "زيت", "بالشامبو" -> "شامبو". Keeps short words intact.
export function stemToken(token) {
  let t = token;
  for (const p of PREFIXES) {
    if (t.length > p.length + 2 && t.startsWith(p)) {
      t = t.slice(p.length);
      break;
    }
  }
  return t;
}

export function stems(value) {
  return tokenize(value).map(stemToken);
}

// True when `phrase` appears in `text` as a whole phrase (word boundaries).
export function hasPhrase(text, phrase) {
  const t = ` ${normalize(text)} `;
  const p = normalize(phrase);
  if (!p) return false;
  return t.includes(` ${p} `);
}
