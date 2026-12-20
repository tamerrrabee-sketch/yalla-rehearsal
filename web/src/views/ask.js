/* Screen "ask" (Phase 9): "Ask Yalla", a question box that answers only from the information already in this app.
   It is not an AI model and not a person; the screen says so. Nothing typed here leaves the phone. */
import { L, LIVE, PLACES, RATES, S, V, cityOf, egp, esc, ic, isOpen, ratesInfo, src8, fmtWhen8, t, topbar, view } from '../legacy/app.js';

// Topic words per app language (retest H8A). A word matches a whole word only ("rain" never matches "train");
// a trailing * marks a stem that may continue ("hospital*" → "hospitals"). Words with a space are phrases.
// Chinese has no spaces, so Chinese words match anywhere in the text. Topics are checked in order: emergencies first,
// and trains/metro before prices and bookings so a train question is never answered with weather, fares or a booking.
const TOPICS = [
  ['sos', { en: ['emergency', 'police', 'ambulance', 'sos', 'danger*', 'urgent', 'help me', 'stolen', 'attacked', 'robbed', 'fire'], ar: ['شرطه', 'اسعاف', 'طوارئ', 'نجده', 'خطر', 'حرامي', 'اتسرق*', 'سرق*'], fr: ['urgence*', 'police', 'ambulance', 'au secours', 'vol', 'volé*', 'danger*'], de: ['polizei', 'notfall', 'notruf', 'krankenwagen', 'hilfe', 'gestohlen', 'überfall*'], ru: ['полици*', 'скор*', 'экстрен*', 'помогите', 'украли', 'опасн*'], zh: ['报警', '警察', '救护', '紧急', '救命', '被偷', '危险'] }],
  ['care', { en: ['hospital*', 'doctor*', 'pharmac*', 'clinic*', 'medicine*', 'sick', 'ill'], ar: ['مستشفي', 'دكتور', 'طبيب', 'صيدليه', 'دواء', 'عيان*'], fr: ['hôpital', 'hopital', 'médecin*', 'medecin*', 'pharmacie*', 'malade', 'clinique*'], de: ['krankenhaus*', 'arzt', 'ärztin', 'apotheke*', 'krank', 'klinik*'], ru: ['больниц*', 'врач*', 'аптек*', 'болен', 'больна', 'клиник*'], zh: ['医院', '医生', '药', '生病', '诊所'] }],
  ['visa', { en: ['visa*', 'passport*'], ar: ['تاشيره', 'فيزا', 'جواز'], fr: ['visa*', 'passeport*'], de: ['visum', 'visa', 'reisepass*', 'pass'], ru: ['виз*', 'паспорт*'], zh: ['签证', '护照'] }],
  ['rail', { en: ['train*', 'railway*', 'rail', 'sleeper', 'ramses station'], ar: ['قطار*', 'قطر', 'سكه حديد', 'محطه رمسيس'], fr: ['train*', 'gare*', 'chemin de fer'], de: ['zug', 'züge', 'zuges', 'zugticket*', 'zugfahrt*', 'zugkarte*', 'zugverbindung*', 'bahn', 'bahnfahrt*', 'bahnticket*', 'bahnhof*', 'nachtzug*', 'schlafwagen*'], ru: ['поезд*', 'жд', 'вокзал*', 'электрич*'], zh: ['火车', '高铁', '铁路', '动车', '卧铺'] }],
  ['metro', { en: ['metro', 'subway', 'underground'], ar: ['مترو'], fr: ['métro', 'metro'], de: ['u bahn', 'metro'], ru: ['метро'], zh: ['地铁'] }],
  ['price', { en: ['taxi*', 'uber', 'careem', 'fare*', 'how much', 'price*', 'bargain*', 'haggl*', 'tip', 'tips', 'tipping'], ar: ['تاكسي', 'اوبر', 'كريم', 'سعر', 'اسعار', 'بكام', 'فصال', 'بقشيش'], fr: ['taxi*', 'prix', 'pourboire*', 'combien', 'marchand*'], de: ['taxi*', 'preis*', 'trinkgeld*', 'wie viel', 'kostet'], ru: ['такси', 'цен*', 'чаев*', 'сколько стоит', 'торг*'], zh: ['出租', '价格', '小费', '多少钱', '砍价'] }],
  ['rates', { en: ['exchange*', 'currency', 'dollar*', 'euro*', 'rate*', 'money', 'egp', 'pound*'], ar: ['صرف', 'دولار', 'يورو', 'عمله', 'فلوس', 'جنيه'], fr: ['change', 'devise*', 'taux', 'argent', 'dollar*', 'euro*'], de: ['wechsel*', 'währung*', 'kurs', 'geld', 'dollar*', 'euro*'], ru: ['курс*', 'валют*', 'доллар*', 'евро', 'деньг*', 'обмен*'], zh: ['汇率', '美元', '换钱', '欧元', '埃镑'] }],
  ['weather', { en: ['weather', 'hot', 'cold', 'temperature*', 'rain', 'rainy', 'raining', 'forecast'], ar: ['طقس', 'حر', 'برد', 'جو', 'حراره', 'مطر', 'امطار'], fr: ['météo', 'meteo', 'chaud', 'froid', 'pluie', 'température*'], de: ['wetter', 'heiß', 'heiss', 'kalt', 'regen', 'temperatur*'], ru: ['погод*', 'жарко', 'холодно', 'дожд*', 'температур*'], zh: ['天气', '下雨', '气温', '很热', '冷吗'] }],
  ['guide', { en: ['guide*', 'tour*', 'driver*', 'book', 'booking*'], ar: ['مرشد', 'جايد', 'سواق', 'حجز', 'احجز'], fr: ['guide*', 'réserv*', 'reserv*', 'chauffeur*', 'visite guidée'], de: ['führer*', 'reiseführer*', 'buchen', 'buchung*', 'fahrer*', 'tour*'], ru: ['гид*', 'водител*', 'брон*', 'экскурси*'], zh: ['导游', '司机', '预订', '订票'] }],
  ['phrases', { en: ['say', 'arabic', 'phrase*', 'translat*'], ar: ['اقول', 'عباره', 'ترجم*'], fr: ['dire', 'phrase*', 'arabe', 'tradui*'], de: ['sagen', 'arabisch', 'übersetz*', 'satz'], ru: ['сказать', 'фраз*', 'арабск*', 'перев*'], zh: ['怎么说', '阿拉伯语', '翻译'] }],
  ['plan', { en: ['plan', 'plans', 'itinerar*', 'day trip', 'what to do', 'schedule'], ar: ['خطه', 'برنامج', 'اعمل ايه'], fr: ['itinéraire*', 'itineraire*', 'programme', 'que faire'], de: ['reiseplan*', 'plan', 'planen', 'was tun', 'tagesausflug*'], ru: ['маршрут*', 'план*', 'что делать'], zh: ['行程', '计划', '攻略'] }],
];
// Greetings and thanks (all six languages, whatever the app language): a greeting alone gets a friendly start,
// a greeting before a question is dropped and the question is answered.
const GREET = ['hi', 'hello', 'hey', 'hiya', 'howdy', 'yo', 'greetings', 'good morning', 'good afternoon', 'good evening', 'good day',
  'مرحبا', 'اهلا', 'اهلا وسهلا', 'اهلين', 'سلام', 'سلام عليكم', 'هاي', 'هلا', 'صباح خير', 'مساء خير', 'صباح نور',
  'bonjour', 'bonsoir', 'salut', 'coucou', 'allo', 'hallo', 'guten tag', 'guten morgen', 'guten abend', 'servus', 'moin', 'grüß gott',
  'привет', 'здравствуйте', 'здравствуй', 'добрый день', 'доброе утро', 'добрый вечер', 'хай', 'приветствую'];
