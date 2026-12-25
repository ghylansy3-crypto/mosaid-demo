// Demo chat: runs the real reply engine (same files as mosaid-whatsapp) in the
// browser, with demo catalogs. No WhatsApp account, no server, no Meta.
import { createCatalog } from './src/reply/catalog.js';
import { decide } from './src/reply/engine.js';
import { CATALOGS } from './catalogs.js';

// Pick the demo catalog from the URL: ?catalog=<name> (or ?shop=<name>).
const ALIASES = {
  caftan: 'caftans', caftans: 'caftans', kids: 'kids',
  parfum: 'parfums', parfums: 'parfums', perfume: 'parfums',
  montre: 'montres', montres: 'montres', watch: 'montres',
};
const params = new URLSearchParams(window.location.search);
const requested = (params.get('catalog') || params.get('shop') || '').trim().toLowerCase();
const initialKey = ALIASES[requested] || (requested && CATALOGS[requested] ? requested : 'caftans');
const locked = Boolean(requested);

const BUSINESSES = {
  caftans: {
    file: 'data/caftans.json',
    chips: [
      'بشحال قفطان المخمل؟',
      'واش كاين بالأخضر؟',
      'بشحال قفطان قصير؟',
      'بغيت نطلب واحد قفطان المخمل',
      'شحال التوصيل؟',
    ],
  },
  kids: {
    file: 'data/kids.json',
    chips: [
      'شنو عندكم؟',
      'بشحال طقم صيفي؟',
      'واش كاين 4 سنين فطقم صيفي؟',
      'بغيت نطلب جوج فستان',
      'عندي مشكل فالطلبية',
    ],
  },
};

const ESCALATION_LABEL = {
  order: '✅ تسجّل الطلب — المالك غادي يأكدو',
  complaint: '↗ تحويل للمالك',
  human_request: '↗ تحويل للمالك',
  low_confidence: '↗ تحويل للمالك',
  price_missing: '↗ سؤال للمالك على الثمن',
  stock_unknown: '↗ سؤال للمالك على المخزون',
  delivery_unknown: '↗ سؤال للمالك على التوصيل',
  media: '↗ تحويل للمالك',
  order_unclear: '↗ تحويل للمالك',
  hours_unknown: '↗ تحويل للمالك',
  catalog_empty: '↗ تحويل للمالك',
};

const chat = document.getElementById('chat');
const chips = document.getElementById('chips');
const input = document.getElementById('text');
const sendButton = document.getElementById('send');
const nameEl = document.getElementById('biz-name');
const avatarEl = document.getElementById('biz-avatar');

const state = {
  key: 'caftans',
  catalog: null,
  business: {},
  conversation: {},
  busy: false,
};

function now() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function scrollDown() {
  chat.scrollTop = chat.scrollHeight;
}

function bubble(text, side, tag) {
  const el = document.createElement('div');
  el.className = `bubble ${side}`;
  el.textContent = text;
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = side === 'customer' ? `${now()} ✓✓` : now();
  el.appendChild(meta);
  if (tag) {
    const badge = document.createElement('div');
    badge.className = 'tag';
    badge.textContent = tag;
    el.appendChild(badge);
  }
  chat.appendChild(el);
  scrollDown();
  return el;
}

function showTyping() {
  const el = document.createElement('div');
  el.className = 'typing';
  el.id = 'typing';
  el.innerHTML = '<i></i><i></i><i></i>';
  chat.appendChild(el);
  scrollDown();
}

function hideTyping() {
  const el = document.getElementById('typing');
  if (el) el.remove();
}

function ask(text) {
  if (state.busy || !state.catalog) return;
  const question = String(text || '').trim();
  if (!question) return;

  state.busy = true;
  sendButton.disabled = true;
  bubble(question, 'customer');

  const decision = decide({
    text: question,
    type: 'text',
    conversation: state.conversation,
    catalog: state.catalog,
    business: state.business,
  });

  state.conversation = {
    ...state.conversation,
    fallback_streak: decision.fallbackStreak,
    last_intent: decision.intent,
  };

  showTyping();
  const delay = 550 + Math.min(question.length * 18, 700);
  window.setTimeout(() => {
    hideTyping();
    const tag = decision.escalate ? ESCALATION_LABEL[decision.escalate.reason] || '↗ تحويل للمالك' : null;
    bubble(decision.reply ? decision.reply.body : '…', 'assistant', tag);
    state.busy = false;
    sendButton.disabled = false;
    input.focus();
  }, delay);
}

function chipsFor(key) {
  if (BUSINESSES[key] && BUSINESSES[key].chips) return BUSINESSES[key].chips;
  const data = CATALOGS[key] || {};
  const products = data.products || [];
  const first = products[0] ? products[0].name : 'المنتوج';
  const second = products[1] ? products[1].name : first;
  return [
    `بشحال ${first}؟`,
    `واش كاين ${second}؟`,
    `بغيت نطلب ${first}`,
    'شحال التوصيل؟',
  ];
}

function renderChips() {
  chips.innerHTML = '';
  for (const text of chipsFor(state.key)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', () => ask(text));
    chips.appendChild(button);
  }
}

async function loadBusiness(key) {
  state.key = key;
  state.busy = true;
  chat.innerHTML = '';
  chips.innerHTML = '';

  let data;
  if (CATALOGS[key]) {
    data = CATALOGS[key];
  } else {
    const response = await fetch(BUSINESSES[key].file);
    data = await response.json();
  }
  state.business = data.business || {};
  state.catalog = createCatalog(data.products || []);
  state.conversation = {};

  nameEl.textContent = state.business.brand || 'المتجر';
  avatarEl.textContent = (state.business.brand || 'م').trim().charAt(0);

  const switcher = document.querySelector('.switcher');
  if (switcher) switcher.style.display = locked ? 'none' : '';
  const note = document.querySelector('.note');
  if (note && locked) {
    note.textContent = 'ديمو تجريبي · كاتالوغ نموذجي · الأثمنة والألوان تجريبية';
  }

  for (const button of document.querySelectorAll('.switcher button')) {
    button.classList.toggle('on', button.dataset.biz === key);
  }

  renderChips();
  state.busy = false;

  // The greeting is produced by the engine itself, not hard-coded here.
  const greeting = decide({
    text: 'سلام',
    type: 'text',
    conversation: state.conversation,
    catalog: state.catalog,
    business: state.business,
  });
  bubble(greeting.reply.body, 'assistant');
  input.focus();
}

document.querySelectorAll('.switcher button').forEach((button) => {
  button.addEventListener('click', () => loadBusiness(button.dataset.biz));
});

sendButton.addEventListener('click', () => {
  const value = input.value;
  input.value = '';
  ask(value);
});

input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    const value = input.value;
    input.value = '';
    ask(value);
  }
});

loadBusiness(initialKey).catch((error) => {
  chat.innerHTML = '';
  bubble(`ما قدرناش نحمّلو الكاتالوغ: ${error.message}`, 'assistant');
});
