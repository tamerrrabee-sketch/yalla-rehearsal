/* Screen "tools" — Travel Tools redesign (review branch, 18 Dec 2026).
   Compact header, tool-only search, four quick-start shortcuts, pinned and recent tools, then every existing tool in
   expandable categories. The tool list is still built by the same group functions as before (base groups +
   toolsMore() + toolsV6()), so every tool that existed stays reachable and new tools added there appear automatically. */
import { S, SEARCH_TOOLS, V, esc, ic, loadSun, save, sunCard, t, todayCard2, toolsMore, toolsV6, topbar, view } from '../legacy/app.js';

// Extra search words, so a visitor finds a tool by what they want rather than its exact name.
// English and Arabic words are always searched; the title in the current language is searched too.
const KW = {
  arrival: 'airport arrival arrive arriving landing flight sim esim visa pickup مطار المطار وصول الوصول شريحة',
  move: 'getting around get around transport taxi uber ride car bus metro التنقل تنقل مواصلات المواصلات تاكسي توصيلة',
  metro: 'metro subway underground train transport مترو',
  transit: 'airport flight plane train bus intercity transport طيران قطار أتوبيس',
  cash: 'currency money cash notes coins count عملة فلوس نقود',
  rates: 'currency exchange rate convert converter dollar euro pound egp عملة صرف تحويل دولار',
  split: 'money bill split share فاتورة', budget: 'money spend spending budget ميزانية مصاريف',
  bargain: 'haggle bargain price money market فصال', 'g:mn': 'money atm card cash tips فلوس',
  'g:tp': 'tip tipping baksheesh money بقشيش', shopping: 'shopping market souvenirs prices تسوق',
  phrases: 'arabic phrases language words speak translate عربي كلمات عبارات', quiz: 'arabic practice learn language',
  numbers: 'arabic numbers digits language أرقام', signs: 'arabic signs read language لافتات', days: 'arabic days months language',
  'g:bp': 'arabic bazaar phrases market', 'g:tx': 'arabic taxi phrases', bigtext: 'show big text driver',
  saferide: 'safety safe ride taxi check-in أمان', fakecall: 'safety fake call', embassy: 'embassy consulate passport سفارة',
  excards: 'emergency cards arabic help', alarm: 'alarm light torch flashlight emergency', ecard: 'emergency card print',
  'g:sc': 'scams touts safety نصب', 'g:lp': 'lost passport stolen police', nearby: 'nearby pharmacy atm hospital toilet صيدلية',
  meds: 'medicine pills reminder health دواء', water: 'water drink reminder health', 'g:hl': 'health water food sick',
  qibla: 'qibla prayer direction mecca قبلة صلاة', holidays: 'holiday holidays eid closed عيد إجازة', ramadan: 'ramadan eid fasting رمضان',
  timeconv: 'time zone convert clock', timer: 'timer countdown', units: 'units convert temperature size',
  packing: 'packing pack luggage list شنطة', before: 'before you go checklist visa prepare', plans: 'itinerary route ready plans',
  ask: 'ask question help answers', passport: 'stamps passport visited badges', journal: 'journal diary notes',
  hotelloc: 'hotel address location taxi', distance: 'distance km how far', favs: 'saved favourites places',
  pins: 'pins pinned home shortcuts', whatsnew: 'new updates changes', search: 'search find'
};
const ORDER = ['grpSafe', 'grpGo', 'grpMoney', 'grpLang', 'grpPlan', 'grpMine', 'tripsT', 'grpHealth', 'grpGuides', 'grpCulture', 'grpUtil', 'grpMe'];
const QUICK = [['arrival', 'plane', 'tl9Arr'], ['move', 'car', 'tl9Move'], ['rates', 'tag', 'tl9Cur'], ['phrases', 'chat', 'tl9Phr']];
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

