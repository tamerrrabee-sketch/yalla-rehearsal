/* Screen "team" (Phase 10, D-036): chat with the Yalla team inside the app (table support_messages, migration
   20261217_03). Guests can write. The team replies from the dashboard when available; there is no 24-hour cover and
   the screen says so, with the emergency numbers. Messages are kept with the visitor's account and removed by
   "Delete my data". Without the cloud connection nothing can be sent and the screen says that instead. */
import { V, esc, ic, render, t, topbar, view } from '../legacy/app.js';

const TOPICS = ['general', 'trip', 'booking', 'medical', 'safety'];
const MAX = 1000;
let state = { st: 'idle', rows: [], at: 0, acct: null }, timer = null, readSeq = 0;
// Retest H8B: the draft is kept per account (guest or signed in) in this tab's sessionStorage, so a refresh or a
// re-render never drops it; a send with no answer is "not confirmed" and is checked against the thread before any
// second send, so the team never gets it twice.
// Retest 2: a message whose fate is unknown is kept per account too (yalla-tc-pend:), so after a reload the screen
// still shows "Not confirmed" and offers only Check. Every read and send remembers the account it started for; an
// answer that comes back after the account changed (or after a newer read) never changes the screen.
const acct = () => (window.YC && window.YC.user && window.YC.user.id) || 'guest';
const dKey = a => 'yalla-tc-draft:' + (a || acct()), pKey = a => 'yalla-tc-pend:' + (a || acct());
const getDraft = () => { try { return sessionStorage.getItem(dKey()) || ''; } catch (_) { return ''; } };
const putDraft = (v, a) => { try { if (v) sessionStorage.setItem(dKey(a), v); else sessionStorage.removeItem(dKey(a)); } catch (_) {} };
const getPend = () => { try { const v = JSON.parse(sessionStorage.getItem(pKey()) || 'null'); return v && typeof v.body === 'string' ? { ...v, state: 'unconfirmed' } : null; } catch (_) { return null; } };
const putPend = (v, a) => { try { if (v) sessionStorage.setItem(pKey(a), JSON.stringify({ body: v.body, before: v.before, lastId: v.lastId, at: v.at })); else sessionStorage.removeItem(pKey(a)); } catch (_) {} };
const mine = (rows, body) => (rows || []).filter(m => m.sender === 'visitor' && String(m.body).trim() === body).length;
const maxId = rows => (rows || []).reduce((m, r) => Math.max(m, Number(r.id) || 0), 0);
const arrived = (rows, p) => (p.lastId ? (rows || []).some(m => m.sender === 'visitor' && (Number(m.id) || 0) > p.lastId && String(m.body).trim() === p.body) : mine(rows, p.body) > p.before);

