// Provider app (provider.html): requests, services & prices, free times, documents; applying as a new provider. 6 languages.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { LANGS, LANG_NAMES, LOCALES, TZ, makeT, cairoParts, addDays, slotRange, takenBySlot, errKey,
  APP_KINDS, DOC_KINDS, checkDoc, docPath, checkApplication, docErrKey } from './provider-lib.js';

const cfg = window.YALLA_CONFIG || {};
const sb = cfg.supabaseUrl ? createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, storageKey: 'yalla-provider-auth' } }) : null;
const root = document.getElementById('root');
const store = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };
let L = LANGS.includes(store.get('yalla-prov-lang')) ? store.get('yalla-prov-lang') : 'ar';
let t = makeT(L);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n || 0).toLocaleString(LOCALES[L]);
const when = d => { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? esc(d) : x.toLocaleString(LOCALES[L], { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
const dayName = iso => new Date(iso).toLocaleDateString(LOCALES[L], { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
const hm = iso => new Date(iso).toLocaleTimeString(LOCALES[L], { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const egp = n => (L === 'ar' ? 'ج.م ' : 'EGP ') + num(n);
const toast = m => { const x = document.createElement('div'); x.className = 'toast'; x.setAttribute('role', 'status'); x.textContent = m; document.body.appendChild(x); setTimeout(() => x.remove(), 3200); };
let ME = null, UID = null, APP = null, DOCS = [], BK = [], SV = [], SL = [], sect = 'req', tab = 'new', ch = null, editSvc = null, editSlot = null;

const langSel = document.getElementById('lang');
langSel.innerHTML = LANGS.map(k => `<option value="${k}" lang="${k}">${LANG_NAMES[k]}</option>`).join('');
function setLang() {
  t = makeT(L);
  document.documentElement.lang = L; document.documentElement.dir = L === 'ar' ? 'rtl' : 'ltr';
  langSel.value = L; langSel.setAttribute('aria-label', t('langL'));
  document.getElementById('ttl').textContent = t('ttl'); document.getElementById('out').textContent = t('out');
}
langSel.onchange = () => { L = langSel.value; store.set('yalla-prov-lang', L); setLang(); ME ? render() : UID ? renderApplicant() : login(); };

function captcha() {
  if (!cfg.turnstileSiteKey) return Promise.resolve(undefined);
  return new Promise(res => {
    const go = () => { const box = document.getElementById('cf'); if (!box) return res(undefined); window.turnstile.render(box, { sitekey: cfg.turnstileSiteKey, appearance: 'interaction-only', callback: res, 'error-callback': () => res(undefined) }); };
    if (window.turnstile) return go();
    const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.onload = go; s.onerror = () => res(undefined); document.head.appendChild(s);
  });
}

function login(msg = '') {
  ME = null; UID = null; APP = null; DOCS = []; document.getElementById('out').hidden = true;
  root.innerHTML = `<div class="card" style="margin-top:30px"><h2 style="margin:0 0 6px">${t('signIn')}</h2><div class="muted small">${t('signD')}</div>
  <label>${t('email')}<input id="em" type="email" dir="ltr" autocomplete="username"></label><label>${t('pw')}<input id="pw" type="password" dir="ltr" autocomplete="current-password"></label>
  <div id="cf" style="margin-top:12px"></div><button class="btn" id="go" style="width:100%;margin-top:14px">${t('signIn')}</button>
  <button class="btn sec sm" id="fg" style="margin-top:10px">${t('forgot')}</button><div class="msg" role="alert">${esc(msg)}</div><p class="xs muted">${t('newAcc')}</p></div>`;
  document.getElementById('go').onclick = async () => {
    const b = document.getElementById('go'); b.disabled = true; b.textContent = t('checking');
    const captchaToken = await captcha();
    const { error } = await sb.auth.signInWithPassword({ email: document.getElementById('em').value.trim(), password: document.getElementById('pw').value, options: { captchaToken } });
    if (error) return login(error.message);
    start();
  };
  document.getElementById('fg').onclick = async () => {
    const em = document.getElementById('em').value.trim(); if (!em) { document.getElementById('em').focus(); return; }
    const captchaToken = await captcha();
    await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, ''), captchaToken }).catch(() => {});
    login(t('resetSent'));
  };
}

// H5: each list remembers when it last loaded. A failed read keeps the rows already shown; a list that never
// loaded shows an error, never "nothing here"; a refused read (expired sign-in, no access) says so.
const LS = { ok: {}, fail: {}, denied: {}, pending: {} };   // pending: being read now (retest H5)
const isDenied = e => !!e && (['42501', 'PGRST301', 'PGRST302'].includes(e.code) || [401, 403].includes(e.status) || /jwt|permission denied|not authori[sz]ed/i.test(e.message || ''));
const settle = p => Promise.resolve(p).then(r => r || { data: null, error: { message: 'no answer' } }, e => ({ data: null, error: { message: String((e && e.message) || e || 'network') } }));
function took(key, r, okShape) {
  delete LS.pending[key];
  if (r && !r.error && okShape(r.data)) { LS.ok[key] = Date.now(); delete LS.fail[key]; delete LS.denied[key]; return true; }
  LS.fail[key] = 1; if (isDenied(r && r.error)) LS.denied[key] = 1; else delete LS.denied[key]; return false;
}
const arr = d => Array.isArray(d);
async function loadBookings() {
  LS.pending.bk = 1;
  const r = await settle(sb.from('bookings').select('id,title,subtitle,scheduled_for,total_egp,status,visitor_name,meeting_point,provider_note,created_at,accepted_at,completed_at,slot_id').order('created_at', { ascending: false }).limit(300));
  if (took('bk', r, arr)) BK = r.data;
}
async function loadServices() {
  LS.pending.sv = 1;
  const r = await settle(sb.from('provider_services').select('id,title_en,title_ar,duration_min,price_egp,active,sort').eq('provider_id', ME.id).order('sort').order('created_at'));
  if (took('sv', r, arr)) SV = r.data;
}
async function loadSlots() {
  LS.pending.sl = 1;
  const r = await settle(sb.from('availability_slots').select('id,starts_at,ends_at,capacity,open').eq('provider_id', ME.id).gte('ends_at', new Date().toISOString()).order('starts_at').limit(500));
  if (took('sl', r, arr)) SL = r.data;
}
async function loadDocs() {
  LS.pending.app = 1; LS.pending.docs = 1;
  const [a, d] = await Promise.all([settle(sb.rpc('my_provider_application')),
    settle(sb.from('provider_documents').select('id,kind,status,review_note,file_name,created_at').order('created_at', { ascending: false }).limit(100))]);
  if (took('app', a, () => true)) APP = a.data || null;   // null = no application (an answer, not a failure)
  if (took('docs', d, arr)) DOCS = d.data;
}
const hhmm = ms => new Date(ms).toLocaleTimeString(LOCALES[L], { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
// The list, its stale note, or an honest "not loaded" in place of an empty state.
function listOr(key, has, body, emptyKey) {
  const retry = `<button class="btn sec sm" data-reload="1" style="margin-top:8px">${t('ldRetry')}</button>`;
  if (LS.pending[key] && !LS.ok[key]) return `<div class="empty" role="status" aria-busy="true">${t('ldLoading')}</div>`;
  if (LS.fail[key] && !LS.ok[key]) return `<div class="empty" role="alert">${LS.denied[key] ? t('ldDenied') : t('ldFail')}<br>${retry}</div>`;
  const refreshing = LS.pending[key] ? `<p class="xs muted" role="status" style="margin:0 0 8px">${t('ldRefreshing')}</p>` : '';
  const stale = LS.fail[key] ? `<p class="xs" role="status" style="margin:0 0 8px">${LS.denied[key] ? t('ldDenied') : t('ldStale', { t: hhmm(LS.ok[key]) })} ${retry}</p>` : '';
  return refreshing + stale + (has ? body : `<div class="empty">${t(emptyKey)}</div>`);
}
function whoUnknown() {
  root.innerHTML = `<div class="card" role="alert" style="margin-top:30px"><h2 style="margin:0 0 6px">${t('ldWho')}</h2><p class="small muted">${t('ldWhoD')}</p>
  ${LS.denied.who || LS.denied.app ? `<p class="small">${t('ldDenied')}</p>` : ''}<button class="btn" id="who-retry" style="width:100%;margin-top:10px">${t('ldRetry')}</button></div>`;
  document.getElementById('who-retry').onclick = () => start();
}
// retest H5: each list commits and redraws as soon as it answers (a slow list never holds the others back)
const load = () => Promise.all([loadBookings, loadServices, loadSlots, loadDocs].map(f => f().then(() => { if (ME && !busy()) render(); })));

async function start() {
  const { data } = await sb.auth.getSession();
  const u = data.session && data.session.user;
  if (!u || u.is_anonymous) return login();
  const out = document.getElementById('out'); out.hidden = false; out.onclick = async () => { await sb.auth.signOut(); if (ch) sb.removeChannel(ch); ch = null; login(); };
  UID = u.id;
  // H5: an unanswered lookup is not "not a provider": no application form until it is answered
  const who = await settle(sb.rpc('my_provider'));
  if (!took('who', who, arr)) return whoUnknown();
  ME = who.data[0] || null;
  if (!ME) { await loadDocs(); renderApplicant(); return; }
  render();   // Loading states first
  await load(); render();
  ch = sb.channel('prov-' + ME.id).on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: 'provider_id=eq.' + ME.id }, async p => {
    if (p.eventType === 'INSERT') { toast(t('st_confirmed')); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (_) {} }
    await loadBookings(); if (!busy()) render();
  }).subscribe();
  setInterval(async () => { if (!document.hidden && !busy()) { await load(); render(); } }, 60000);
}
// Do not redraw while the provider is typing in a form.
const busy = () => root.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && (!!(editSvc || editSlot) || sect === 'docs');

const groups = { new: b => b.status === 'confirmed', up: b => b.status === 'accepted', now: b => b.status === 'started', done: b => ['completed', 'declined', 'cancelled', 'reported'].includes(b.status) };
function card(b) {
  const acts = b.status === 'confirmed' ? `<label>${t('note')}<input id="n-${b.id}" maxlength="300" placeholder="${esc(t('notePh'))}"></label><div class="row" style="margin-top:10px"><button class="btn ok" style="flex:1" data-a="accepted" data-id="${b.id}">${t('accept')}</button><button class="btn bad" style="flex:1" data-a="declined" data-id="${b.id}">${t('decline')}</button></div>`
    : b.status === 'accepted' ? `<label>${t('codeAsk')}<input id="c-${b.id}" class="code" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="off"></label><div class="row" style="margin-top:10px"><button class="btn" style="flex:2" data-a="started" data-id="${b.id}">${t('start')}</button><button class="btn bad" style="flex:1" data-a="declined" data-id="${b.id}">${t('decline')}</button></div>`
    : b.status === 'started' ? `<button class="btn ok" style="width:100%;margin-top:10px" data-a="completed" data-id="${b.id}">${t('complete')}</button>` : '';
  return `<div class="card"><div class="row between"><div class="b">${esc(b.title)}</div><span class="tag ${b.status}">${t('st_' + b.status)}</span></div><div class="xs muted" style="margin-top:2px">${esc(b.subtitle || '')}</div>
  <div class="small" style="margin-top:10px;line-height:1.7">${t('when')}: <b>${when(b.scheduled_for)}</b><br>${b.visitor_name ? `${t('visitor')}: <b>${esc(b.visitor_name)}</b><br>` : ''}${b.meeting_point ? `${t('meet')}: <b>${esc(b.meeting_point)}</b><br>` : ''}${t('price')}: <b class="ltr">${egp(b.total_egp)}</b>${b.provider_note ? `<br><span class="xs muted">“${esc(b.provider_note)}”</span>` : ''}</div>${acts}</div>`;
}

function requestsView() {
  const m0 = new Date(); m0.setDate(1); m0.setHours(0, 0, 0, 0);
  const earned = BK.filter(b => b.status === 'completed' && new Date(b.completed_at || b.created_at) >= m0).reduce((a, b) => a + (b.total_egp || 0), 0);
  const list = BK.filter(groups[tab]);
  const nk = n => (LS.ok.bk ? num(n) : LS.pending.bk ? '…' : '—');
  return `<div class="kpis"><div class="kpi"><div class="n">${nk(BK.filter(groups.new).length)}</div><div class="xs muted">${t('kNew')}</div></div><div class="kpi"><div class="n">${nk(BK.filter(groups.up).length)}</div><div class="xs muted">${t('kUp')}</div></div><div class="kpi"><div class="n ltr" style="font-size:18px">${LS.ok.bk ? egp(earned) : '—'}</div><div class="xs muted">${t('kMonth')}</div></div></div>
  <div class="tabs">${['new', 'up', 'now', 'done'].map(k => `<button class="tab ${tab === k ? 'on' : ''}" aria-pressed="${tab === k}" data-tab="${k}">${t('t_' + k)} (${nk(BK.filter(groups[k]).length)})</button>`).join('')}</div>${LS.ok.bk ? `<p class="xs muted" style="margin:0 0 8px">${t('ldChecked', { t: hhmm(LS.ok.bk) })}</p>` : ''}
  ${listOr('bk', list.length, list.map(card).join(''), 'none')}
  <div class="card" style="margin-top:18px"><div class="b"><span aria-hidden="true">🔔 </span>${t('alertsT')}</div><div class="xs muted" style="margin-top:4px">${t('alertsD')}</div>
  ${ME.ntfy_topic ? `<div class="small" style="margin-top:10px">${t('topic')}: <b class="ltr">${esc(ME.ntfy_topic)}</b></div><div class="row wrap" style="margin-top:10px"><a class="btn sm" style="display:inline-grid;place-items:center;text-decoration:none" href="https://ntfy.sh/${encodeURIComponent(ME.ntfy_topic)}" target="_blank" rel="noopener">${t('openNtfy')}</a><button class="btn sec sm" id="aoff">${t('alertsOff')}</button></div>` : `<button class="btn sm" style="margin-top:10px" id="aon">${t('alertsOn')}</button>`}</div>
  <p class="xs muted">${t('rules')}</p>`;
}

const svcTitle = s => (L === 'ar' && s.title_ar) ? s.title_ar : s.title_en;
function servicesView() {
  const f = editSvc || {};
  const items = SV.map(s => `<div class="item"><div><div class="b">${esc(svcTitle(s))}</div><div class="xs muted"><span class="ltr">${num(s.duration_min)}</span> ${t('min')} · <b class="ltr">${egp(s.price_egp)}</b></div></div>
    <div class="row"><span class="tag ${s.active ? 'completed' : 'cancelled'}">${s.active ? t('shown') : t('notShown')}</span><button class="btn sec sm" data-esvc="${s.id}">${t('edit')}</button></div></div>`).join('');
  return `<div class="card"><p class="small muted" style="margin:0 0 8px">${t('svcIntro')}</p>${listOr('sv', SV.length, items, 'svcNone')}</div>
  <form class="card" id="svcf" novalidate><h2 class="b" style="font-size:16px;margin:0">${f.id ? t('svcEdit') : t('svcAdd')}</h2>
    <label>${t('titleEn')}<input id="sv-en" dir="ltr" lang="en" maxlength="120" required value="${esc(f.title_en || '')}" placeholder="${esc(makeT('en')('titlePh'))}"></label>
    <label>${t('titleAr')}<input id="sv-ar" dir="rtl" lang="ar" maxlength="120" value="${esc(f.title_ar || '')}" placeholder="${esc(makeT('ar')('titlePh'))}"></label>
    <div class="grid2"><label>${t('duration')}<input id="sv-min" type="number" inputmode="numeric" min="15" max="1440" step="5" required dir="ltr" value="${esc(f.duration_min ?? 240)}"></label>
    <label>${t('priceEgp')}<input id="sv-egp" type="number" inputmode="numeric" min="1" max="1000000" step="1" required dir="ltr" value="${esc(f.price_egp ?? '')}"></label></div>
    <label class="chk"><input id="sv-on" type="checkbox" ${f.active === false ? '' : 'checked'}>${t('shown')}</label>
    <div class="msg" id="sv-msg" role="alert"></div>
    <div class="row" style="margin-top:12px"><button class="btn" type="submit" style="flex:1">${t('save')}</button>${f.id ? `<button class="btn sec" type="button" id="sv-x">${t('cancel')}</button>` : ''}</div></form>`;
}

function slotsView() {
  const taken = takenBySlot(BK);
  const f = editSlot || {};
  const fp = f.starts_at ? cairoParts(f.starts_at) : { date: addDays(cairoParts(new Date().toISOString()).date, 1), time: '09:00' };
  const tp = f.ends_at ? cairoParts(f.ends_at) : { time: '13:00' };
  const fTaken = f.id ? (taken[f.id] || 0) : 0;
  let last = '', list = '';
  for (const s of SL) {
    const day = cairoParts(s.starts_at).date;
    if (day !== last) { list += `<div class="day">${esc(dayName(s.starts_at))}</div>`; last = day; }
    const n = taken[s.id] || 0;
    list += `<div class="item"><div><div class="b ltr">${hm(s.starts_at)} – ${hm(s.ends_at)}</div><div class="xs muted">${num(n)}/${num(s.capacity)} ${t('booked')}</div></div>
      <div class="row wrap" style="justify-content:flex-end"><span class="tag ${s.open ? 'completed' : 'cancelled'}">${s.open ? t('open') : t('closed')}</span>
      <button class="btn sec sm" data-eslot="${s.id}">${t('edit')}</button><button class="btn sec sm" data-tslot="${s.id}">${s.open ? t('close') : t('reopen')}</button>${n ? '' : `<button class="btn bad sm" data-dslot="${s.id}">${t('del')}</button>`}</div></div>`;
  }
  return `<div class="card"><p class="small muted" style="margin:0 0 8px">${t('slotIntro')}</p>${listOr('sl', SL.length, list, 'slotNone')}</div>
  <form class="card" id="slotf" novalidate><h2 class="b" style="font-size:16px;margin:0">${f.id ? t('slotEdit') : t('slotAdd')}</h2>
    ${fTaken ? `<p class="xs muted">${t('keepBooked')}</p>` : ''}
    <div class="grid3"><label>${t('date')}<input id="sl-d" type="date" dir="ltr" required value="${fp.date}" ${fTaken ? 'disabled' : ''}></label>
    <label>${t('from')}<input id="sl-f" type="time" dir="ltr" step="300" required value="${fp.time}" ${fTaken ? 'disabled' : ''}></label>
    <label>${t('to')}<input id="sl-t" type="time" dir="ltr" step="300" required value="${tp.time}" ${fTaken ? 'disabled' : ''}></label></div>
    <div class="grid2"><label>${t('places')}<input id="sl-c" type="number" inputmode="numeric" min="${Math.max(1, fTaken)}" max="50" required dir="ltr" value="${esc(f.capacity ?? 1)}"></label>
    ${f.id ? '' : `<label>${t('repeatN')}<input id="sl-r" type="number" inputmode="numeric" min="1" max="30" dir="ltr" value="1"></label>`}</div>
    ${f.id ? `<label class="chk"><input id="sl-o" type="checkbox" ${f.open === false ? '' : 'checked'}>${t('open')}</label>` : ''}
    <div class="msg" id="sl-msg" role="alert"></div>
    <div class="row" style="margin-top:12px"><button class="btn" type="submit" style="flex:1">${t('save')}</button>${f.id ? `<button class="btn sec" type="button" id="sl-x">${t('cancel')}</button>` : ''}</div></form>`;
}

// ---------- documents and the application ----------
const day = d => d ? new Date(d).toLocaleDateString(LOCALES[L], { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }) : '';
const dsTag = { pending: 'started', accepted: 'completed', rejected: 'confirmed', withdrawn: 'cancelled' };
function docsView() {
  const closed = !ME && APP && ['approved', 'rejected'].includes(APP.status);
  const app = APP ? `<section class="card" aria-labelledby="app-h"><div class="row between wrap"><h2 class="b" id="app-h" style="font-size:16px;margin:0">${t('appStatusT')}</h2>
    <span class="tag ${APP.status === 'approved' ? 'completed' : APP.status === 'rejected' ? 'cancelled' : 'started'}">${t('ast_' + (['new', 'called', 'vetting', 'approved', 'rejected'].includes(APP.status) ? APP.status : 'new'))}</span></div>
    <div class="xs muted" style="margin-top:4px">${t('sentOn')}: ${esc(day(APP.created_at))}</div>
    ${APP.reason ? `<p class="small" style="margin:10px 0 0"><b>${t('reasonL')}:</b> <bdi>${esc(APP.reason)}</bdi></p>` : ''}${closed ? `<p class="xs muted" style="margin:8px 0 0">${t('appClosedD')}</p>` : ''}
    ${(APP.required || []).length && !closed ? `<h3 class="b" style="font-size:14px;margin:14px 0 2px">${t('reqT')}</h3><p class="xs muted" style="margin:0 0 4px">${t('reqD')}</p>
      ${(APP.required || []).map(k => { const miss = (APP.missing || []).includes(k); return `<div class="item"><div class="small">${t(k === 'identity' ? 'rq_identity' : 'dk_' + k)}</div><span class="tag ${miss ? 'started' : 'completed'}">${miss ? t('rqMissing') : t('rqDone')}</span></div>`; }).join('')}` : ''}</section>` : '';
  const list = DOCS.map(d => `<div class="item"><div style="min-width:0"><div class="b small">${t('dk_' + (DOC_KINDS.includes(d.kind) ? d.kind : 'other'))}</div><div class="xs muted" style="overflow-wrap:anywhere">${d.file_name ? `<bdi>${esc(d.file_name)}</bdi> — ` : ''}${esc(day(d.created_at))}</div>
    ${d.review_note ? `<div class="xs" dir="auto" style="margin-top:2px">“${esc(d.review_note)}”</div>` : ''}</div>
    <div class="row wrap" style="justify-content:flex-end"><span class="tag ${dsTag[d.status] || ''}">${t('ds_' + (dsTag[d.status] ? d.status : 'pending'))}</span>${d.status === 'pending' ? `<button class="btn sec sm" data-wdoc="${esc(d.id)}">${t('withdraw')}</button>` : ''}</div></div>`).join('');
  const form = closed ? '' : `<form class="card" id="docf" novalidate><h2 class="b" style="font-size:16px;margin:0">${t('docAdd')}</h2>
    <label>${t('docKind')}<select id="dc-k" class="langsel" style="width:100%;height:44px;margin-top:4px">${DOC_KINDS.map(k => `<option value="${k}">${t('dk_' + k)}</option>`).join('')}</select></label>
    <label>${t('docFile')}<input id="dc-f" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" style="height:auto;padding:10px 12px"></label>
    <div class="msg" id="dc-msg" role="alert"></div>
    <button class="btn" type="submit" style="width:100%;margin-top:12px">${t('docUpload')}</button></form>`;
  return `${app}<section class="card" aria-labelledby="docs-h"><h2 class="b" id="docs-h" style="font-size:16px;margin:0">${t('docsT')}</h2><p class="xs muted" style="margin:4px 0 8px">${t('docsPrivate')}</p>
    ${listOr('docs', DOCS.length, list, 'docsNone')}</section>${form}`;
}

function applyView() {
  return `<form class="card" id="appf" novalidate style="margin-top:16px"><h2 style="margin:0 0 6px;font-size:20px">${t('appT')}</h2><p class="small muted" style="margin:0">${t('appIntro')}</p>
    <label>${t('fName')}<input id="ap-n" maxlength="120" autocomplete="name" required></label>
    <label>${t('fPhone')}<input id="ap-p" type="tel" dir="ltr" maxlength="30" autocomplete="tel" required></label>
    <label>${t('fKind')}<select id="ap-k" class="langsel" style="width:100%;height:44px;margin-top:4px">${APP_KINDS.map(k => `<option value="${k}">${t('k_' + k)}</option>`).join('')}</select></label>
    <div class="grid2"><label>${t('fCity')}<input id="ap-c" maxlength="80" autocomplete="address-level2"></label><label>${t('fLangs')}<input id="ap-l" maxlength="120"></label></div>
    <label>${t('fLic')}<input id="ap-x" dir="ltr" maxlength="60" autocomplete="off"></label>
    <div class="msg" id="ap-msg" role="alert"></div>
    <button class="btn" type="submit" style="width:100%;margin-top:14px">${t('appSend')}</button></form>`;
}

function renderApplicant() {
  if (!LS.ok.app || LS.fail.app || LS.pending.app) return whoUnknown();   // only the LATEST lookup may open the form (retest)   // never offer to apply on an unanswered lookup
  root.innerHTML = APP ? `<div style="margin-top:16px">${docsView()}</div>` : applyView();
}

const transportErr = er => !er.code && /fetch|network|timeout|abort|load failed|no answer/i.test(String(er.message || er));
async function sendApplication(e) {
  e.preventDefault();
  const v = id => document.getElementById(id).value.trim(), msg = document.getElementById('ap-msg');
  const a = { name: v('ap-n'), phone: v('ap-p'), kind: v('ap-k'), city: v('ap-c') || null, languages: v('ap-l') || null, licence_no: v('ap-x') || null, language: L, user_id: UID };
  const bad = checkApplication(a); if (bad) { msg.textContent = t(bad); return; }
  const btn = e.submitter || document.querySelector('#appf [type=submit]'); btn.disabled = true;
  try {
    const { error } = await sb.from('provider_applications').insert(a);
    // Retest 2: a transport failure reported as a result (not thrown) is just as uncertain as a thrown one; only a
    // real refusal from the server means "not stored" and keeps the form.
    if (error && !transportErr(error)) { btn.disabled = false; msg.textContent = t('e_app_generic'); return; }
  } catch (_) { /* no answer: it may be stored. Never offer the form again before the server has been asked (retest) */ }
  await loadDocs();
  if (LS.ok.app && APP) { toast(t('appSent')); renderApplicant(); return; }
  // stored or not, the server has not shown it yet: no "sent" and no second form (that could make a duplicate)
  root.innerHTML = `<div class="card" role="alert" style="margin-top:30px"><p class="b">${t('appUnconf')}</p><button class="btn" id="who-retry" style="width:100%;margin-top:10px">${t('ldRetry')}</button></div>`;
  document.getElementById('who-retry').onclick = () => start();
}

async function uploadDoc(e) {
  e.preventDefault();
  const msg = document.getElementById('dc-msg'), file = (document.getElementById('dc-f').files || [])[0], kind = document.getElementById('dc-k').value;
  const bad = checkDoc(file); if (bad) { msg.textContent = t(bad); return; }
  const btn = e.submitter || document.querySelector('#docf [type=submit]'); btn.disabled = true; btn.textContent = t('uploading');
  const rand = [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join('');
  const path = docPath(UID, kind, file.type, rand);
  const up = await sb.storage.from('provider-docs').upload(path, file, { contentType: file.type, upsert: false, cacheControl: '0' });
  let code = up.error ? 'upload_failed' : null;
  if (!code) {
    const { data, error } = await sb.rpc('register_provider_document', { p_kind: kind, p_path: path, p_file_name: file.name.slice(0, 200) });
    if (error || !String(data || '').startsWith('ok')) code = error ? 'error' : data;
  }
  btn.disabled = false; btn.textContent = t('docUpload');
  if (code) { msg.textContent = t(docErrKey(code)); return; }
  toast(t('uploaded')); await loadDocs(); ME ? render() : renderApplicant();
}

function render() {
  if (!ME) return;
  const head = `<div class="card"><div class="row between"><div><div class="b" style="font-size:18px">${esc(L === 'ar' ? (ME.name_ar || ME.name) : ME.name)}</div><div class="xs muted">${esc(L === 'ar' ? (ME.service_ar || ME.service_en) : ME.service_en)}</div></div><div style="text-align:end"><div class="b"><span aria-hidden="true">★ </span>${ME.rating ?? '—'} <span class="xs muted">(${num(ME.reviews_count || 0)})</span></div><div class="xs ${ME.active ? '' : 'muted'}">${ME.active ? t('listed') : t('hidden')}${ME.verified ? ' · ' + t('verified') : ''}</div></div></div></div>
  <nav class="sect" aria-label="${esc(t('ttl'))}">${[['req', 's_req'], ['svc', 's_svc'], ['slot', 's_slot'], ['docs', 's_docs']].map(([k, l]) => `<button type="button" data-sect="${k}" aria-pressed="${sect === k}">${t(l)}</button>`).join('')}</nav>`;
  root.innerHTML = head + (sect === 'svc' ? servicesView() : sect === 'slot' ? slotsView() : sect === 'docs' ? docsView() : requestsView());
}

async function saveService(e) {
  e.preventDefault();
  const v = id => document.getElementById(id).value, msg = document.getElementById('sv-msg');
  const en = v('sv-en').trim(), ar = v('sv-ar').trim(), mins = Number(v('sv-min')), price = Number(v('sv-egp'));
  const local = en.length < 2 || en.length > 120 || ar.length > 120 ? 'bad_title' : !Number.isInteger(mins) || mins < 15 || mins > 1440 ? 'bad_duration' : !Number.isInteger(price) || price < 1 || price > 1000000 ? 'bad_price' : null;
  if (local) { msg.textContent = t(errKey(local, 'svc')); return; }
  const btn = e.submitter || document.querySelector('#svcf [type=submit]'); btn.disabled = true;
  const { data, error } = await sb.rpc('provider_save_service', { p_id: editSvc && editSvc.id || null, p_title_en: en, p_title_ar: ar || null, p_duration_min: mins, p_price_egp: price, p_active: document.getElementById('sv-on').checked, p_sort: editSvc ? (editSvc.sort || 0) : SV.length });
  btn.disabled = false;
  if (error || !String(data || '').startsWith('ok')) { msg.textContent = t(errKey(error ? '' : data, 'svc')); return; }
  editSvc = null; toast(t('done')); await loadServices(); render();
}

async function saveSlot(e) {
  e.preventDefault();
  const v = id => (document.getElementById(id) || {}).value, msg = document.getElementById('sl-msg');
  const cap = Number(v('sl-c'));
  if (!Number.isInteger(cap) || cap < 1 || cap > 50) { msg.textContent = t('e_bad_capacity'); return; }
  const btn = e.submitter || document.querySelector('#slotf [type=submit]'); btn.disabled = true;
  if (editSlot) {
    const taken = takenBySlot(BK)[editSlot.id] || 0;
    const r = taken ? { starts_at: editSlot.starts_at, ends_at: editSlot.ends_at } : slotRange(v('sl-d'), v('sl-f'), v('sl-t'));
    if (!r) { btn.disabled = false; msg.textContent = t('e_bad_time'); return; }
    const { data, error } = await sb.rpc('provider_save_slot', { p_id: editSlot.id, p_starts_at: r.starts_at, p_ends_at: r.ends_at, p_capacity: cap, p_open: document.getElementById('sl-o').checked });
    btn.disabled = false;
    if (error || !String(data || '').startsWith('ok')) { msg.textContent = t(errKey(error ? '' : data, 'slot')); return; }
    editSlot = null; toast(t('done'));
  } else {
    const days = Math.min(30, Math.max(1, Math.floor(Number(v('sl-r')) || 1)));
    let ok = 0; const fails = [];
    for (let i = 0; i < days; i++) {
      const r = slotRange(addDays(v('sl-d'), i), v('sl-f'), v('sl-t'));
      if (!r) { fails.push('bad_time'); continue; }
      const { data, error } = await sb.rpc('provider_save_slot', { p_id: null, p_starts_at: r.starts_at, p_ends_at: r.ends_at, p_capacity: cap, p_open: true });
      if (!error && String(data || '').startsWith('ok')) ok++; else fails.push(error ? '' : data);
    }
    btn.disabled = false;
    if (!ok) { msg.textContent = t(errKey(fails[0], 'slot')); return; }
    toast(t('addedN', { n: num(ok) }) + (fails.length ? ' · ' + t('skippedN', { n: num(fails.length) }) + ' — ' + t(errKey(fails[0], 'slot')) : ''));
  }
  await loadSlots(); render();
}

root.addEventListener('submit', e => { const f = { svcf: saveService, slotf: saveSlot, docf: uploadDoc, appf: sendApplication }[e.target.id]; if (f) f(e); });
root.addEventListener('click', async e => {
  if (e.target.closest('[data-reload]')) { e.target.disabled = true; await (ME ? load() : loadDocs()); ME ? render() : renderApplicant(); return; }
  const sc = e.target.closest('[data-sect]'); if (sc) { sect = sc.dataset.sect; editSvc = editSlot = null; render(); return; }
  const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; render(); return; }
  const es = e.target.closest('[data-esvc]'); if (es) { editSvc = SV.find(s => s.id === es.dataset.esvc) || null; render(); document.getElementById('sv-en').focus(); return; }
  if (e.target.id === 'sv-x') { editSvc = null; render(); return; }
  if (e.target.id === 'sl-x') { editSlot = null; render(); return; }
  const el = e.target.closest('[data-eslot]'); if (el) { editSlot = SL.find(s => s.id === el.dataset.eslot) || null; render(); document.getElementById('sl-c').focus(); return; }
  const ts = e.target.closest('[data-tslot]');
  if (ts) {
    const s = SL.find(x => x.id === ts.dataset.tslot); if (!s) return; ts.disabled = true;
    const { data, error } = await sb.rpc('provider_save_slot', { p_id: s.id, p_starts_at: s.starts_at, p_ends_at: s.ends_at, p_capacity: s.capacity, p_open: !s.open });
    toast(!error && String(data || '').startsWith('ok') ? t('done') : t(errKey(error ? '' : data, 'slot')));
    await loadSlots(); render(); return;
  }
  const wd = e.target.closest('[data-wdoc]');
  if (wd) {
    wd.disabled = true;
    const { data, error } = await sb.rpc('withdraw_provider_document', { p_id: wd.dataset.wdoc });
    toast(!error && data === 'ok' ? t('done') : t('e_doc_generic'));
    await loadDocs(); ME ? render() : renderApplicant(); return;
  }
  const ds = e.target.closest('[data-dslot]');
  if (ds) {
    ds.disabled = true;
    const { data, error } = await sb.rpc('provider_delete_slot', { p_id: ds.dataset.dslot });
    toast(!error && data === 'ok' ? t('done') : t(errKey(error ? '' : data, 'slot')));
    await loadSlots(); render(); return;
  }
  if (e.target.id === 'aon' || e.target.id === 'aoff') {
    const topic = e.target.id === 'aon' ? 'yalla-p-' + [...crypto.getRandomValues(new Uint8Array(10))].map(x => x.toString(16).padStart(2, '0')).join('') : null;
    const { data, error } = await sb.rpc('provider_set_topic', { p_topic: topic });
    if (error || data !== 'ok') return toast((error && error.message) || data);
    ME.ntfy_topic = topic; render(); return;
  }
  const a = e.target.closest('[data-a]'); if (!a) return;
  const id = a.dataset.id, st = a.dataset.a;
  const note = (document.getElementById('n-' + id) || {}).value || null;
  const code = (document.getElementById('c-' + id) || {}).value || null;
  if (st === 'started' && !/^\d{6}$/.test(code || '')) { toast(t('codeAsk')); return; }
  a.disabled = true;
  const { data, error } = await sb.rpc('provider_set_status', { p_booking: id, p_status: st, p_code: code, p_note: note });
  if (error) { toast(error.message); a.disabled = false; return; }
  toast(data === 'ok' ? t('done') : data === 'wrong_code' ? t('wrongCode') : data === 'locked' ? t('locked') : (data === 'expired' || data === 'no_code') ? t('expired') : t('notAllowed'));
  await loadBookings(); render();
});
setLang();
if (!sb) root.innerHTML = '<div class="empty">Cloud is not set up.</div>'; else start();