// Same groups and buttons as the previous Travel Tools screen, read back from their HTML.
function legacyGroups() {
  const g = (title, items) => `<div class="sec-title">${title}</div><div class="tgrid">${items.map(([v, i, k]) => `<button class="qa" data-act="go" data-v="${v}">${ic(i, '#0E6E6B')}${t(k)}</button>`).join('')}</div>`;
  const html = g(t('grpSafe'), [['saferide', 'shield', 'srT'], ['fakecall', 'phone', 'fcT'], ['embassy', 'flag', 'ebT']])
    + g(t('grpPlan'), [['ask', 'chat', 'ask8T'], ['plans', 'list', 'plT'], ['before', 'cal', 'bgT'], ['packing', 'doc', 'pkT'], ['ramadan', 'moon', 'rmT']])
    + g(t('grpGo'), [['metro', 'map', 'mtT'], ['transit', 'plane', 'gaT'], ['shopping', 'tag', 'shT']])
    + g(t('grpMine'), [['passport', 'flag', 'ppT'], ['journal', 'chat', 'jnT'], ['meds', 'heart', 'mdT']])
    + toolsMore() + toolsV6();
  const box = document.createElement('div'); box.innerHTML = html;
  // Each category gets a stable id (its text key, e.g. grpMoney) so saved open/closed state survives a language change.
  const idOf = title => ORDER.find(k => t(k) === title) || 'cat-' + norm(title).replace(/[^a-z0-9\u0600-\u06ff]+/g, '-');
  const cats = new Map(); let id = '', title = '';
  for (const el of box.children) {
    if (el.classList.contains('sec-title')) { title = el.textContent.replace(/\s*\++\s*$/, '').trim(); id = idOf(title); continue; }
    if (!el.classList.contains('tgrid')) continue;
    if (!cats.has(id)) cats.set(id, { title, buttons: [] });
    for (const b of el.querySelectorAll('button')) cats.get(id).buttons.push(b);
  }
  const rank = id => { const i = ORDER.indexOf(id); return i < 0 ? 99 : i; };
  return [...cats.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).map(([id, c]) => [id, c.title, c.buttons]);
}
const keyOf = b => (b.dataset.v === 'g' ? 'g:' + (b.dataset.id || '') : b.dataset.v || b.dataset.act || '');
function tagButton(b) {
  const k = keyOf(b);
  b.setAttribute('data-k', norm(b.textContent + ' ' + (KW[k] || '') + ' ' + k.replace(/^g:/, '')));
  return b.outerHTML;
}
function chip(key, index) {
  const b = index.get(key);
  if (b && b.dataset.v) return `<button class="tl9c" data-act="go" data-v="${esc(b.dataset.v)}"${b.dataset.id ? ` data-id="${esc(b.dataset.id)}"` : ''}>${b.querySelector('svg') ? b.querySelector('svg').outerHTML : ''}<span>${esc(b.textContent.trim())}</span></button>`;
  const s = SEARCH_TOOLS.find(x => x[0] === key);
  return s ? `<button class="tl9c" data-act="go" data-v="${esc(s[0])}">${ic('bulb', 'currentColor', 18)}<span>${t(s[1])}</span></button>` : '';
}