async function load(quiet) {
  const a = acct(), seq = ++readSeq;
  if (state.acct !== a) state = { st: 'idle', rows: [], at: 0, acct: a };   // another account: nothing of the last one is shown
  if (!quiet) { state = { ...state, st: 'loading' }; render(); }
  let r; try { r = await window.YC.chatList(); } catch (_) { r = null; }
  if (seq !== readSeq || acct() !== a) return false;   // a newer read, or another account, owns the screen
  state = r && r.ok ? { st: 'ok', rows: r.rows, at: Date.now(), acct: a } : { ...state, st: 'fail' };
  if (view.name === 'team') render();
  return !!(r && r.ok);
}
const when = iso => { try { return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' }); } catch (_) { return ''; } };

export function install_team_1() {
  V.team = () => {
    const C = window.YC, on = !!(C && C.enabled && typeof C.chatSend === 'function'), p = view.p;
    p.topic = p.topic || [p.kind, p.id].find(x => TOPICS.includes(x)) || 'general';
    if (p.acct !== acct()) { p.acct = acct(); p.draft = getDraft(); p.pend = getPend(); p.msg = ''; p.seen = 0; }
    if (state.acct !== acct()) state = { st: 'idle', rows: [], at: 0, acct: acct() };
    if (on && state.st === 'idle') { p.seen = 1; setTimeout(() => load(), 0); }
    else if (on && !p.seen) { p.seen = 1; setTimeout(() => load(true), 0); }   // each visit re-reads the thread (H8B)
    if (on && !timer) timer = setInterval(() => { if (view.name === 'team' && !document.hidden) load(true); else { clearInterval(timer); timer = null; } }, 30000);
    const head = `<p class="note8" role="note">${ic('users', 'currentColor', 20)}<span>${t('tc8D')}</span></p>
     <div class="tc8sos" role="note">${ic('phone', 'currentColor', 18)}<span>${t('tc8Sos')}</span><a href="tel:122" class="pill sos8">122</a><a href="tel:123" class="pill sos8">123</a></div>`;
    if (!on) return topbar(t('tc8T')) + `<main class="stack">${head}<div class="card"><b>${t('tc8Off')}</b><p class="small muted" style="margin:6px 0 0">${t('tc8OffD')}</p></div></main>`;
    const rows = state.rows || [];
    const log = state.st === 'loading' && !rows.length ? `<div class="small muted" role="status">${t('tc8Load')}</div>`
      : state.st === 'fail' && !state.at ? `<div class="small muted" role="alert">${t('tc8Fail')}</div><button class="btn sec" data-act="tcReload">${t('ctRetry')}</button>`
      : (state.st === 'fail' ? `<div class="small muted" role="alert">${t('tc9Stale', { t: esc(when(new Date(state.at).toISOString())) })} <button class="pill" data-act="tcReload">${t('ctRetry')}</button></div>` : '')
        + (!rows.length && !p.pend ? `<div class="ask8empty small muted">${t('tc8Empty')}</div>`
        : rows.map(m => `<div class="ask8m ${m.sender === 'visitor' ? 'me' : 'bot'}"><div dir="auto">${esc(m.body)}</div><div class="tc8w">${m.sender === 'team' ? t('tc8Team') + ' · ' : ''}${esc(when(m.created_at))}</div></div>`).join(''))
        + (p.pend ? `<div class="ask8m me"><div dir="auto">${esc(p.pend.body)}</div><div class="tc8w">${p.pend.state === 'sending' ? t('tc8Sending') : `<b>${t('tc9Unconf')}</b>`}</div></div>` : '');
    return topbar(t('tc8T')) + `<main class="stack ask8">${head}
     <div class="ask8log" role="log" aria-live="polite" aria-label="${t('tc8T')}">${log}</div>
     <form class="tc8f" id="tc8-form"><fieldset class="tc8topics"><legend class="small b">${t('tc8About')}</legend>${TOPICS.map(k => `<label class="pill${p.topic === k ? ' on' : ''}"><input type="radio" name="tc8t" value="${k}"${p.topic === k ? ' checked' : ''}> ${t('tc8_' + k)}</label>`).join('')}</fieldset>
      <label class="sr8" for="tc8-q">${t('tc8Ph')}</label>
      <div class="ask8f8"><textarea id="tc8-q" rows="2" maxlength="${MAX}" dir="auto" placeholder="${t('tc8Ph')}">${esc(p.draft || '')}</textarea><button type="submit" class="btn" aria-label="${t(p.pend && p.pend.state === 'unconfirmed' ? 'tc9Check' : 'ask8Send')}"${p.busy ? ' disabled' : ''}>${ic('up', 'currentColor', 20)}</button></div>
      ${p.pend && p.pend.state === 'unconfirmed' ? `<button type="button" class="btn sec" data-act="tcCheck">${t('tc9Check')}</button>` : ''}
      <div class="small" role="status" aria-live="polite">${esc(p.msg || '')}</div></form></main>`;
  };
  document.addEventListener('submit', async e => {
    if (!e.target || e.target.id !== 'tc8-form') return; e.preventDefault();
    send(!!(view.p.pend && view.p.pend.state === 'unconfirmed'));   // while unconfirmed, the button checks first
  });
  async function send(check) {
    const p = view.p, a = acct(), ta = document.getElementById('tc8-q');
    if (p.busy) return;
    if (p.pend && p.pend.state === 'unconfirmed') {
      if (!check) return;   // never a direct second send while the first is unconfirmed: Check reads the thread first
      const pend = p.pend; p.busy = true; p.msg = t('tc9Checking'); render();
      const ok = await load(true); p.busy = false;
      if (acct() !== a || view.p !== p) return;
      if (!ok) { p.msg = t('tc9CheckFail'); render(); return; }
      if (arrived(state.rows, pend)) { p.pend = null; putPend(null, a); p.draft = ''; putDraft('', a); p.msg = t('tc8Sent'); render(); return; }
      p.pend = null; putPend(null, a); if (ta) ta.value = pend.body;   // confirmed missing: send it once, below
    }
    const body = (ta ? ta.value : p.draft || '').trim();
    if (!body) return;
    const pend = { body, before: mine(state.rows, body), lastId: maxId(state.rows), at: Date.now(), state: 'sending' };
    p.draft = body; putDraft(body, a); p.busy = true; p.pend = pend; putPend(pend, a); p.msg = t('tc8Sending'); render();
    let r; try { r = await window.YC.chatSend(body, p.topic); } catch (_) { r = { ok: false, code: 'uncertain' }; }
    const unsure = !r || r.code === 'uncertain';
    if (r && r.ok) { putPend(null, a); putDraft('', a); } else if (!unsure) putPend(null, a);   // stored with the account it was sent for
    if (acct() !== a || view.p !== p) return;   // the screen moved on: the next visit reads the stored outcome
    p.busy = false;
    if (r && r.ok) { p.pend = null; p.draft = ''; p.msg = t('tc8Sent'); await load(true); }
    else if (unsure) { pend.state = 'unconfirmed'; p.msg = t('tc9UnconfD'); render(); }
    else { p.pend = null; p.msg = t(!navigator.onLine ? 'tc8Offline' : r.code === 'rate_limited' ? 'tc8Rate' : r.code === 'no_links' ? 'tc8Links' : 'tc8NotSent'); render(); }
    const i = document.getElementById('tc8-q'); if (i) i.focus();
  }
  document.addEventListener('change', e => { if (e.target && e.target.name === 'tc8t' && view.name === 'team') { view.p.topic = e.target.value; const ta = document.getElementById('tc8-q'); view.p.draft = ta ? ta.value : view.p.draft; render(); } });
  document.addEventListener('input', e => { if (e.target && e.target.id === 'tc8-q' && view.name === 'team') { view.p.draft = e.target.value.slice(0, MAX); putDraft(view.p.draft); } });
  document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-act="tcReload"],[data-act="tcCheck"]'); if (!el) return; if (el.dataset.act === 'tcCheck') send(true); else load(); });
}
