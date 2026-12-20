/* Screen "team" (Phase 10, D-036): chat with the Yalla team inside the app (table support_messages, migration
   20261217_03). Guests can write. The team replies from the dashboard when available; there is no 24-hour cover and
   the screen says so, with the emergency numbers. Messages are kept with the visitor's account and removed by
   "Delete my data". Without the cloud connection nothing can be sent and the screen says that instead. */
import { V, esc, ic, render, t, topbar, view } from '../legacy/app.js';

const TOPICS = ['general', 'trip', 'booking', 'medical', 'safety'];
const MAX = 1000;
let state = { st: 'idle', rows: [], at: 0, acct: null }, timer = null, readSeq = 0, olderBusy = false;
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
// Retest 3: the recovery note for a send (its text, its own reference cid, and whether the backend could take a
// reference) is written and read back BEFORE anything is sent; if this tab cannot keep it, nothing is sent. Text is never
// taken as proof that an attempt arrived: with references the server answers for that exact attempt; without them
// (older backend, 'legacy') the person decides after looking at the conversation.
const getPend = () => { try { const v = JSON.parse(sessionStorage.getItem(pKey()) || 'null'); return v && typeof v.body === 'string' ? { ...v, cid: v.cid || null, legacy: !!v.legacy || !v.cid, state: v.manual ? 'manual' : 'unconfirmed' } : null; } catch (_) { return null; } };   // a note from an older version has no reference: the person decides
const pendJson = v => JSON.stringify({ body: v.body, cid: v.cid, legacy: !!v.legacy, manual: v.state === 'manual', partial: !!v.partial, capped: !!v.capped, at: v.at, anchor: v.anchor == null ? null : v.anchor });
const putPend = (v, a) => { try { if (v) { const j = pendJson(v); sessionStorage.setItem(pKey(a), j); return sessionStorage.getItem(pKey(a)) === j; } sessionStorage.removeItem(pKey(a)); return sessionStorage.getItem(pKey(a)) === null; } catch (_) { return false; } };
const newCid = () => { try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (_) {} const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };

async function load(quiet) {
  const a = acct(), seq = ++readSeq;
  if (state.acct !== a) state = { st: 'idle', rows: [], at: 0, acct: a };   // another account: nothing of the last one is shown
  if (!quiet) { state = { ...state, st: 'loading' }; render(); }
  let r; try { r = await window.YC.chatList(); } catch (_) { r = null; }
  if (seq !== readSeq || acct() !== a) return false;   // a newer read, or another account, owns the screen
  if (r && r.ok) {
    // Sprint 6: earlier pages already shown stay shown when the newest page still joins them (overlapping ids), so a
    // refresh or the 30-second poll never undoes "Show earlier messages"; rows inside the new page come from the server
    let rows = r.rows, more = !!r.more;
    if (r.complete !== false && more && state.acct === a && state.rows.length && rows.length && rows[0].id <= state.rows[state.rows.length - 1].id) {
      const keep = state.rows.filter(m => m.id < rows[0].id); if (keep.length) { rows = [...keep, ...rows]; more = !!state.more; }
    }
    state = { st: 'ok', rows, at: Date.now(), acct: a, more, complete: r.complete !== false };   // complete=false: a capped older-server list
  } else state = { ...state, st: 'fail' };
  reviewManual(!!(r && r.ok), a);
  if (view.name === 'team') render();
  return !!(r && r.ok);
}
// Sprint 5: a manual choice is only as good as the view it was made on. After every head read: a failed read resets a
// choice to "Not confirmed" (Check again; text kept); a capped/incomplete view keeps only the no-write choices.
// Sprint 6: a successful page is not the whole conversation. A missing message proves nothing unless the view shows
// every message that could be that attempt: the whole history (no older pages), or every message since the newest
// one that was already stored when the attempt began (its anchor id; ids only grow, so the attempt's row, if stored,
// has a larger id). A capped older-server list never qualifies. Without that, only the no-write choices are offered.
const covered = pend => state.st === 'ok' && state.complete !== false &&
  (!state.more || (pend && pend.anchor != null && state.rows.length > 0 && state.rows[0].id <= pend.anchor));