export function install_tools_1() {
  V.tools = () => {
    // A re-render can arrive while the visitor is typing (Cairo time, weather and sunrise data load in the background):
    // keep what they typed, the caret and the keyboard focus.
    const a = document.activeElement, keep = a && a.id === 'tl9-q' ? [a.value, a.selectionStart, a.selectionEnd] : null;
    if (keep) view.p.q = keep[0];
    loadSun();
    const cats = legacyGroups(), index = new Map();
    cats.forEach(([, , bs]) => bs.forEach(b => { const k = keyOf(b); if (!index.has(k)) index.set(k, b); }));
    const open = Array.isArray(S.tl9Cats) ? S.tl9Cats : [];
    const total = cats.reduce((n, [, , bs]) => n + bs.length, 0);
    const pins = (S.pins || []).map(k => chip(k, index)).filter(Boolean);
    const recent = (S.recentTools || []).slice(0, 4).map(k => chip(k, index)).filter(Boolean);
    const q = String(view.p.q || '');
    if (q || keep) Promise.resolve().then(() => {   // runs right after render() puts the new screen in place
      const i = document.getElementById('tl9-q'); if (!i) return;
      if (keep) { i.focus({ preventScroll: true }); try { i.setSelectionRange(keep[1], keep[2]); } catch (_) {} }
      if (i.value) applyFilter();
    });
    return topbar(t('toolsT')) + `<main class="stack tl9">
<div class="tl9s" role="search"><label for="tl9-q" class="sr-only">${t('tl9Search')}</label>${ic('search', 'currentColor', 20)}<input id="tl9-q" type="search" autocomplete="off" placeholder="${t('tl9SearchPh')}" value="${esc(q)}" aria-describedby="tl9-st"></div>
<p id="tl9-st" class="tl9st" role="status" aria-live="polite"></p>
<div class="tl9none" hidden><p></p><button class="btn sec sm" data-act="go" data-v="search">${t('tl9Places')}</button></div>
<section class="tl9top" aria-label="${t('tl9Quick')}">
 <div class="tl9q">${QUICK.map(([v, i, k]) => `<button class="tl9qb" data-act="go" data-v="${v}"${index.has(v) ? '' : ' data-only-here="1"'} data-k="${esc(norm(t(k) + ' ' + (KW[v] || '')))}">${ic(i, 'currentColor', 22)}<span>${t(k)}</span></button>`).join('')}</div>
 <button class="tl9help" data-act="nav" data-v="help">${ic('phone', 'currentColor', 18)}<span>${t('tl9Help')}</span></button>
 <div class="tl9row"><div class="tl9h"><h2>${t('tl9Pinned')}</h2><button class="linkbtn" data-act="go" data-v="pins">${t('tl9PinEdit')}</button></div>${pins.length ? `<div class="tl9chips">${pins.join('')}</div>` : `<p class="small muted">${t('tl9PinHint')}</p>`}</div>
 ${recent.length ? `<div class="tl9row"><div class="tl9h"><h2>${t('tl9Recent')}</h2></div><div class="tl9chips">${recent.join('')}</div></div>` : ''}
</section>
<div class="tl9h tl9allh"><h2>${t('tl9All')}</h2><span class="small muted">${t('tl9Count', { n: total })}</span></div>
<div class="tl9cats">${cats.map(([id, title, bs]) => `<details class="tl9d" data-cat="${esc(id)}"${open.includes(id) ? ' open' : ''}><summary><span>${esc(title)}</span><span class="tl9n">${bs.length}</span></summary><div class="tgrid">${bs.map(tagButton).join('')}</div></details>`).join('')}</div>
<section class="tl9today" aria-label="${t('tl9Today')}">${todayCard2()}${sunCard()}</section>
</main>`;
  };
}

// Tool-only search: filters the buttons already on the screen (no network, works offline).
function applyFilter() {
  const inp = document.getElementById('tl9-q'); if (!inp) return;
  const main = inp.closest('main'), q = norm(inp.value.trim()), words = q.split(/\s+/).filter(Boolean);
  view.p.q = inp.value;
  const hit = el => words.every(w => (el.dataset.k || '').includes(w));
  let n = 0;
  main.classList.toggle('tl9on', !!q);
  // Airport arrival and Getting around live only in the quick-start row, so they are searched there.
  let quick = 0;
  main.querySelectorAll('.tl9qb[data-only-here]').forEach(b => { const ok = !!q && hit(b); b.classList.toggle('tl9hit', ok); if (ok) quick++; });
  const row = main.querySelector('.tl9q'); if (row) row.toggleAttribute('data-hit', quick > 0);
  n += quick;
  main.querySelectorAll('.tl9d').forEach(d => {
    let c = 0;
    d.querySelectorAll('.tgrid>button').forEach(b => { const ok = !q || hit(b); b.hidden = !ok; if (ok) c++; });
    d.hidden = !!q && !c; if (q && c) d.open = true; if (!q) d.open = (S.tl9Cats || []).includes(d.dataset.cat);
    n += q ? c : 0;
  });
  const st = document.getElementById('tl9-st'), none = main.querySelector('.tl9none');
  st.textContent = q ? t('tl9Found', { n }) : '';
  none.hidden = !(q && !n);
  if (q && !n) none.querySelector('p').textContent = t('tl9None', { q: inp.value.trim() });
}
if (typeof document !== 'undefined' && !document.__tl9) {
  document.__tl9 = 1;
  document.addEventListener('input', e => { if (e.target && e.target.id === 'tl9-q') applyFilter(); });
  // Remember which categories the visitor keeps open (saved on the phone with the rest of the settings).
  document.addEventListener('toggle', e => {
    const d = e.target; if (!d || !d.classList || !d.classList.contains('tl9d')) return;
    const main = d.closest('main'); if (main && main.classList.contains('tl9on')) return;
    const set = new Set(Array.isArray(S.tl9Cats) ? S.tl9Cats : []);
    d.open ? set.add(d.dataset.cat) : set.delete(d.dataset.cat);
    S.tl9Cats = [...set]; save();
  }, true);

}
