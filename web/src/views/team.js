/* Screen "team" (Phase 10, D-036): chat with the Yalla team inside the app (table support_messages, migration
   20261217_03). Guests can write. The team replies from the dashboard when available; there is no 24-hour cover and
   the screen says so, with the emergency numbers. Messages are kept with the visitor's account and removed by
   "Delete my data". Without the cloud connection nothing can be sent and the screen says that instead. */
import { V, esc, ic, render, t, topbar, view } from '../legacy/app.js';

const TOPICS = ['general', 'trip', 'booking', 'medical', 'safety'];
const MAX = 1000;
let state = { st: 'idle', rows: [], at: 0 }, timer = null;
// Retest H8B: the draft is kept per account (guest or signed in) in this tab's sessionStorage, so a refresh or a
// re-render never drops it; a send with no answer is "not confirmed" and is checked against the thread before any
// second send, so the team never gets it twice.
const dKey = () => 'yalla-tc-draft:' + ((window.YC && window.YC.user && window.YC.user.id) || 'guest');
const getDraft = () => { try { return sessionStorage.getItem(dKey()) || ''; } catch (_) { return ''; } };
const putDraft = v => { try { if (v) sessionStorage.setItem(dKey(), v); else sessionStorage.removeItem(dKey()); } catch (_) {} };
const mine = (rows, body) => (rows || []).filter(m => m.sender === 'visitor' && String(m.body).trim() === body).length;

async function load(quiet) {
  if (!quiet) { state = { ...state, st: 'loading' }; render(); }
  let r; try { r = await window.YC.chatList(); } catch (_) { r = null; }
  state = r && r.ok ? { st: 'ok', rows: r.rows, at: Date.now() } : { ...state, st: 'fail' };
  if (view.name === 'team') render();
  return !!(r && r.ok);
}
const when = iso => { try { return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' }); } catch (_) { return ''; } };

export function install_team_1() {
  V.team = () => {
    const C = window.YC, on = !!(C && C.enabled && typeof C.chatSend === 'function'), p = view.p;
    p.topic = p.topic || [p.kind, p.id].find(x => TOPICS.includes(x)) || 'general';
    if (p.draft === undefined) p.draft = getDraft();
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
    send();
  });
  async function send(check) {
    const p = view.p, ta = document.getElementById('tc8-q');
    if (p.busy) return;
    if (p.pend && p.pend.state === 'unconfirmed') {   // look before sending again
      const pend = p.pend; p.busy = true; p.msg = t('tc9Checking'); render();
      const ok = await load(true); p.busy = false;
      if (!ok) { p.msg = t('tc9CheckFail'); render(); return; }
      if (mine(state.rows, pend.body) > pend.before) { p.pend = null; p.draft = ''; putDraft(''); p.msg = t('tc8Sent'); render(); return; }
      p.pend = null; if (ta) ta.value = pend.body;
      if (!check) { /* fall through and send once */ }
    }
    const body = (ta ? ta.value : p.draft || '').trim();
    if (!body) return;
    p.draft = body; putDraft(body); p.busy = true; p.pend = { body, before: mine(state.rows, body), state: 'sending' }; p.msg = t('tc8Sending'); render();
    let r; try { r = await window.YC.chatSend(body, p.topic); } catch (_) { r = { ok: false, code: 'uncertain' }; }
    p.busy = false;
    if (r && r.ok) { p.pend = null; p.draft = ''; putDraft(''); p.msg = t('tc8Sent'); await load(true); }
    else if (!r || r.code === 'uncertain') { p.pend.state = 'unconfirmed'; p.msg = t('tc9UnconfD'); render(); }
    else { p.pend = null; p.msg = t(!navigator.onLine ? 'tc8Offline' : r.code === 'rate_limited' ? 'tc8Rate' : r.code === 'no_links' ? 'tc8Links' : 'tc8NotSent'); render(); }
    const i = document.getElementById('tc8-q'); if (i) i.focus();
  }
  document.addEventListener('change', e => { if (e.target && e.target.name === 'tc8t' && view.name === 'team') { view.p.topic = e.target.value; const ta = document.getElementById('tc8-q'); view.p.draft = ta ? ta.value : view.p.draft; render(); } });
  document.addEventListener('input', e => { if (e.target && e.target.id === 'tc8-q' && view.name === 'team') { view.p.draft = e.target.value.slice(0, MAX); putDraft(view.p.draft); } });
  document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-act="tcReload"],[data-act="tcCheck"]'); if (!el) return; if (el.dataset.act === 'tcCheck') send(true); else load(); });
}