// Sprint 7: what the person reviewed. The messages that could be the attempt (all after its anchor, or all shown); if the
// final read changes them, the choice is withdrawn until the person looks again.
const reviewed = pend => state.rows.filter(m => pend.anchor == null || m.id > pend.anchor).map(m => m.id).join(',');
const anchorNow = a => state.acct === a && state.rows.length ? state.rows[state.rows.length - 1].id : null;
function reviewManual(ok, a) {
  const p = view.name === 'team' && view.p; if (!p || !p.pend || p.pend.state !== 'manual' || p.acct !== a) return;
  if (!ok) { p.pend.state = 'unconfirmed'; p.pend.partial = false; putPend(p.pend, a); p.msg = t('tc9Recheck'); return; }
  if (state.complete === false) p.pend.capped = true;   // a capped older-server list stays decisive: never "send again" for this attempt
  const part = !!p.pend.capped || !covered(p.pend); if (part !== !!p.pend.partial) { p.pend.partial = part; putPend(p.pend, a); } else if (p.pend.capped) putPend(p.pend, a);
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
        + (state.at && state.complete === false ? `<div class="small muted" role="note">${t('tc9Capped')}</div>` : '')
        + (state.more ? `<button type="button" class="pill" data-act="tcOlder"${olderBusy ? ' disabled aria-busy="true"' : ''}>${t('tc9Older')}</button>` : '')
        + (!rows.length && !p.pend ? `<div class="ask8empty small muted">${t('tc8Empty')}</div>`
        : rows.map(m => `<div class="ask8m ${m.sender === 'visitor' ? 'me' : 'bot'}"><div dir="auto">${esc(m.body)}</div><div class="tc8w">${m.sender === 'team' ? t('tc8Team') + ' · ' : ''}${esc(when(m.created_at))}</div></div>`).join(''))
        + (p.pend ? `<div class="ask8m me"><div dir="auto">${esc(p.pend.body)}</div><div class="tc8w">${p.pend.state === 'sending' ? t('tc8Sending') : `<b>${t('tc9Unconf')}</b>`}</div></div>` : '')
        // the person decides only on a complete view; on a capped list a missing message proves nothing, so no "send again"
        + (p.pend && p.pend.state === 'manual' ? (p.pend.partial
            ? `<div class="small" role="alert">${t(p.pend.capped ? 'tc9ManualPartial' : 'tc9ManualOlder')}</div><div class="ask8a"><button type="button" class="pill" data-act="tcMine">${t('tc9Mine')}</button><button type="button" class="pill" data-act="tcKeep">${t('tc9Keep')}</button></div>`
            : `<div class="small" role="alert">${t('tc9Manual')}</div><div class="ask8a"><button type="button" class="pill" data-act="tcMine">${t('tc9Mine')}</button><button type="button" class="pill" data-act="tcAgain">${t('tc9Again')}</button></div>`) : '');
    return topbar(t('tc8T')) + `<main class="stack ask8">${head}
     <div class="ask8log" role="log" aria-live="polite" aria-label="${t('tc8T')}">${log}</div>
     <form class="tc8f" id="tc8-form"><fieldset class="tc8topics"><legend class="small b">${t('tc8About')}</legend>${TOPICS.map(k => `<label class="pill${p.topic === k ? ' on' : ''}"><input type="radio" name="tc8t" value="${k}"${p.topic === k ? ' checked' : ''}> ${t('tc8_' + k)}</label>`).join('')}</fieldset>
      <label class="sr8" for="tc8-q">${t('tc8Ph')}</label>
      <div class="ask8f8"><textarea id="tc8-q" rows="2" maxlength="${MAX}" dir="auto" placeholder="${t('tc8Ph')}">${esc(p.draft || '')}</textarea><button type="submit" class="btn" aria-label="${t(p.pend && p.pend.state === 'unconfirmed' ? 'tc9Check' : 'ask8Send')}"${p.busy || (p.pend && p.pend.state === 'manual') ? ' disabled' : ''}>${ic('up', 'currentColor', 20)}</button></div>
      ${p.pend && p.pend.state === 'unconfirmed' ? `<button type="button" class="btn sec" data-act="tcCheck">${t('tc9Check')}</button>` : ''}
      <div class="small" role="status" aria-live="polite">${esc(p.msg || '')}</div></form></main>`;
  };
  document.addEventListener('submit', async e => {
    if (!e.target || e.target.id !== 'tc8-form') return; e.preventDefault();
    send(!!(view.p.pend && view.p.pend.state === 'unconfirmed'));   // while unconfirmed, the button checks first
  });
  // one attempt: the note first (verified), then the send; the outcome is kept with the account it was sent for
  async function attempt(p, a, body, cid, legacy, anchor) {
    const now = anchorNow(a), pend = { body, cid, legacy: !!legacy, at: Date.now(), state: 'sending', anchor: anchor != null && (now == null || anchor < now) ? anchor : now };
    if (!putPend(pend, a)) { p.msg = t('tc9NoNote'); render(); return; }   // nothing sent: the draft stays in the box
    const g = window.__ycClear || 0;
    p.draft = body; putDraft(body, a); p.busy = true; p.pend = pend; p.msg = t('tc8Sending'); render();
    let r; try { r = await window.YC.chatSend(body, p.topic, legacy ? null : cid); } catch (_) { r = { ok: false, code: 'uncertain' }; }
    if ((window.__ycClear || 0) !== g) { putPend(null, a); putDraft('', a); return; }   // this phone was cleared meanwhile: write nothing back
    if (r && r.legacy) pend.legacy = true;
    const unsure = !r || r.code === 'uncertain' || r.code === 'unknown';   // 'unknown': the server stored nothing while its references are being restored; keep it unresolved
    if (r && r.ok) { putPend(null, a); putDraft('', a); } else if (!unsure) putPend(null, a); else { pend.state = 'unconfirmed'; putPend(pend, a); }
    if (acct() !== a || view.p !== p) return;   // the screen moved on: the next visit reads the stored outcome
    p.busy = false;
    if (r && r.ok) { p.pend = null; p.draft = ''; p.msg = t('tc8Sent'); await load(true); }
    else if (unsure) { p.msg = t(r && r.code === 'unknown' ? 'tc9Unknown' : 'tc9UnconfD'); render(); }
    else { p.pend = null; p.msg = t(!navigator.onLine ? 'tc8Offline' : r.code === 'rate_limited' ? 'tc8Rate' : r.code === 'no_links' ? 'tc8Links' : 'tc8NotSent'); render(); }
    const i = document.getElementById('tc8-q'); if (i) i.focus();
  }
  async function send(check) {
    const p = view.p, a = acct(), ta = document.getElementById('tc8-q');
    if (p.busy) return;
    if (p.pend && p.pend.state === 'manual') return;   // waiting for the person's decision
    if (p.pend && p.pend.state === 'unconfirmed') {
      if (!check) return;   // never a direct second send while the first is unconfirmed
      const pend = p.pend;
      if (!pend.legacy && window.YC.chatStatus) {
        p.busy = true; p.msg = t('tc9Checking'); render();
        let st; try { st = await window.YC.chatStatus(pend.cid); } catch (_) { st = { ok: false }; }
        p.busy = false;
        if (acct() !== a || view.p !== p) return;
        if (st && st.ok && st.stored) { p.pend = null; putPend(null, a); p.draft = ''; putDraft('', a); p.msg = t('tc8Sent'); await load(true); return; }
        if (st && st.ok && !st.stored) return attempt(p, a, pend.body, pend.cid, false, pend.anchor);   // that exact attempt is missing: retry with the SAME reference (the server stores it at most once)
        if (st && st.unknown) { p.msg = t('tc9Unknown'); render(); return; }   // references not intact on the server: stays unresolved
        if (!(st && st.legacy)) { p.msg = t('tc9CheckFail'); render(); return; }
        pend.legacy = true;
      }
      // no reference on this backend: show the conversation and let the person decide; never resend automatically
      p.busy = true; p.msg = t('tc9Checking'); render();
      const ok = await load(true); p.busy = false;
      if (acct() !== a || view.p !== p) return;
      if (!ok) { p.msg = t('tc9CheckFail'); render(); return; }   // a failed refresh shows nothing to decide on: stay unconfirmed
      if (state.complete === false) pend.capped = true;
      pend.state = 'manual'; pend.partial = !!pend.capped || !covered(pend); putPend(pend, a); p.msg = ''; render(); return;
    }
    const body = (ta ? ta.value : p.draft || '').trim();
    if (!body) return;
    return attempt(p, a, body, newCid(), window.YC.chatIds === false);
  }
  async function decide(again) {
    const p = view.p, a = acct(), pend = p.pend; if (!pend || pend.state !== 'manual' || p.busy) return;
    if (again === 'keep') { p.pend = null; putPend(null, a); p.draft = pend.body; putDraft(pend.body, a); p.msg = t('tc9Kept'); render(); return; }   // nothing sent; the text stays as a draft
    if (!again) { p.pend = null; putPend(null, a); p.draft = ''; putDraft('', a); p.msg = t('tc9Marked'); render(); return; }
    if (pend.partial) return;   // never "send again" on the strength of a capped list
    // re-read first: the choice stands only if the conversation is still complete and readable right now
    const seen = reviewed(pend);
    p.busy = true; p.msg = t('tc9Checking'); render();
    const ok = await load(true); p.busy = false;
    if (acct() !== a || view.p !== p) return;
    if (!ok || !covered(pend) || p.pend !== pend || pend.state !== 'manual' || pend.partial) { render(); return; }   // reviewManual already downgraded it
    if (reviewed(pend) !== seen) { p.msg = t('tc9Changed'); render(); return; }   // new messages appeared: nothing is sent until the person decides again
    p.msg = ''; p.pend = null; return attempt(p, a, pend.body, newCid(), true);   // the person saw the complete conversation: send it once more
  }
  document.addEventListener('change', e => { if (e.target && e.target.name === 'tc8t' && view.name === 'team') { view.p.topic = e.target.value; const ta = document.getElementById('tc8-q'); view.p.draft = ta ? ta.value : view.p.draft; render(); } });
  document.addEventListener('input', e => { if (e.target && e.target.id === 'tc8-q' && view.name === 'team') { view.p.draft = e.target.value.slice(0, MAX); putDraft(view.p.draft); } });
  document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-act="tcReload"],[data-act="tcCheck"],[data-act="tcMine"],[data-act="tcAgain"],[data-act="tcKeep"],[data-act="tcOlder"]'); if (!el) return;
    const k = el.dataset.act; if (k === 'tcCheck') send(true); else if (k === 'tcMine') decide(false); else if (k === 'tcAgain') decide(true); else if (k === 'tcKeep') decide('keep'); else if (k === 'tcOlder') older(); else load(); });
  // Earlier messages (paged servers). One request at a time; the answer is used only if it still joins the view it was
  // asked for (same account, same head read, same oldest row); rows are merged by message id, so nothing repeats or
  // leaves a gap. A stale answer is dropped and the button stays, so nothing becomes unreachable.
  async function older() {
    if (olderBusy) return;
    const a = acct(), seq = readSeq, first = state.rows[0]; if (!first || !state.more) return;
    olderBusy = true; if (view.name === 'team') render();
    let r; try { r = await window.YC.chatList(first.id); } catch (_) { r = null; }
    olderBusy = false;
    if (acct() !== a || seq !== readSeq || !state.rows[0] || state.rows[0].id !== first.id || !r || !r.ok) { if (view.name === 'team') render(); return; }
    const have = new Set(state.rows.map(m => m.id));
    state = { ...state, rows: [...r.rows.filter(m => !have.has(m.id)), ...state.rows], more: !!r.more };
    reviewManual(true, a);   // more of the conversation is shown now: it may cover the unconfirmed attempt
    if (view.name === 'team') render();
  }
}