const GREET_ZH = ['大家好', '你们好', '您好', '你好', '哈喽', '早上好', '下午好', '晚上好', '嗨'];
const THANKS = ['thanks', 'thank you', 'thank u', 'thx', 'cheers', 'شكرا', 'متشكر', 'merci', 'merci beaucoup', 'danke', 'danke schön', 'vielen dank', 'спасибо', 'благодарю'];
const THANKS_ZH = ['谢谢', '多谢', '感谢'];
const FILLER = ['there', 'yalla', 'ask', 'all', 'everyone', 'friend', 'again', 'so', 'much', 'very', 'please', 'يلا', 'يا', 'tout', 'le', 'monde', 'zusammen', 'всем', 'ялла'];
const norm = s => String(s || '').toLowerCase().normalize('NFKC').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/(^|\s)ال(?=\S{3})/g, '$1');
const HAN = /\p{Script=Han}/u;
const tokens = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
// Arabic attaches و ف ب ل (and then ال) to the next word: "بالقطار" is also read as "قطار".
const variants = w => {
  const v = [w]; let x = w;
  for (let i = 0; i < 2 && /^[وفبلك]\S{3,}/.test(x); i++) { x = x.slice(1); v.push(x); }
  if (/^ال\S{3,}/.test(x)) v.push(x.slice(2));
  return v;
};
function hits(q, words) {
  const raw = norm(q), toks = tokens(q), line = ' ' + toks.map(w => variants(w).join(' ')).join(' ') + ' ';
  const seq = ' ' + toks.join(' ') + ' ';
  return words.some(w0 => {
    if (HAN.test(w0)) return raw.includes(w0);
    const stem = w0.endsWith('*'), w = tokens(stem ? w0.slice(0, -1) : w0).join(' ');
    if (!w) return false;
    const hay = w.includes(' ') ? seq : line;
    return stem ? hay.includes(' ' + w) : hay.includes(' ' + w + ' ');
  });
}
// Which languages' topic words to use: English, the app language, and any language whose script the text is in.
function langs(q) {
  const l = new Set(['en', S.lang || 'en']);
  if (/\p{Script=Arabic}/u.test(q)) l.add('ar');
  if (/\p{Script=Cyrillic}/u.test(q)) l.add('ru');
  if (HAN.test(q)) l.add('zh');
  return [...l];
}
// Emergency words count in every language, whatever the app language: safety never depends on a setting.
const ALL = ['en', 'ar', 'fr', 'de', 'ru', 'zh'];
const topicOf = q => { const ls = langs(q); return (TOPICS.find(([k, by]) => (k === 'sos' ? ALL : ls).some(l => by[l] && hits(q, by[l]))) || [])[0]; };
// Strip greetings/thanks/filler from the front. Returns { kind: 'greet'|'thanks'|null, rest }.
function social(q) {
  let toks = tokens(q), kind = null;
  const phrases = [...GREET.map(p => ['greet', tokens(p)]), ...THANKS.map(p => ['thanks', tokens(p)])].sort((a, b) => b[1].length - a[1].length);
  for (let guard = 0; guard < 12 && toks.length; guard++) {
    const m = phrases.find(([, p]) => p.length && p.every((w, i) => toks[i] === w));
    if (m) { kind = kind || m[0]; toks = toks.slice(m[1].length); continue; }
    if (kind && FILLER.includes(toks[0])) { toks = toks.slice(1); continue; }
    const zh = HAN.test(toks[0]) && [...GREET_ZH.map(p => ['greet', p]), ...THANKS_ZH.map(p => ['thanks', p])].find(([, p]) => toks[0].startsWith(p));
    if (zh) { kind = kind || zh[0]; const r = toks[0].slice(zh[1].length).replace(/^[啊呀吧呢哈喽亚拉]+/u, ''); toks = r ? [r, ...toks.slice(1)] : toks.slice(1); continue; }
    break;
  }
  return { kind, rest: toks.join(' ') };
}
function findPlaces(q) {
  const n = norm(q), words = n.split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 3);
  const score = k => {
    const p = PLACES[k], names = [p.en, p.ar, L(p)].map(norm);
    if (names.some(x => x && n.includes(x))) return 100;
    return words.filter(w => names.some(x => x.includes(w))).length;
  };
  return Object.keys(PLACES).map(k => [k, score(k)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
}
const gmaps = k => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(PLACES[k].en + ', Egypt');

function placeAnswer(k) {
  const p = PLACES[k], o = isOpen(k);
  return `<div class="ask8c"><div class="b">${esc(L(p))}</div><div class="xs muted">${esc(L(p.area))} · ${t('city_' + cityOf(k))}</div>
   <ul class="ask8f">${o != null ? `<li>${ic('clock', 'currentColor', 14)}<span>${t(o ? 'openNow' : 'closedNow')}${p.hours ? ` · <span class="ltr">${esc(p.hours)}</span>` : ''}</span></li>` : (p.hours ? `<li>${ic('clock', 'currentColor', 14)}<span class="ltr">${esc(p.hours)}</span></li>` : '')}
   ${p.entry ? `<li>${ic('ticket', 'currentColor', 14)}<span class="ltr">${egp(p.entry)}</span></li>` : ''}</ul>
   ${src8('guide', esc(t('src8Hours')))}
   <div class="ask8a"><button class="pill" data-act="place" data-id="${k}">${t('ask8Open')}</button><button class="pill" data-act="addAct" data-id="${k}">${ic('plus', 'currentColor', 14)} ${t('ask8Add')}</button><a class="pill" href="${gmaps(k)}" target="_blank" rel="noopener">${ic('star', 'currentColor', 14)} ${t('gmShort')}</a></div></div>`;
}
const goBtn = (v, label) => `<button class="pill" data-act="go" data-v="${v}">${label}</button>`;

const who = () => `<div class="xs muted ask9who">${t('ask9Who')}</div>`;   // every reply says it is the app guide, not staff
const staffLine = () => `<p class="xs muted">${t('ask9Staff')}</p><div class="ask8a">${goBtn('team', t('tc8T'))}</div>`;

function answer(q) {
  const so = social(q);
  if (so.kind && !so.rest) return who() + (so.kind === 'greet'
    ? `<p>${t('ask9Hi')}</p><div class="ask8a">${goBtn('explore', t('ask9Places'))}${goBtn('transit', t('ask9Move'))}${goBtn('planner', t('h8Plan'))}${goBtn('rates', t('ask8Rates'))}</div>${staffLine()}`
    : `<p>${t('ask9Thx')}</p>`);
  return who() + answerTopic(so.kind ? so.rest : q);
}
function answerTopic(q) {
  const topic = topicOf(q);
  if (topic === 'sos') return `<p>${t('ask8Sos')}</p><div class="ask8a"><a class="pill sos8" href="tel:122">${ic('phone', 'currentColor', 14)} 122</a><a class="pill sos8" href="tel:123">${ic('phone', 'currentColor', 14)} 123</a><a class="pill sos8" href="tel:126">${ic('phone', 'currentColor', 14)} 126</a>${goBtn('help', t('helpT'))}</div>`;
  const places = findPlaces(q);
  if (places.length && topic !== 'rates' && topic !== 'visa' && topic !== 'rail') return `<p>${t(places.length > 1 ? 'ask8Places' : 'ask8Place')}</p>` + places.map(placeAnswer).join('');
  switch (topic) {
    case 'care': return `<p>${t('ask8Care')}</p><div class="ask8a">${goBtn('care', t('qa_care'))}${goBtn('nearby', t('ask8Near'))}${goBtn('team', t('tc8T'))}</div>`;
    case 'visa': return `<p>${t('ask8Visa')}</p><div class="ask8a">${goBtn('visa', t('qa_visa'))}</div>`;
    case 'price': return `<p>${t('ask8Price')}</p><div class="ask8a">${goBtn('price', t('qa_price'))}${goBtn('bargain', t('ask8Bargain'))}</div>`;
    case 'rates': {
      const ri = ratesInfo(), u = RATES.USD ? (1 / RATES.USD).toFixed(2) : null, e = RATES.EUR ? (1 / RATES.EUR).toFixed(2) : null;
      return `<p>${u ? `<b class="ltr">1 USD = ${u} EGP</b>${e ? ` · <b class="ltr">1 EUR = ${e} EGP</b>` : ''}` : ''}</p>${ri.kind === 'off' ? src8('off', esc(t('src8FxOff'))) : src8(ri.kind, esc(t(ri.kind === 'stale' ? 'src8FxStale' : 'src8Fx', { t: fmtWhen8(ri.pub) })))}<div class="ask8a">${goBtn('rates', t('ask8Rates'))}</div>`;
    }
    case 'weather': return LIVE.temp != null ? `<p>${t('ask8Wx', { c: LIVE.temp, a: LIVE.min ?? '–', b: LIVE.max ?? '–' })}</p>${src8('live', 'Open-Meteo')}` : `<p>${t('src8WxOff')}</p>`;
    case 'guide': return `<p>${t('g8Note')}</p><div class="ask8a">${goBtn('guides', t('findGuide'))}</div>`;
    case 'phrases': return `<p>${t('ask8Phr')}</p><div class="ask8a">${goBtn('phrases', t('ask8PhrBtn'))}</div>`;
    case 'plan': return `<p>${t('ask8Plan')}</p><div class="ask8a">${goBtn('planner', t('h8Plan'))}${goBtn('plans', t('ask8Ready'))}</div>`;
    case 'metro': return `<p>${t('ask8Metro')}</p><div class="ask8a">${goBtn('metro', t('ask8MetroBtn'))}</div>`;
    // No train booking and no train fares in this app: say so and point to the station / official railway, as the Airport and intercity screen does
    case 'rail': return `<p>${t('ask9Train')}</p>${src8('guide', esc(t('gaT')))}<div class="ask8a">${goBtn('transit', t('gaT'))}${goBtn('metro', t('ask8MetroBtn'))}</div>`;
  }
  return `<p>${t('ask8None')}</p><div class="ask8a"><button class="pill" data-act="x8Find" data-q="${esc(q)}">${ic('search', 'currentColor', 14)} ${t('ask8Search')}</button>${goBtn('team', t('tc8T'))}</div>`;
}

const CHIPS = ['ask8Q1', 'ask8Q2', 'ask8Q3', 'ask8Q4', 'ask8Q5'];
const entryHtml = m => `<div class="ask8m ${m.me ? 'me' : 'bot'}">${m.me ? esc(m.q) : m.html}</div>`;
const emptyHtml = () => `<div class="ask8empty"><div class="b">${t('ask8Try')}</div><div class="ask8a">${CHIPS.map(k => `<button class="pill" data-act="x8Ask" data-q="${esc(t(k))}">${t(k)}</button>`).join('')}</div></div>`;

export function install_ask_1() {
  V.ask = () => {
    const msgs = view.p.msgs || (view.p.msgs = []);
    return topbar(t('ask8T')) + `<main class="stack ask8">
     <p class="note8" role="note">${ic('chat', 'currentColor', 20)}<span>${t('ask8D')}</span></p>
     <div class="ask8log" role="log" aria-live="polite" aria-label="${t('ask8T')}">${msgs.length ? msgs.map(entryHtml).join('') : emptyHtml()}</div>
     <form class="ask8f8" id="ask8-form" role="search"><label class="sr8" for="ask8-q">${t('ask8T')}</label><input id="ask8-q" type="text" autocomplete="off" maxlength="160" placeholder="${t('ask8Ph')}"><button type="submit" class="btn" aria-label="${t('ask8Send')}">${ic('up', 'currentColor', 20)}</button></form></main>`;
  };
  const ask = q => {
    q = String(q || '').trim().slice(0, 160); if (!q) return;
    const msgs = view.p.msgs || (view.p.msgs = []);
    const added = [{ me: 1, q }, { html: answer(q) }];
    msgs.push(...added); if (msgs.length > 40) msgs.splice(0, msgs.length - 40);
    // Add only the new question and reply to the live log; the rest of the screen (header photo, logo, form) stays as it
    // is, and earlier messages are not re-announced. The oldest entries leave the log as the 40-entry cap is reached.
    const log = view.name === 'ask' && document.querySelector('.ask8log');
    if (log) {
      const empty = log.querySelector('.ask8empty'); if (empty) empty.remove();
      log.insertAdjacentHTML('beforeend', added.map(entryHtml).join(''));
      while (log.children.length > msgs.length) log.firstElementChild.remove();
    } else if (window.YallaApp.render) window.YallaApp.render();
    requestAnimationFrame(() => { const l = document.querySelector('.ask8log'); if (l && l.lastElementChild) l.lastElementChild.scrollIntoView({ block: 'nearest' }); const i = document.getElementById('ask8-q'); if (i) i.focus(); });
  };
  document.addEventListener('submit', e => { if (e.target && e.target.id === 'ask8-form') { e.preventDefault(); const i = document.getElementById('ask8-q'); const q = i ? i.value : ''; if (i) i.value = ''; ask(q); } });
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    if (el.dataset.act === 'x8Ask') ask(el.dataset.q);
    else if (el.dataset.act === 'x8Find') window.YallaApp.go('explore', { q: el.dataset.q });
  });
}
export const _askAnswer = answer; // for unit tests
export const _askTopic = topicOf;
