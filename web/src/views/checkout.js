/* Screen "checkout". Rides: unchanged since Phase 3 step 5. Guides (Phase 4 step 7): the visitor picks one of the
   provider's services (if any) and one of the free times the provider opened; nothing is bookable without a free time
   (no invented availability). Free times and services come from the database through window.YC.freeTimes (js/cloud.js);
   create_booking checks the time and the price again on the server. */
import { LOCALE, S, V, conv, egp, esc, render, steps, t, topbar, view } from '../legacy/app.js';

const CAIRO = 'Africa/Cairo';
const mins = s => Math.round((new Date(s.ends_at) - new Date(s.starts_at)) / 60000);
const loc = () => LOCALE[S.lang] || 'en-GB';
const dayKey = d => new Intl.DateTimeFormat('en-CA', { timeZone: CAIRO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const dayTxt = d => new Intl.DateTimeFormat(loc(), { timeZone: CAIRO, weekday: 'long', day: 'numeric', month: 'long' }).format(d);
const hmTxt = d => new Intl.DateTimeFormat(loc(), { timeZone: CAIRO, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
const svName = sv => (S.lang === 'ar' && sv.title_ar) || sv.title_en;
const MAX_SHOWN = 40;

// Load services + free times once per checkout visit. null from YC means no cloud (not set up / offline build).
function loadAv(b) {
  b.av = { st: 'loading' };
  const yc = window.YC;
  const p = (yc && typeof yc.freeTimes === 'function' && navigator.onLine !== false)
    ? Promise.resolve().then(() => yc.freeTimes(b.pid)) : Promise.resolve(null);
  p.then(r => {
    if (!r) { b.av = { st: 'off' }; return; }
    const now = Date.now();
    const slots = (r.slots || []).filter(s => s && s.slot_id && new Date(s.starts_at) > now && s.places_left > 0)
      .sort((x, y) => new Date(x.starts_at) - new Date(y.starts_at));
    const services = (r.services || []).filter(x => x && x.id && x.price_egp > 0);
    b.av = { st: 'ok', slots, services };
    if (services.length && !services.some(x => x.id === b.sv)) b.sv = services[0].id;
  }, () => { b.av = { st: 'off' }; }).then(() => { if (view.name === 'checkout' && view.p === b) render(); });
}

function price(b) {
  const sv = b.av && b.av.services && b.av.services.find(x => x.id === b.sv);
  return sv ? sv.price_egp : b.lines[0][1];
}
function svMin(b) {
  const sv = b.av && b.av.services && b.av.services.find(x => x.id === b.sv);
  return sv ? sv.duration_min : 0;
}

function servicesHtml(b) {
  const list = b.av.services;
  if (!list.length) return '';
  return `<fieldset class="ck-set"><legend class="b">${t('ckSvc')}</legend>${list.map(sv => `<label class="ck-opt"><input type="radio" name="c-sv" value="${esc(sv.id)}"${sv.id === b.sv ? ' checked' : ''}><span class="ck-main" dir="auto">${esc(svName(sv))}</span><span class="ck-sub">${sv.duration_min} ${t('minutes')} · ${egp(sv.price_egp)}</span></label>`).join('')}</fieldset>`;
}

function slotsHtml(b) {
  const need = svMin(b);
  const shown = b.av.slots.slice(0, MAX_SHOWN);
  let html = '', day = '';
  for (const s of shown) {
    const st = new Date(s.starts_at), en = new Date(s.ends_at), k = dayKey(st);
    if (k !== day) { if (day) html += '</div>'; day = k; html += `<div class="ck-day"><div class="xs b muted ck-dh">${esc(dayTxt(st))}</div>`; }
    const short = need && mins(s) < need;
    html += `<label class="ck-opt${short ? ' ck-off' : ''}"><input type="radio" name="c-sl" value="${esc(s.slot_id)}" data-min="${mins(s)}"${short ? ' disabled' : ''}><span class="ck-main ltr">${hmTxt(st)}–${hmTxt(en)}</span><span class="ck-sub">${short ? t('ckShort') : t('ckLeft', { n: s.places_left })}</span></label>`;
  }
  if (day) html += '</div>';
  return `<fieldset class="ck-set"><legend class="b">${t('ckTimes')}</legend>${html}</fieldset>`;
}

function guideBody(b) {
  if (!b.av) loadAv(b);
  const av = b.av;
  if (av.st === 'loading') return `<div class="card small muted" role="status">${t('ckLoading')}</div>`;
  if (av.st === 'off') return `<div class="card stack" style="gap:10px"><div class="small" role="status">${t('ckOff')}</div><button class="btn sec" data-act="ckRetry">${t('retry')}</button></div>`;
  if (!av.slots.length) return `<div class="card stack" style="gap:6px" role="status"><div class="b">${t('ckNone')}</div><div class="small muted" style="line-height:1.5">${t('ckNoneD')}</div></div>`;
  const tot = price(b);
  return `<div class="card stack" style="gap:12px">${servicesHtml(b)}${slotsHtml(b)}<div class="row between small" style="gap:10px"><label for="c-meet">${t('meetPt')}</label><input id="c-meet" maxlength="200" placeholder="${t('meetPh')}" style="flex:1;max-width:240px;height:40px" value="${esc(S.profile.hotel || '')}"></div><hr class="s">
 <div class="row between small"><span id="ck-l1" dir="auto">${esc(b.av.services.length ? svName(b.av.services.find(x => x.id === b.sv)) : b.lines[0][0])}</span><span id="ck-p1">${egp(tot)}</span></div><div class="row between small"><span>${esc(t('feeIncl'))}</span><span>${egp(0)}</span></div><hr class="s"><div class="row between b" style="font-size:17px"><span>${t('total')}</span><span id="ck-tot">${egp(tot)}</span></div><div class="row between xs muted" id="ck-cv"${conv(tot) ? '' : ' hidden'}><span>${t('inCurrency')} (live rate)</span><span id="ck-cvv">${conv(tot) || ''}</span></div></div>
<div class="xs muted" style="line-height:1.5">${t('cancelPolicy')}</div>
 <button class="btn" data-act="pay" id="ck-pay">${t('pay')} · ${egp(tot)}</button><div class="xs muted" style="text-align:center">${t('payNote')}</div>`;
}

// Changing the service updates the price and which free times are long enough, without re-rendering (keeps focus).
function onChange(e) {
  const el = e.target;
  if (view.name !== 'checkout' || !el || el.name !== 'c-sv') return;
  const b = view.p;
  const sv = b.av?.services?.find(x => x.id === el.value);
  if (!sv) return;
  b.sv = sv.id;
  const tot = price(b), need = svMin(b);
  const set = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v; };
  set('ck-l1', svName(sv)); set('ck-p1', egp(tot)); set('ck-tot', egp(tot)); set('ck-pay', `${t('pay')} · ${egp(tot)}`);
  const cv = document.getElementById('ck-cv'); if (cv) { cv.hidden = !conv(tot); set('ck-cvv', conv(tot) || ''); }
  document.querySelectorAll('input[name="c-sl"]').forEach(r => {
    const short = need && +r.dataset.min < need; const lab = r.closest('.ck-opt');
    r.disabled = !!short; if (short) r.checked = false;
    if (lab) { lab.classList.toggle('ck-off', !!short); const sub = lab.querySelector('.ck-sub'); const s = b.av.slots.find(x => x.slot_id === r.value); if (sub && s) sub.textContent = short ? t('ckShort') : t('ckLeft', { n: s.places_left }); }
  });
}
function onClick(e) {
  const el = e.target.closest && e.target.closest('[data-act="ckRetry"]');
  if (!el || view.name !== 'checkout') return;
  view.p.av = null; render();
}

let wired = false;
export function install_checkout_1() {
  if (!wired) {
    const root = document.getElementById('app');
    wired = true;
    root.addEventListener('change', onChange);
    root.addEventListener('click', onClick);
  }
  V.checkout = () => {
    const b = view.p;
    const head = topbar(t(b.pid?'checkoutT':'status_local')) + `<main class="stack">${b.pid?steps(1):''}<div class="card row"><div class="avatar" aria-hidden="true">${esc(b.initial||'')}</div><div><div class="b">${esc(b.title)}</div><div class="small muted">${esc(b.sub)}</div></div></div>`;
    if (b.kind === 'guide') return head + `\n ${guideBody(b)}</main>`;
    const lines = b.lines; const tot = lines.reduce((s, l) => s + l[1], 0);
    return head + `
 <div class="card stack" style="gap:10px">
 ${lines.map(l=>`<div class="row between small"><span>${esc(l[0])}</span><span>${egp(l[1])}</span></div>`).join('')}<hr class="s"><div class="row between b" style="font-size:17px"><span>${t('estimate')}</span><span>${egp(tot)}</span></div>${conv(tot)?`<div class="row between xs muted"><span>${t('inCurrency')} (live rate)</span><span>${conv(tot)}</span></div>`:''}</div>
<div class="xs muted" style="line-height:1.5">${t('cancelPolicy')}</div>
 <div class="card" role="note">${t('estimateOnlyD')}</div><button class="btn" data-act="nav" data-v="home">${t('home')}</button></main>`;
  };
}
