// Yalla team dashboard (admin.html). Team only: every read and write is checked again by the database (is_admin(),
// RLS, and the Phase 4 functions), so this page only offers what the database allows.
// Phase 4 step 8: document review queue (private files opened through short-lived signed links), approve/reject
// provider applications through approve_provider_application()/reject_provider_application(), verify/unverify through
// admin_set_provider_verified(), commission rate per provider through admin_set_commission() (stored, never charged).
// Phase 6 step 5b: moderation queue for visitor tips (community_tips) through review_tip(): approve / not approve (reason)
// for pending tips, hide (reason) for approved ones. The author is never shown by name or email (D-020).
// Phase 6 step 6b: loyalty points — look up one account by exact email or id (admin_find_loyalty, audit-logged), its
// history with who made each correction (admin_loyalty_history), and add a correction with a reason (admin_adjust_loyalty).
// Phase 7 step 3: App errors tab is an app health view over client_errors (last 14 days): counts per hour/day/week, errors per
// day, the same problem grouped (numbers/ids/build hash removed), by app version, screen and browser, newest rows.
// Team-only page, English only (see DECISIONS D-016).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { requiredDocs, missingDocs, serverKind, listable, providerIdFor, codeText, DOC_LABEL, fileSize, checkApprove, checkPct, LANG_NAME, tipCode, tipQueues, checkLookup, checkAdjust, signedPoints, ledgerWhy, pointsCode, errorStats, browserOf, csvCell } from './admin-lib.js';

const cfg = window.YALLA_CONFIG || {};
const root = document.getElementById('root');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = d => d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' }) : '';
const toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); };
const REPORT_TYPES = { r_over: 'Asked for more money', r_noshow: 'Did not show up', r_unsafe: 'Felt unsafe', r_notdesc: 'Not as described', r_other: 'Other' };
let sb = null;
// H3: what happened to the team alert for an SOS event. 'Queued' only means a request was handed to the sender:
// it is not proof that a phone received it or that anyone saw it. Acknowledgement is the "Seen" column.
// Retest: the LATEST attempt is shown separately from earlier queue evidence (a later failure does not mean nobody was
// alerted), and events with no attempt records say their history is unknown instead of guessing.
const SOS_ALERT = { not_attempted: 'No alert attempted', disabled: 'Latest attempt: alerts are off, no alert queued',
  not_configured: 'Latest attempt: alerts not set up, no alert queued', queue_failed: 'Latest attempt could not be queued', queued: 'Alert queued (not proof of delivery)' };
const sosAlert = x => {
  if (x.dispatch_state === undefined) return '<span class="muted">Unknown (database not updated)</span>';
  if (x.alert_history === 'unknown') return `Alert history unknown (no attempt records)${x.unverified_alert_at ? ` <span class="muted">· recorded time ${when(x.unverified_alert_at)}, unverified</span>` : ''}`;
  const qAt = x.last_queued_at || (x.dispatch_state === 'queued' ? x.last_alert_at : null);
  let h = esc(SOS_ALERT[x.dispatch_state] || x.dispatch_state);
  if (x.dispatch_state === 'queued' && qAt) h += ` <span class="muted">${when(qAt)}</span>`;
  else if (x.last_queued_at) h += ` <span class="muted">· earlier alert queued ${when(x.last_queued_at)} (not proof of delivery)</span>`;
  return h;
};
let D = { sos: [], reports: [], bookings: [], apps: [], reviews: [], care: [], providers: [], errors: [], docs: [], comms: [], tips: [], owners: [], alerts: [], threads: [] };
// H5: what each list last loaded. A failed refresh keeps the rows already shown and says so; a list that never loaded
// shows an error, never "none". LS.ok[key] = time of the last good read; LS.fail / LS.denied = keys whose last read failed.
const LS = { at: 0, ok: {}, fail: {}, denied: {}, pending: {} };
const isDenied = e => !!e && (['42501', 'PGRST301', 'PGRST302'].includes(e.code) || [401, 403].includes(e.status) || /jwt|permission denied|not authori[sz]ed/i.test(e.message || ''));
const hhmm = ms => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const LIST_NAME = { sos: 'SOS', reports: 'complaints', bookings: 'bookings', apps: 'provider applications', reviews: 'reviews', care: 'care requests', providers: 'providers', errors: 'app errors', docs: 'documents', comms: 'commissions', tips: 'visitor tips', owners: 'case owners', alerts: 'alerts', threads: 'messages' };
const TAB_KEYS = { sos: ['sos'], sosmap: ['sos'], reports: ['reports'], bookings: ['bookings', 'comms'], apps: ['apps'], docs: ['docs'], tips: ['tips'], msgs: ['threads'], care: ['care'], providers: ['providers'], errors: ['errors'], reviews: ['reviews'], alerts: ['alerts'] };
const ERR_LIMIT = 2000;   // rows of client_errors read for App health (last 14 days); the page says when there were more
let tab = 'sos', range = 30, paused = false, filterQ = '';
// Open panel (reason box or approve form). While one is open, auto-refresh does not re-render (typing is kept).
let panel = null;   // { type: 'rejectDoc' | 'rejectApp' | 'unverify' | 'approve' | 'rejectTip' | 'hideTip' | 'adjust', id }
// Loyalty look-up (kept across renders; not reloaded by auto-refresh so a look-up is audited once per request).
let pts = { q: '', acct: null, hist: [], state: 'idle', msg: '' };
// Phase 10 team chat: open thread (visitor account id).
// Retest H8B: read = 'loading' | 'ok' | 'fail' | 'denied' for the open thread (readAt = last good read); pend = a reply
// whose fate is not known yet ({ body, before, state: 'sending' | 'unconfirmed' }). Drafts are kept per staff account
// and thread in this tab's sessionStorage, so Refresh, re-renders and a page reload never drop them.
let STAFF = null;
const settleP = p => Promise.resolve(p).then(r => r || { data: null, error: { message: 'no answer' } }, e => ({ data: null, error: { message: String((e && e.message) || e || 'network') } }));
const DRAFT = 'yalla-staff-draft:', OPEN = 'yalla-staff-open:', PEND = 'yalla-staff-pend:';
const dKey = th => DRAFT + (STAFF || '?') + ':' + th;
const getDraft = th => { try { return sessionStorage.getItem(dKey(th)) || ''; } catch (_) { return ''; } };
const putDraft = (th, v) => { try { if (v) sessionStorage.setItem(dKey(th), v); else sessionStorage.removeItem(dKey(th)); } catch (_) {} };
const putOpen = th => { try { if (th) sessionStorage.setItem(OPEN + STAFF, th); else sessionStorage.removeItem(OPEN + STAFF); } catch (_) {} };
const dropDrafts = () => { try { Object.keys(sessionStorage).filter(k => k.startsWith(DRAFT) || k.startsWith(OPEN) || k.startsWith(PEND)).forEach(k => sessionStorage.removeItem(k)); } catch (_) {} };
// Retest 2: a reply whose fate is unknown is kept with its thread (per staff account) so a reload or a return to the
// thread still shows "Not confirmed" and only offers Check. It records the newest message id seen before sending, so
// the check looks only at replies stored after that point. A reply sent while the tab reloaded counts as unconfirmed.
const pKey = th => PEND + (STAFF || '?') + ':' + th;
// Retest 3: the note (text + this attempt's own reference cid) is written and read back BEFORE the reply is sent; if
// this tab cannot keep it, nothing is sent. Text is never proof of delivery: with migration 20261221_01 the server says
// whether that exact attempt was stored and a retry reuses the same reference; without it ('legacy') the person decides.
const getPend = th => { try { const v = JSON.parse(sessionStorage.getItem(pKey(th)) || 'null'); return v && typeof v.body === 'string' ? { ...v, cid: v.cid || null, legacy: !!v.legacy || !v.cid, state: v.manual ? 'manual' : 'unconfirmed' } : null; } catch (_) { return null; } };
const putPend = (th, v) => { try { if (v) { const j = JSON.stringify({ body: v.body, cid: v.cid, legacy: !!v.legacy, manual: v.state === 'manual', partial: !!v.partial, capped: !!v.capped, at: v.at, anchor: v.anchor == null ? null : v.anchor }); sessionStorage.setItem(pKey(th), j); return sessionStorage.getItem(pKey(th)) === j; } sessionStorage.removeItem(pKey(th)); return sessionStorage.getItem(pKey(th)) === null; } catch (_) { return false; } };
const newCid = () => { try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (_) {} const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
let STAFF_IDS = null, STAFF_PAGES = null;   // does the backend take message references? null until an answer says so
const noFn = code => /PGRST202|could not find the function/i.test(code);
let chatGen = 0;   // every newChat() is a new generation: answers started for an older one never change the screen
const newChat = open => ({ gen: ++chatGen, rseq: 0, open: open || null, rows: [], draft: open ? getDraft(open) : '', busy: false, msg: '', read: open ? 'loading' : null, readAt: 0, pend: open ? getPend(open) : null });
let chat = newChat(null);
// An answer that never came (network, timeout) may still have been stored: that is "not confirmed", never "not sent".
const uncertain = code => /^error:.*(fetch|network|timeout|abort|load failed|no answer)/i.test(code);
async function readThread() {
  const c = chat, want = c.open; if (!want) return false;
  const seq = ++c.rseq;
  // Sprint 4: newest-first pages (20261221_02) so a long thread always shows its newest messages; without them the
  // capped legacy list (oldest 500) is used and the view is marked incomplete once it is full.
  let tt, paged = false;
  if (STAFF_PAGES !== false) {
    tt = await settleP(sb.rpc('team_thread_page', { p_user: want, p_before: null, p_limit: 200 }));
    if (tt.error && noFn(String(tt.error.code || '') + ' ' + String(tt.error.message || ''))) STAFF_PAGES = false; else paged = true;
  }
  if (!paged) tt = await settleP(sb.rpc('team_thread', { p_user: want }));
  if (chat !== c || c.rseq !== seq) return false;   // another conversation, a newer generation or a newer read owns the screen
  if (!tt.error && Array.isArray(tt.data)) {
    if (paged) {
      STAFF_PAGES = true; let rows = tt.data.slice().reverse(), more = tt.data.some(x => x.has_more);
      // Sprint 6: earlier pages already shown stay when the newest page still joins them (overlapping ids)
      if (more && c.complete !== false && c.rows.length && rows.length && rows[0].id <= c.rows[c.rows.length - 1].id) {
        const keep = c.rows.filter(m => m.id < rows[0].id); if (keep.length) { rows = [...keep, ...rows]; more = !!c.more; }
      }
      c.rows = rows; c.more = more; c.complete = true; }
    else { c.rows = tt.data; c.more = false; c.complete = tt.data.length < 500; }
    c.read = 'ok'; c.readAt = Date.now(); reviewManual(c, true); return true; }
  c.read = isDenied(tt.error) ? 'denied' : 'fail'; reviewManual(c, false); return false;   // keep the rows already shown (if any)
}
// Sprint 5: a manual choice is only as good as the view it was made on. After every thread read: a failed read resets it
// to "Not confirmed" (Check again; text kept); a capped/incomplete view keeps only the no-write choices.
// Sprint 6: a successful page is not the whole thread. "Send again" needs a view that shows every message that could be
// that attempt: the whole thread (no earlier pages) or everything since its anchor (the newest stored message when the
// attempt began; ids only grow). A capped older-server list never qualifies.
// Sprint 7: the messages the person reviewed (after the attempt's anchor, or all shown); a final read that changes them
// withdraws the choice until the person looks again.
const reviewed = (c, p) => c.rows.filter(m => p.anchor == null || m.id > p.anchor).map(m => m.id).join(',');
const covered = (c, p) => c.read === 'ok' && c.complete !== false && (!c.more || (p && p.anchor != null && c.rows.length > 0 && c.rows[0].id <= p.anchor));
function reviewManual(c, ok) {
  const p = c.pend; if (!p || p.state !== 'manual') return;
  if (!ok) { p.state = 'unconfirmed'; p.partial = false; putPend(c.open, p); c.msg = 'Could not refresh the conversation, so your earlier choice was reset. Your text is kept; check again.'; return; }
  if (c.complete === false) p.capped = true;   // a capped older-server list stays decisive: never "send again" for this attempt
  const part = !!p.capped || !covered(c, p); if (part !== !!p.partial) { p.partial = part; putPend(c.open, p); } else if (p.capped) putPend(c.open, p);
}
let alertMsg = ''; // Phase 11 alerts form status

async function staffAttempt(c, th, body, cid, legacy, anchor) {
  const now = c.rows.length ? c.rows[c.rows.length - 1].id : null;
  const p = { body, cid, legacy: !!legacy, at: Date.now(), state: 'sending', anchor: anchor != null && (now == null || anchor < now) ? anchor : now };
  if (!putPend(th, p)) { c.msg = 'Not sent: this tab could not keep a recovery note for the reply (its storage refused), so nothing was sent. Your text is still in the box.'; render(); return; }
  c.draft = body; putDraft(th, body); c.busy = true; c.pend = p; c.msg = 'Sending…'; render();
  let code = 'error:no answer';
  if (!p.legacy) { code = await rpcCode('team_reply', { p_user: th, p_body: body, p_client_id: cid }); if (noFn(code)) { STAFF_IDS = false; p.legacy = true; } else if (code.startsWith('ok:')) STAFF_IDS = true; }
  if (p.legacy) code = await rpcCode('team_reply', { p_user: th, p_body: body });   // older backend: no reference (nothing ran on the first call)
  // the outcome is stored with its thread even if the screen moved on, so a later visit shows the truth
  const ok = code.startsWith('ok:'), unsure = !ok && (uncertain(code) || code === 'unknown');   // 'unknown': nothing stored while references are restored
  if (ok) { putPend(th, null); putDraft(th, ''); } else if (!unsure) putPend(th, null); else { p.state = 'unconfirmed'; putPend(th, p); }
  if (chat !== c) return;
  c.busy = false;
  if (ok) { c.pend = null; c.draft = ''; c.msg = 'Sent. The visitor sees it in the app.'; await readThread(); }
  else if (unsure) { p.state = 'unconfirmed'; c.msg = code === 'unknown' ? "The server's message records are being restored, so replies are paused. Nothing was stored; your text is kept. Check later." : 'No answer from the server. Check before sending again, so the visitor does not get it twice.'; }
  else { c.pend = null; c.msg = 'Not sent: ' + code + '. Your text is still in the box.'; }
  if (chat === c) { render(); const r = document.getElementById('msg-reply'); if (r) r.focus(); }
}
function captcha() {
  if (!cfg.turnstileSiteKey) return Promise.resolve(undefined);
  return new Promise(res => {
    const go = () => { const box = document.getElementById('cf'); window.turnstile.render(box, { sitekey: cfg.turnstileSiteKey, appearance: 'interaction-only', callback: res, 'error-callback': () => res(undefined) }); };
    if (window.turnstile) return go();
    const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.onload = go; s.onerror = () => res(undefined); document.head.appendChild(s);
  });
}

function login(msg = '') {
  document.getElementById('out').hidden = true; document.getElementById('who').textContent = '';
  root.innerHTML = `<main><div class="login"><h2>Sign in</h2><div class="muted xs">For the Yalla team only. Use the email and password of your Yalla account.</div>
  <label>Email<input id="em" type="email" autocomplete="username"></label><label>Password<input id="pw" type="password" autocomplete="current-password"></label>
  <div id="cf" style="margin-top:12px"></div><button class="btn" id="go" style="width:100%;margin-top:14px">Sign in</button><div class="msg" role="alert">${esc(msg)}</div></div></main>`;
  document.getElementById('go').onclick = async () => {
    const b = document.getElementById('go'); b.disabled = true; b.textContent = 'Checking…';
    const captchaToken = await captcha();
    const { error } = await sb.auth.signInWithPassword({ email: document.getElementById('em').value.trim(), password: document.getElementById('pw').value, options: { captchaToken } });
    if (error) return login(error.message);
    start();
  };
}

function accessUnknown(email) {
  root.innerHTML = `<main><section class="panel" role="alert" style="max-width:560px;margin:40px auto"><h2>Could not check team access</h2><p>The check for <b>${esc(email)}</b> did not get an answer (connection or server). Nothing is shown until it does.</p>
  <div class="row"><button class="btn" id="acc-retry">Try again</button><button class="btn sec" id="acc-out">Sign out</button></div></section></main>`;
  document.getElementById('acc-retry').onclick = () => start();
  document.getElementById('acc-out').onclick = async () => { await sb.auth.signOut(); login(); };
}
async function start() {
  const { data } = await sb.auth.getSession();
  const u = data.session && data.session.user;
  if (!u || u.is_anonymous) return login();
  const { data: ok, error: aerr } = await sb.rpc('is_admin').then(x => x, e => ({ data: null, error: e || {} }));
  if (aerr || (ok !== true && ok !== false)) return accessUnknown(u.email);   // H5: a failed check is not a "no"
  if (!ok) { await sb.auth.signOut(); return login(`${u.email} is not on the Yalla team list yet. Ask the project owner to add it in Supabase (table: admins).`); }
  document.getElementById('who').textContent = u.email; const out = document.getElementById('out'); out.hidden = false; out.onclick = async () => { dropDrafts(); chat = newChat(null); await sb.auth.signOut(); login(); };
  STAFF = u.id;   // drafts are kept per staff account
  try { const th = sessionStorage.getItem(OPEN + STAFF); if (th) { tab = 'msgs'; chat = newChat(th); paused = true; } } catch (_) {}
  render();   // Loading states first
  await load(softRender); render();
  sb.channel('team').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'sos_events' }, async () => { toast('New SOS event recorded'); await refreshAll(); }).subscribe();
  setInterval(async () => { const ae = document.activeElement; if (paused || panel || (ae && root.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) return; await refreshAll(); }, 30000);
}

// Retest H5: every list is read on its own and committed as soon as it answers (one slow list never holds the others
// back); LS.pending marks lists still being read, so the screen shows Loading / Refreshing instead of an old or empty view.
async function load(onEach) {
  const settle = p => Promise.resolve(p).then(r => r || { data: null, error: { message: 'no answer' } }, e => ({ data: null, error: { message: String((e && e.message) || e || 'network') } }));
  const q = (t, o = 'created_at', n = 200) => settle(sb.from(t).select('*').order(o, { ascending: false }).limit(n));
  let fresh = false;
  const take = (key, res, map) => {
    delete LS.pending[key];
    if (res && !res.error && Array.isArray(res.data)) { D[key] = map ? map(res.data) : res.data; LS.ok[key] = Date.now(); delete LS.fail[key]; delete LS.denied[key]; fresh = true; return true; }
    LS.fail[key] = 1; if (isDenied(res && res.error)) LS.denied[key] = 1; else delete LS.denied[key]; return false;   // keep what was there
  };
  const step = (key, pr, map) => pr.then(res => { take(key, res, map); if (onEach) onEach(); });
  const lists = { sos: q('sos_events'), reports: q('reports'), bookings: q('bookings'), apps: q('provider_applications'), reviews: q('reviews'), care: q('care_requests'),
    errors: settle(sb.from('client_errors').select('*').gte('created_at', new Date(Date.now() - 14 * 86400000).toISOString()).order('created_at', { ascending: false }).limit(ERR_LIMIT)),
    docs: q('provider_documents', 'created_at', 500), comms: q('booking_commissions', 'created_at', 500), tips: q('community_tips', 'created_at', 500),
    threads: settle(sb.rpc('team_threads')), owners: settle(sb.from('case_owners').select('*')), alerts: settle(sb.rpc('team_alerts_list')) };
  Object.keys(lists).concat('providers').forEach(k => { LS.pending[k] = 1; });
  const provs = Promise.all([settle(sb.from('providers').select('*').order('name')), settle(sb.from('provider_private').select('*'))]).then(([p, pp]) => {
    const oldPriv = Object.fromEntries((D.providers || []).map(x => [x.id, x]));
    const privOk = pp && !pp.error && Array.isArray(pp.data), priv = privOk ? pp.data : [];
    take('providers', p, rows => rows.map(x => Object.assign({}, privOk ? priv.find(y => y.provider_id === x.id) || {} : oldPriv[x.id] || {}, x, { id: x.id })));
    if (!privOk) { LS.fail.providers = 1; if (isDenied(pp && pp.error)) LS.denied.providers = 1; }
    if (onEach) onEach();
  });
  const chatRead = readThread();
  await Promise.all([...Object.entries(lists).map(([k, pr]) => step(k, pr)), provs, chatRead]);
  if (fresh) LS.at = Date.now();
  if (!Object.keys(LS.fail).length) LS.full = Date.now();   // retest 2: only a check in which every list answered is a full check
}

const sel = (table, id, cur, opts, label) => `<select data-t="${table}" data-id="${esc(id)}" aria-label="${esc(label)}">${opts.map(o => `<option ${o === cur ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
const egp = n => 'EGP ' + Number(n || 0).toLocaleString('en-GB');
const tag = s => `<span class="tag ${esc(s)}">${esc(s)}</span>`;

// Who a document belongs to: the application (by user) or the provider.
function ownerOf(d) {
  const app = D.apps.find(a => a.id === d.application_id) || D.apps.find(a => a.user_id && a.user_id === d.user_id);
  const prov = d.provider_id && D.providers.find(p => p.id === d.provider_id);
  return prov ? `<b>${esc(prov.name)}</b><div class="xs muted">provider ${esc(prov.id)}</div>` : app ? `<b>${esc(app.name)}</b><div class="xs muted">applicant · ${esc(app.kind)}${app.city ? ' · ' + esc(app.city) : ''}</div>` : `<span class="muted xs">account ${esc(String(d.user_id || '').slice(0, 8))}</span>`;
}

function reasonPanel(title, hint, btn) {
  return `<section class="panel" aria-labelledby="pn-t"><h2 id="pn-t">${esc(title)}</h2><p class="xs muted">${esc(hint)}</p>
  <label for="rn">Reason (at least 3 characters)</label><textarea id="rn" maxlength="500" rows="3"></textarea>
  <div class="row"><button class="btn" id="rn-ok">${esc(btn)}</button><button class="btn sec" id="pn-no">Cancel</button></div><div class="msg" id="pn-msg" role="alert"></div></section>`;
}

function approvePanel(a) {
  const k = serverKind(a.kind);
  return `<section class="panel" aria-labelledby="pn-t"><h2 id="pn-t">Approve ${esc(a.name)}</h2>
  <p class="xs muted">Creates the provider linked to the applicant's own sign-in, marked verified (documents checked), and <b>hidden from the app</b> until you tick “Listed in app” — after they have added services and free times. Rating starts empty. Kind: ${esc(k)}.${listable(k) ? '' : ' <b>This kind can’t be listed in the app yet</b> (the app shows listed providers as bookable guides).'}</p>
  <div class="grid"><div><label for="ap-id">Provider id (a–z, 0–9, - or _)</label><input id="ap-id" value="${esc(providerIdFor(a))}" maxlength="40" autocomplete="off"></div>
  <div><label for="ap-egp">Starting price, EGP (from the applicant)</label><input id="ap-egp" type="number" inputmode="numeric" min="1" max="1000000" step="1"></div>
  <div><label for="ap-en">Service name in English</label><input id="ap-en" maxlength="120" value="${esc(((a.kind || 'guide').replace(/^./, c => c.toUpperCase())) + (a.city ? ' · ' + a.city : ''))}"></div>
  <div><label for="ap-ar">Service name in Arabic (optional)</label><input id="ap-ar" maxlength="120" dir="rtl"></div></div>
  <div class="row"><button class="btn" id="ap-ok">Approve and verify</button><button class="btn sec" id="pn-no">Cancel</button></div><div class="msg" id="pn-msg" role="alert"></div></section>`;
}

function docChips(a) {
  if (!a.user_id) return '<span class="xs muted">Applied without a sign-in account: ask them to apply from provider.html so documents can be checked.</span>';
  const docs = D.docs.filter(d => d.user_id === a.user_id);
  const miss = missingDocs(docs, a.kind);
  const pend = docs.filter(d => d.status === 'pending').length;
  return `<ul class="chips">${requiredDocs(a.kind).map(k => `<li class="${miss.includes(k) ? 'miss' : 'ok'}">${miss.includes(k) ? '✗' : '✓'} ${esc(DOC_LABEL[k])}</li>`).join('')}</ul>${pend ? `<button class="linkbtn xs" data-tab="docs">${pend} waiting for review</button>` : ''}`;
}

const ERR_NOTE = 'Errors come from visitors’ apps: at most 5 per visit and at most 60 a minute for everyone are kept, for 30 days. They hold the message, file and line, app version, screen and browser — no account, name or location. This page shows when something breaks; it does not show whether the site is reachable.';
const TOPIC_NAME = { general: 'General', trip: 'Trip help', booking: 'Booking', medical: 'Health', safety: 'Safety' };
// Phase 11 (D-038): who owns each case and by when the first reply is due. Targets match what the app promises.
const SLA_H = { report: 24, care: 24, chat: 24 };
const ownerOf2 = (kind, ref) => ((D.owners || []).find(o => o.kind === kind && o.ref === String(ref)) || {}).owner || '';
const ownerCell = (kind, ref) => `<input class="own" data-owner="${kind}" data-ref="${esc(ref)}" value="${esc(ownerOf2(kind, ref))}" maxlength="40" placeholder="Unassigned" aria-label="Owner" list="team-names">`;
function dueInfo(fromIso, kind, open) {
  if (!open || !fromIso) return null;
  const due = new Date(fromIso).getTime() + SLA_H[kind] * 3600000, left = due - Date.now();
  return { due, late: left < 0, left };
}
function dueCell(fromIso, kind, open) {
  const d = dueInfo(fromIso, kind, open); if (!d) return '<span class="muted xs">—</span>';
  const h = Math.floor(Math.abs(d.left) / 3600000), m = Math.floor(Math.abs(d.left) % 3600000 / 60000);
  return d.late ? `<span class="late">Late by ${h ? h + ' h ' : ''}${m} min</span>` : `<span class="xs">Reply by ${when(new Date(d.due).toISOString())}<br><span class="muted">${h} h ${m} min left</span></span>`;
}
function lateCases() {
  const n = (D.reports || []).filter(x => x.status === 'open' && (dueInfo(x.created_at, 'report', true) || {}).late).length
    + (D.care || []).filter(x => x.status === 'new' && (dueInfo(x.created_at, 'care', true) || {}).late).length
    + (D.threads || []).filter(x => x.unread > 0 && (dueInfo(x.last_at, 'chat', true) || {}).late).length;
  return n;
}
const teamNames = () => `<datalist id="team-names">${[...new Set((D.owners || []).map(o => o.owner))].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
const ALERT_LEVEL = { info: 'Information', warning: 'Warning', closure: 'Closure' };
const CITIES = ['', 'cairo', 'giza', 'luxor', 'aswan', 'alexandria', 'hurghada', 'sharm', 'siwa'];
const ALERT_CODE = { not_allowed: 'Not allowed: your account is not on the team list.', bad_level: 'Choose a type.', bad_title: 'Title: 3 to 90 characters (Arabic too, if you fill it).', bad_body: 'Message: 3 to 400 characters (Arabic too, if you fill it).', bad_hours: 'Choose how long it shows.', bad_place: 'Place id: lowercase letters, numbers, - or _ (e.g. pyramids).', bad_city: 'Choose a city from the list.', rate_limited: 'Too many alerts in the last hour (30). Wait a little.', not_found: 'Already withdrawn.' };
const VIEWS = {
  alerts: () => {
    const A = D.alerts || [], now = Date.now();
    const on = a => !a.withdrawn_at && new Date(a.ends_at).getTime() > now;
    return `<h2 class="h">Alerts for visitors</h2><p class="xs muted">Short notices shown on the app's Home screen (and on a place's page when you give its id), always with the time posted. Use them for closures, road or transport problems and weather warnings. Write only what the team has checked; say where the information comes from in the message.</p>
    <form id="al-form" class="panel" style="margin-bottom:16px"><div class="grid">
     <div><label for="al-lv">Type</label><select id="al-lv">${Object.entries(ALERT_LEVEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
     <div><label for="al-h">Show for</label><select id="al-h">${[[3, '3 hours'], [6, '6 hours'], [12, '12 hours'], [24, '1 day'], [48, '2 days'], [72, '3 days'], [168, '1 week'], [720, '30 days']].map(([h, l]) => `<option value="${h}"${h === 24 ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
     <div><label for="al-te">Title in English</label><input id="al-te" maxlength="90" required></div>
     <div><label for="al-ta">Title in Arabic (optional)</label><input id="al-ta" maxlength="90" dir="rtl"></div>
     <div><label for="al-be">Message in English</label><textarea id="al-be" rows="3" maxlength="400" required></textarea></div>
     <div><label for="al-ba">Message in Arabic (optional)</label><textarea id="al-ba" rows="3" maxlength="400" dir="rtl"></textarea></div>
     <div><label for="al-pl">Place id (optional, e.g. pyramids)</label><input id="al-pl" maxlength="60" autocomplete="off" pattern="[a-z0-9_-]{1,60}"></div>
     <div><label for="al-ci">City (optional)</label><select id="al-ci">${CITIES.map(c => `<option value="${c}">${c || '— any —'}</option>`).join('')}</select></div></div>
     <div class="row"><button class="btn" type="submit" id="al-ok">Post alert</button><span class="msg" role="status" id="al-st">${esc(alertMsg)}</span></div></form>` +
     (A.length ? `<table><tr><th>Posted</th><th>Type</th><th>Title</th><th>Place / city</th><th>Shows until</th><th>State</th><th class="acts"></th></tr>${A.map(a => `<tr><td>${when(a.created_at)}<div class="xs muted">${esc(a.posted_by || '')}</div></td><td>${tag(ALERT_LEVEL[a.level] || a.level)}</td><td><b dir="auto">${esc(a.title_en)}</b><div class="xs" dir="auto">${esc(a.body_en)}</div>${a.title_ar ? `<div class="xs" dir="rtl">${esc(a.title_ar)}</div>` : ''}</td><td>${esc(a.place_key || '—')} / ${esc(a.city || '—')}</td><td>${when(a.ends_at)}</td><td>${a.withdrawn_at ? 'Withdrawn' : on(a) ? '<b>Showing</b>' : 'Ended'}</td><td class="acts">${on(a) ? `<button class="btn sec sm" data-alwd="${a.id}">Withdraw</button>` : ''}</td></tr>`).join('')}</table>` : `<div class="empty">No alerts yet.</div>`);
  },
  msgs: () => {
    const T = D.threads || [];
    if (chat.open) {
      const th = T.find(x => x.thread_user === chat.open) || {};
      return `<p><button class="btn sec sm" id="msg-back">← All conversations</button></p><h2 class="h">Conversation ${esc(String(chat.open).slice(0, 8))} ${th.guest ? '<span class="tag">guest</span>' : ''} ${th.last_topic ? tag(TOPIC_NAME[th.last_topic] || th.last_topic) : ''}</h2>
      <p class="xs muted">Reply in the visitor’s language when you can. Never ask for card numbers or passwords. For emergencies tell them to call 122 (police) or 123 (ambulance) first.</p>
      ${chatState()}
      ${chat.readAt && chat.complete === false ? '<p class="xs muted" role="note">This conversation is long and this server only shows its first 500 messages: newer ones may be missing below.</p>' : ''}
      ${chat.more ? `<p><button class="btn sec sm" id="msg-older"${chat.olderBusy ? ' disabled aria-busy="true"' : ''}>Show earlier messages</button></p>` : ''}
      <div class="thread">${chat.readAt ? (chat.rows.map(m => `<div class="tmsg ${m.sender}"><div dir="auto" style="white-space:pre-wrap">${esc(m.body)}</div><div class="xs muted">${m.sender === 'team' ? 'Team' + (m.team_member ? ' · ' + esc(m.team_member) : '') : 'Visitor'} · ${when(m.created_at)} · ${esc(TOPIC_NAME[m.topic] || m.topic)}</div></div>`).join('') || '<div class="empty">No messages in this conversation yet.</div>') : ''}
      ${chat.pend ? `<div class="tmsg team pend" aria-live="polite"><div dir="auto" style="white-space:pre-wrap">${esc(chat.pend.body)}</div><div class="xs muted">${chat.pend.state === 'sending' ? 'Sending…' : '<b>Not confirmed</b>: it may or may not have reached the visitor.'}</div></div>` : ''}</div>
      ${chat.pend && chat.pend.state === 'manual' ? (chat.pend.partial
        ? `<div class="stalebar" role="alert"><p>${chat.pend.capped ? "This server can't show the newest messages of this long conversation, so not seeing your reply here does not mean it wasn't sent. Yalla will not resend it." : "Earlier messages are not all shown, so not seeing your reply here does not mean it wasn't sent. Show earlier messages until your reply's time is covered, or keep it as a draft."}</p><button class="btn sm" id="msg-mine">Yes, it is there</button> <button class="btn sec sm" id="msg-keep">Keep it as a draft</button></div>`
        : `<div class="stalebar" role="alert"><p>This server cannot say whether this exact reply was stored (it keeps no message reference yet). Look at the conversation above: is your reply there?</p><button class="btn sm" id="msg-mine">Yes, it is there</button> <button class="btn sec sm" id="msg-again">No, send it again</button></div>`) : ''}
      <label class="f">Your reply<textarea id="msg-reply" rows="4" maxlength="1000" dir="auto">${esc(chat.draft)}</textarea></label>
      <p>${chat.pend && chat.pend.state === 'unconfirmed' ? `<button class="btn" id="msg-check">Check, and send only if it is missing</button>` : `<button class="btn" id="msg-send" ${chat.busy || !chat.readAt || chat.pend ? 'disabled' : ''}>Send reply</button>`} <span id="msg-st" role="status">${esc(chat.msg || (!chat.readAt ? 'Send is available once this conversation has loaded.' : ''))}</span></p>`;
    }
    return `<h2 class="h">Visitor messages (${T.length})</h2><p class="xs muted">Visitors write from “Chat with the Yalla team”. If configured, incoming messages can queue a phone notification without message text. Check the dashboard for the source of truth. The app tells visitors there is no 24-hour cover yet.</p>` +
      (T.length ? `${teamNames()}<table class="docs"><tr><th>Last message</th><th>Account</th><th>Topic</th><th>Text</th><th>Unread</th><th>Owner</th><th>First reply</th><th class="acts"></th></tr>${T.map(x => `<tr><td>${when(x.last_at)}</td><td data-l="Account">${esc(String(x.thread_ref))}${x.guest ? ' <span class="tag">guest</span>' : ''}</td><td data-l="Topic">${tag(TOPIC_NAME[x.last_topic] || x.last_topic)}</td><td data-l="Text"><div dir="auto" class="tlast">${esc(x.last_body)}</div></td><td data-l="Unread">${x.unread ? `<b>${x.unread}</b>` : '0'}</td><td data-l="Owner">${ownerCell('chat', x.thread_user)}</td><td data-l="First reply">${dueCell(x.last_at, 'chat', x.unread > 0)}</td><td class="acts"><button class="btn sm" data-msgopen="${esc(x.thread_user)}">Open</button></td></tr>`).join('')}</table>` : '<div class="empty">No visitor messages yet.</div>');
  },
  sos: () => D.sos.length ? `<table><tr><th>When</th><th>Status</th><th>Location</th><th>Language</th><th>Booking</th><th>Team alert</th><th>Seen</th></tr>${D.sos.map(x => `<tr><td>${when(x.created_at)}</td><td>${sel('sos_events', x.id, x.status, ['new', 'contacted', 'closed'], 'SOS status')}</td><td>${Number.isFinite(x.lat) && Number.isFinite(x.lng) ? `<a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${x.lat},${x.lng}">Open map</a> <span class="xs muted">±${x.accuracy_m || '?'} m</span>` : '<span class="muted">No location shared</span>'}</td><td>${esc(x.language)}</td><td class="xs muted">${esc(x.booking_local_id || '—')}</td><td class="xs">${sosAlert(x)}</td><td>${x.acknowledged_at ? `<span class="xs muted">${when(x.acknowledged_at)}</span>` : `<button class="btn sm" data-ack="${esc(x.id)}">I’m handling it</button>${x.escalations ? `<div class="xs" style="color:#B42318">Escalation attempts: ${x.escalations} (attempts, not deliveries)</div>` : ''}`}</td></tr>`).join('')}</table>` : `<div class="empty">No SOS events.</div>`,
  reports: () => D.reports.length ? `${teamNames()}<table class="docs"><tr><th>Case</th><th>Status</th><th>Owner</th><th>First reply</th><th>Problem</th><th>Details</th><th>When</th></tr>${D.reports.map(x => `<tr><td><b>${esc(x.case_no)}</b></td><td data-l="Status">${sel('reports', x.id, x.status, ['open', 'in_progress', 'refunded', 'resolved'], 'Complaint status')}</td><td data-l="Owner">${ownerCell('report', x.id)}</td><td data-l="First reply">${dueCell(x.created_at, 'report', x.status === 'open')}</td><td data-l="Problem">${esc(REPORT_TYPES[x.type] || x.type)}</td><td data-l="Details">${esc(x.details) || '<span class="muted">—</span>'}</td><td data-l="When">${when(x.created_at)}</td></tr>`).join('')}</table>` : `<div class="empty">No complaints.</div>`,
  bookings: () => { const cm = Object.fromEntries(D.comms.map(c => [c.booking_id, c]));
    return D.bookings.length ? `<table><tr><th>When booked</th><th>Status</th><th>Service</th><th>Price</th><th>Date</th><th>Commission (not charged)</th></tr>${D.bookings.map(x => `<tr><td>${when(x.created_at)}</td><td>${sel('bookings', x.id, x.status, ['confirmed', 'accepted', 'declined', 'started', 'completed', 'reported', 'cancelled'], 'Booking status')}</td><td><b>${esc(x.title)}</b><div class="xs muted">${esc(x.subtitle)}</div></td><td>${egp(x.total_egp)}</td><td>${x.scheduled_for ? when(x.scheduled_for) : '<span class="muted">now</span>'}</td><td>${cm[x.id] ? `${egp(cm[x.id].commission_egp)} <span class="xs muted">(${Number(cm[x.id].commission_pct)} %)</span>` : '<span class="muted">—</span>'}</td></tr>`).join('')}</table><p class="xs muted">Commission is recorded for the team only and is never charged: online payments are not set up.</p>` : `<div class="empty">No bookings yet.</div>`; },
  docs: () => {
    const pend = D.docs.filter(d => d.status === 'pending').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    const done = D.docs.filter(d => d.status !== 'pending');
    const p = panel && panel.type === 'rejectDoc' ? D.docs.find(d => d.id === panel.id) : null;
    const row = (d, actions) => `<tr><td>${when(d.created_at)}</td><td>${ownerOf(d)}</td><td><b>${esc(DOC_LABEL[d.kind] || d.kind)}</b><div class="xs muted"><bdi dir="ltr">${esc(d.file_name || '—')}</bdi> · ${esc(fileSize(d.size_bytes))}</div></td><td>${tag(d.status)}${d.review_note ? `<div class="xs muted">${esc(d.review_note)}</div>` : ''}${d.reviewed_by ? `<div class="xs muted">${esc(d.reviewed_by)} · ${when(d.reviewed_at)}</div>` : ''}</td><td class="acts"><button class="btn sec sm" data-open="${esc(d.id)}">Open file</button>${actions ? `<button class="btn sm" data-accept="${esc(d.id)}">Accept</button><button class="btn sec sm" data-rejdoc="${esc(d.id)}">Not accepted…</button>` : ''}</td></tr>`;
    const head = '<tr><th>Sent</th><th>Person</th><th>Document</th><th>State</th><th class="acts">Actions</th></tr>';
    return (p ? reasonPanel(`Not accept ${DOC_LABEL[p.kind] || p.kind}`, 'The person sees this reason in the provider app and can upload a new file.', 'Send — not accepted') : '') +
      `<h2 class="h">Waiting for review (${pend.length})</h2><p class="xs muted">Files are private. “Open file” makes a link that works for 60 seconds. Check the name matches the application, the document is readable and not expired.</p>` +
      (pend.length ? `<table class="docs">${head}${pend.map(d => row(d, true)).join('')}</table>` : '<div class="empty">No documents waiting.</div>') +
      `<h2 class="h">Checked</h2>` + (done.length ? `<table class="docs">${head}${done.map(d => row(d, false)).join('')}</table>` : '<div class="empty">None yet.</div>');
  },
  apps: () => {
    const a0 = panel && (panel.type === 'approve' || panel.type === 'rejectApp') ? D.apps.find(a => a.id === panel.id) : null;
    const top = a0 ? (panel.type === 'approve' ? approvePanel(a0) : reasonPanel(`Not approve ${a0.name}`, 'The applicant sees this reason in the provider app. This is final.', 'Send — not approved')) : '';
    return top + (D.apps.length ? `<table class="docs apps"><tr><th>Applied</th><th>Status</th><th>Name</th><th>Contact</th><th>Offers</th><th>Documents</th><th>Languages · Licence</th><th class="acts">Decision</th></tr>${D.apps.map(x => { const ph = (x.phone || '').replace(/[^\d+]/g, ''); const closed = ['approved', 'rejected'].includes(x.status);
      const miss = x.user_id ? missingDocs(D.docs.filter(d => d.user_id === x.user_id), x.kind) : null;
      return `<tr><td>${when(x.created_at)}</td><td>${closed ? tag(x.status) : sel('provider_applications', x.id, x.status || 'new', ['new', 'called', 'vetting'], 'Application status')}</td><td><b>${esc(x.name)}</b><div class="xs muted">${esc(x.city)}</div></td><td><a href="tel:${esc(ph)}">${esc(x.phone)}</a><br><a class="xs" target="_blank" rel="noopener" href="https://wa.me/${esc(ph.replace('+', ''))}">WhatsApp</a></td><td>${esc(x.kind)}${serverKind(x.kind) !== x.kind ? `<div class="xs muted">treated as ${esc(serverKind(x.kind))}</div>` : ''}${listable(serverKind(x.kind)) ? '' : '<div class="xs muted">can’t be listed in the app yet</div>'}</td><td>${docChips(x)}</td><td class="xs">${esc(x.languages) || '—'}<br>${esc(x.licence_no) || '<span class="muted">no licence given</span>'}</td><td class="acts">${closed ? (x.status === 'approved' ? `<span class="xs">provider <b>${esc(x.provider_id || '')}</b></span>` : `<span class="xs muted">${esc(x.decision_note || '')}</span>`) + (x.reviewed_by ? `<div class="xs muted">${esc(x.reviewed_by)} · ${when(x.reviewed_at)}</div>` : '') : `<button class="btn sm" data-approve="${esc(x.id)}" ${miss && !miss.length ? '' : 'aria-describedby="nd-' + esc(x.id) + '"'}>Approve…</button><button class="btn sec sm" data-rejapp="${esc(x.id)}">Not approve…</button>${miss && !miss.length ? '' : `<div class="xs muted" id="nd-${esc(x.id)}">${x.user_id ? 'Documents still needed' : 'No sign-in account'}</div>`}`}</td></tr>`; }).join('')}</table>` : `<div class="empty">No applications yet. Providers apply at provider.html (sign in, then the application form) or in the app: Help → Join Yalla as a provider.</div>`);
  },
  tips: () => {
    const { pending, approved, closed } = tipQueues(D.tips);
    const p = panel && (panel.type === 'rejectTip' || panel.type === 'hideTip') ? D.tips.find(t => String(t.id) === panel.id) : null;
    const row = (t, acts) => `<tr><td>${when(t.created_at)}</td><td><div dir="auto" lang="${esc(t.lang)}" style="white-space:pre-wrap">${esc(t.body)}</div></td><td>${t.place_id ? `<bdi dir="ltr">${esc(t.place_id)}</bdi>` : '<span class="muted">general</span>'}<div class="xs muted">${esc(LANG_NAME[t.lang] || t.lang)} · account ${esc(String(t.user_id || '').slice(0, 8))}</div></td><td>${tag(t.status)}${t.review_note ? `<div class="xs muted">${esc(t.review_note)}</div>` : ''}${t.reviewed_by ? `<div class="xs muted">${esc(t.reviewed_by)} · ${when(t.reviewed_at)}</div>` : ''}</td><td class="acts">${acts}</td></tr>`;
    const head = '<tr><th>Sent</th><th>Tip</th><th>Place · language</th><th>State</th><th class="acts">Actions</th></tr>';
    const top = p ? (panel.type === 'rejectTip' ? reasonPanel('Not approve this tip', 'The author sees this reason under “My tips”. The tip is never shown to other visitors.', 'Send — not approved')
      : reasonPanel('Hide this tip', 'It disappears from place pages at once. The author sees this reason under “My tips”.', 'Hide tip')) : '';
    return top + `<h2 class="h">Waiting for review (${pending.length})</h2><p class="xs muted">Approve only practical, polite tips about visiting Egypt. Not approve: advertising, personal details (phone numbers, names of private people), prices presented as official, medical or safety claims, or anything rude. Approved tips are shown without the author’s name.</p>` +
      (pending.length ? `<table class="docs">${head}${pending.map(t => row(t, `<button class="btn sm" data-tipok="${esc(t.id)}">Approve</button><button class="btn sec sm" data-rejtip="${esc(t.id)}">Not approve…</button>`)).join('')}</table>` : '<div class="empty">No tips waiting.</div>') +
      `<h2 class="h">Shown to visitors (${approved.length})</h2>` + (approved.length ? `<table class="docs">${head}${approved.map(t => row(t, `<button class="btn sec sm" data-hidetip="${esc(t.id)}">Hide…</button>`)).join('')}</table>` : '<div class="empty">None yet.</div>') +
      `<h2 class="h">Not approved or hidden</h2>` + (closed.length ? `<table class="docs">${head}${closed.map(t => row(t, '')).join('')}</table>` : '<div class="empty">None yet.</div>');
  },
  care: () => D.care.length ? `${teamNames()}<table class="docs"><tr><th>Received</th><th>Status</th><th>Owner</th><th>First reply</th><th>Hospital</th><th>Treatment</th><th>When</th><th>Contact</th></tr>${D.care.map(x => { const c = x.contact || ''; const ph = c.replace(/[^\d+]/g, ''); const link = c.includes('@') ? `<a href="mailto:${esc(c)}">${esc(c)}</a>` : `<a href="tel:${esc(ph)}">${esc(c)}</a><br><a class="xs" target="_blank" rel="noopener" href="https://wa.me/${esc(ph.replace('+', ''))}">WhatsApp</a>`; return `<tr><td>${when(x.created_at)}</td><td data-l="Status">${sel('care_requests', x.id, x.status, ['new', 'contacted', 'quoted', 'booked', 'closed'], 'Care request status')}</td><td data-l="Owner">${ownerCell('care', x.id)}</td><td data-l="First reply">${dueCell(x.created_at, 'care', x.status === 'new')}</td><td data-l="Hospital">${esc(x.hospital)}</td><td data-l="Treatment">${esc(x.treatment)}</td><td data-l="When">${esc(x.preferred_when) || '—'}</td><td data-l="Contact">${link}</td></tr>`; }).join('')}</table>` : `<div class="empty">No care requests yet. Visitors send them from Care → Request quote.</div>`,
  points: () => {
    const a = pts.acct;
    const form = `<form id="lf" role="search" aria-label="Look up a visitor’s points" class="lookup"><label for="lq">Visitor’s account email or account id (exact)</label><div class="lrow"><input id="lq" type="search" value="${esc(pts.q)}" autocomplete="off" maxlength="320" spellcheck="false" aria-describedby="lq-h"><button class="btn" type="submit">Look up</button></div>
      <p class="xs muted" id="lq-h">Exact match only, no partial search. Each look-up that finds an account is recorded in the audit log. Points come only from completed bookings with Yalla providers (1 point per full EGP 10) and have no cash value; they cannot be exchanged yet.</p></form>`;
    const st = `<div role="status">${pts.state === 'loading' ? '<p class="muted">Looking up…</p>' : pts.state === 'none' ? '<div class="empty">No account with exactly that email or id.</div>' : ''}</div><div role="alert">${pts.state === 'error' ? `<div class="empty">${esc(pts.msg)}</div>` : ''}</div>`;
    if (!a) return form + st;
    const top = panel && panel.type === 'adjust' ? `<section class="panel" aria-labelledby="pn-t"><h2 id="pn-t">Correct points for ${esc(a.email || 'this account')}</h2>
      <p class="xs muted">Current balance: ${esc(signedPoints(a.balance).replace(/^\+/, ''))}. Use a minus sign to remove points; the balance cannot go below 0. The visitor reads your reason in their points history. Your email is kept for the team and in the audit log, and is not shown to the visitor.</p>
      <label for="lp">Points to add or remove (for example 50 or -20)</label><input id="lp" type="number" step="1" min="-100000" max="100000">
      <label for="rn">Reason the visitor will read (at least 3 characters)</label><textarea id="rn" maxlength="300" rows="3"></textarea>
      <div class="row"><button class="btn" id="lp-ok">Save correction</button><button class="btn sec" id="pn-no">Cancel</button></div><div class="msg" id="pn-msg" role="alert"></div></section>` : '';
    const rows = pts.hist.map(r => `<tr><td>${when(r.created_at)}</td><td><b><bdi dir="ltr">${esc(signedPoints(r.points))}</bdi></b></td><td>${esc(ledgerWhy(r))}</td><td class="xs">${r.created_by === 'system' ? '<span class="muted">automatic</span>' : esc(r.created_by || '—')}</td></tr>`).join('');
    return form + st + top + `<h2 class="h" id="acct-h" tabindex="-1">${esc(a.email || 'Account without email (guest)')}</h2><div class="xs muted">account <bdi dir="ltr">${esc(a.user_id)}</bdi></div>
      <table class="sum"><tr><th>Balance</th><th>From bookings</th><th>History rows</th></tr><tr><td><b>${esc(signedPoints(a.balance).replace(/^\+/, ''))}</b></td><td>${esc(signedPoints(a.earned).replace(/^\+/, ''))}</td><td>${Number(a.rows_count) || 0}</td></tr></table>
      <p style="margin:10px 0 0"><button class="btn sec sm" data-adjust="${esc(a.user_id)}">Add a correction…</button></p>
      <h2 class="h">History (newest first${pts.hist.length >= 200 ? ', last 200' : ''})</h2>` + (pts.hist.length ? `<table class="docs"><tr><th>When</th><th>Points</th><th>Why</th><th>By</th></tr>${rows}</table>` : '<div class="empty">No points yet.</div>');
  },
  overview: () => { const day = 86400000, now = Date.now(), last = (a, n) => a.filter(x => now - new Date(x.created_at) < n * day);
    const b30 = last(D.bookings, range), r30 = last(D.reports, range), c30 = last(D.care, range), s30 = last(D.sos, range), a30 = last(D.apps, range), v30 = last(D.reviews, range);
    const avg = v30.length ? (v30.reduce((t, x) => t + (x.stars || 0), 0) / v30.length).toFixed(1) : '—';
    const cancel = b30.length ? Math.round(100 * b30.filter(x => x.status === 'cancelled').length / b30.length) + '%' : '—';
    const rate = b30.length ? Math.round(100 * r30.length / b30.length) + '%' : '—';
    const rev = b30.filter(x => x.status !== 'cancelled').reduce((t, x) => t + Number(x.total_egp || 0), 0);
    const days = [...Array(14)].map((_, i) => { const d = new Date(now - (13 - i) * day); const k = d.toISOString().slice(0, 10); return { k, n: D.bookings.filter(x => String(x.created_at).slice(0, 10) === k).length }; });
    const mx = Math.max(1, ...days.map(d => d.n)), W = 560, H = 150, bw = W / 14;
    const chart = `<svg viewBox="0 0 ${W} ${H + 24}" width="100%" role="img" aria-label="Bookings per day, last 14 days">${days.map((d, i) => { const h = Math.round((H - 20) * d.n / mx); return `<rect x="${i * bw + 6}" y="${H - h}" width="${bw - 12}" height="${h}" rx="4" fill="#0E6E6B"><title>${d.k}: ${d.n}</title></rect>${d.n ? `<text x="${i * bw + bw / 2}" y="${H - h - 5}" font-size="11" text-anchor="middle" fill="#13202B">${d.n}</text>` : ''}<text x="${i * bw + bw / 2}" y="${H + 16}" font-size="10" text-anchor="middle" fill="#5A6670">${d.k.slice(8)}</text>`; }).join('')}<line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="#E6E0D4"/></svg>`;
    const types = {}; r30.forEach(x => types[x.type] = (types[x.type] || 0) + 1); const top = Object.entries(types).sort((a, b) => b[1] - a[1]).slice(0, 3);
    // retest H5: a figure that depends on a list that did not load is '—', never a computed 0
    const row = (l, v, ...deps) => `<tr><td>${l}</td><td><b>${deps.some(d => !known(d)) ? (deps.some(d => LS.pending[d]) ? '…' : '—') : v}</b></td></tr>`;
    const miss = ['bookings', 'reports', 'care', 'sos', 'apps', 'reviews'].filter(x => !known(x));
    return (miss.length ? `<p class="stalebar" role="status">Not loaded: ${miss.map(x => LIST_NAME[x] || x).join(', ')}. Figures that depend on them show — (… while loading).</p>` : '') + `<div class="tabs" style="margin:0 0 10px">${[7, 30, 90].map(n => `<button class="tab ${range === n ? 'on' : ''}" data-range="${n}" aria-pressed="${range === n}">Last ${n} days</button>`).join('')}</div><table><tr><th>Last ${range} days</th><th></th></tr>${row('Bookings', b30.length, 'bookings')}${row('Booked value (not cancelled)', egp(rev), 'bookings')}${row('Cancelled bookings', cancel, 'bookings')}${row('Complaints per booking', rate, 'bookings', 'reports')}${row('Average rating', avg + (v30.length ? ` (${v30.length})` : ''), 'reviews')}${row('SOS alerts', s30.length, 'sos')}${row('Care requests', c30.length, 'care')}${row('Provider applications', a30.length, 'apps')}${row('Top complaint types', top.length ? top.map(([k, n]) => esc(REPORT_TYPES[k] || k) + ' (' + n + ')').join(', ') : '—', 'reports')}</table>
    <h2 class="h">Bookings per day, last 14 days</h2><div style="background:#fff;border:1px solid var(--line);border-radius:16px;padding:12px">${known('bookings') ? chart : '<p class="muted">Bookings have not loaded, so there is no chart.</p>'}</div>`; },
  sosmap: () => `<div id="sosmap" style="height:520px;border-radius:16px;border:1px solid var(--line)"></div><p class="xs muted">${D.sos.filter(x => x.lat).length} SOS alerts with a location. Red = new, orange = contacted, grey = closed.</p>`,
  providers: () => {
    const p0 = panel && panel.type === 'unverify' ? D.providers.find(p => p.id === panel.id) : null;
    return (p0 ? reasonPanel(`Remove “verified” from ${p0.name}`, 'Recorded in the audit log. Verifying again needs the required documents accepted.', 'Remove verified') : '') +
    (D.providers.length ? `<table><tr><th>Provider</th><th>Kind</th><th>Languages</th><th>Price</th><th>Rating</th><th>Sign-in email</th><th>Verified</th><th>Listed in app</th><th>Commission %</th></tr>${D.providers.map(x => `<tr><td><b>${esc(x.name)}</b><div class="xs muted">${esc(x.id)}${x.is_demo ? ' · sample' : ''}</div></td><td>${esc(x.kind)}</td><td>${esc((x.languages || []).join(', '))}</td><td>${egp(x.price_egp)}</td><td>${x.reviews_count ? x.rating : '—'} <span class="xs muted">(${x.reviews_count || 0})</span></td><td><input type="email" data-provemail="${esc(x.id)}" value="${esc(x.login_email || '')}" placeholder="provider@email" aria-label="Sign-in email of ${esc(x.name)}" class="cell">${x.ntfy_topic ? '<div class="xs muted">alerts on</div>' : ''}</td><td><input type="checkbox" data-verify="${esc(x.id)}" ${x.verified ? 'checked' : ''} ${x.is_demo ? 'disabled' : ''} aria-label="${esc(x.name)} verified"></td><td><input type="checkbox" data-prov="${esc(x.id)}" data-f="active" ${x.active ? 'checked' : ''} ${!x.active && !listable(x.kind) ? 'disabled aria-describedby="nl-' + esc(x.id) + '"' : ''} aria-label="${esc(x.name)} listed in app">${!x.active && !listable(x.kind) ? `<div class="xs muted" id="nl-${esc(x.id)}">not yet for ${esc(x.kind)}</div>` : ''}</td><td>${x.is_demo ? '<span class="xs muted">sample</span>' : `<input type="number" data-comm="${esc(x.id)}" value="${x.commission_pct ?? ''}" min="0" max="50" step="0.01" inputmode="decimal" placeholder="none" aria-label="Commission percent for ${esc(x.name)}" class="cell num">`}</td></tr>`).join('')}</table><p class="xs muted">Verified can be ticked only when the required documents are accepted (identity, plus a guide licence for guides, a driving licence for drivers, a medical licence for clinics). Hotels, clinics and other kinds can’t be listed in the app yet. Commission is stored for the team and never charged; empty = no rate.</p>` : `<div class="empty">No providers yet.</div>`);
  },
  errors: () => {
    if (!D.errors.length) return `<div class="empty">No app errors reported in the last 14 days.</div><p class="xs muted">${ERR_NOTE}</p>`;
    const st = errorStats(D.errors, Date.now(), ERR_LIMIT), c = st.counts;
    const say = { spike: `<p class="state spike" role="status"><b>More errors than usual:</b> ${c.hour} in the last hour (${st.hourlyAvg < 0.1 ? 'almost none in an hour this past week' : `usually about ${st.hourlyAvg.toFixed(1)} an hour this past week`}).</p>`,
      quiet: `<p class="state ok" role="status">No errors in the last 24 hours.</p>`, normal: `<p class="state" role="status">${c.day} in the last 24 hours, ${c.hour} in the last hour.</p>` }[st.state];
    const mx = Math.max(1, ...st.days.map(d => d.n)), W = 560, H = 150, bw = W / 14;
    const chart = `<svg viewBox="0 0 ${W} ${H + 24}" width="100%" role="img" aria-label="App errors per day, last 14 days (Cairo time): ${st.days.map(d => d.k.slice(5) + ' ' + d.n).join(', ')}">${st.days.map((d, i) => { const h = Math.round((H - 20) * d.n / mx); return `<rect x="${i * bw + 6}" y="${H - h}" width="${bw - 12}" height="${h}" rx="4" fill="#B5470F"></rect>${d.n ? `<text x="${i * bw + bw / 2}" y="${H - h - 5}" font-size="11" text-anchor="middle" fill="#13202B">${d.n}</text>` : ''}<text x="${i * bw + bw / 2}" y="${H + 16}" font-size="10" text-anchor="middle" fill="#5A6670">${d.k.slice(8)}</text>`; }).join('')}<line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="#E6E0D4"/></svg>`;
    const row = (l, v) => `<tr><td>${l}</td><td><b>${v}</b></td></tr>`;
    const small = (title, list, head) => `<div><h2 class="h">${title}</h2><table class="mini"><tr><th>${head}</th><th>Last 24 h</th><th>14 days</th><th>Last seen</th></tr>${list.slice(0, 8).map(x => `<tr><td>${esc(x.k)}${x.k === st.latest && title === 'By app version' ? ' <span class="tag">newest</span>' : ''}</td><td>${x.day}</td><td>${x.n}</td><td>${when(x.last)}</td></tr>`).join('')}</table>${list.length > 8 ? `<p class="xs muted">${list.length - 8} more not shown.</p>` : ''}</div>`;
    return say + (st.truncated ? `<p class="state spike">Only the newest ${st.read} errors of the 14 days were read; older ones in the period are not counted below.</p>` : '') +
    `<table class="sum"><tr><th>App errors</th><th></th></tr>${row('Last hour', c.hour)}${row('Last 24 hours', c.day)}${row('Last 7 days', c.week)}${row('Last 14 days', c.fortnight)}${row('Different problems (14 days)', st.top.length)}</table>
    <h2 class="h">Errors per day, last 14 days (Cairo time)</h2><div class="chartbox">${chart}</div>
    <h2 class="h">Problems, most frequent in the last 24 hours first</h2><table class="docs"><tr><th>Error (latest wording)</th><th>Where</th><th>Last 24 h</th><th>14 days</th><th>Screens</th><th>App versions</th><th>First / last seen</th></tr>${st.top.slice(0, 25).map(g => `<tr><td>${esc(g.msg)}${g.onlyLatest ? ' <span class="tag new">only in newest version</span>' : ''}</td><td class="xs" data-l="Where">${esc(g.file)}</td><td data-l="Last 24 h"><b>${g.day}</b></td><td data-l="14 days">${g.n}</td><td class="xs" data-l="Screens">${esc(g.screens.join(', ') || '—')}</td><td class="xs" data-l="App versions">${esc(g.versions.join(', ') || '—')}</td><td class="xs" data-l="First / last seen">${when(g.first)} – ${when(g.last)}</td></tr>`).join('')}</table>${st.top.length > 25 ? `<p class="xs muted">${st.top.length - 25} less frequent problems not shown.</p>` : ''}
    <div class="grid3">${small('By app version', st.versions, 'Version')}${small('By screen', st.screens, 'Screen')}${small('By browser', st.browsers, 'Browser')}</div>
    <h2 class="h">Newest errors</h2><table class="docs"><tr><th>When</th><th>Error</th><th>Where</th><th>Screen</th><th>Browser</th></tr>${D.errors.slice(0, 50).map(x => `<tr><td>${when(x.created_at)}</td><td>${esc(x.msg)}</td><td class="xs" data-l="Where">${esc(x.src)}</td><td data-l="Screen">${esc(x.view)}</td><td class="xs muted" data-l="Browser">${esc(browserOf(x.ua))}</td></tr>`).join('')}</table>
    <p class="xs muted">${ERR_NOTE}</p>`;
  },
  reviews: () => D.reviews.length ? `<table><tr><th>When</th><th>Provider</th><th>Stars</th><th>Comment</th></tr>${D.reviews.map(x => `<tr><td>${when(x.created_at)}</td><td>${esc(x.provider_id)}</td><td style="color:var(--gold-d)" aria-label="${x.stars} stars">${'★'.repeat(x.stars)}</td><td>${esc(x.comment) || '<span class="muted">—</span>'}</td></tr>`).join('')}</table>` : `<div class="empty">No ratings yet.</div>`
};

function staleBar() {
  const f = Object.keys(LS.fail); if (!f.length) return '';
  const den = f.filter(k => LS.denied[k]), other = f.filter(k => !LS.denied[k]);
  return `<div class="stalebar" role="alert">${other.length ? `<p>Could not refresh: ${other.map(k => LIST_NAME[k] || k).join(', ')}. ${LS.at ? `Rows shown are from the last good check; nothing was removed.` : 'Nothing has loaded yet.'}</p>` : ''}${den.length ? `<p>Your sign-in has no access to: ${den.map(k => LIST_NAME[k] || k).join(', ')}. Sign out and in again, or ask the owner to check the team list.</p>` : ''}<button class="btn sm" id="rl">Try again</button></div>`;
}
function tabBody() {
  const ks = TAB_KEYS[tab] || [];
  if (ks.some(k => LS.pending[k] && !LS.ok[k])) return `<div class="empty" role="status" aria-busy="true">Loading this list…</div>`;
  const never = ks.filter(k => LS.fail[k] && !LS.ok[k]);
  if (never.length) return `<div class="empty" role="alert">${never.some(k => LS.denied[k]) ? 'Your sign-in has no access to this list.' : 'This list has not loaded.'} It is not shown as empty because it may not be. <button class="btn sm" id="rl2">Try again</button></div>`;
  const stale = ks.filter(k => LS.fail[k] && LS.ok[k]);
  const refreshing = ks.some(k => LS.pending[k]) ? `<p class="xs" role="status">Refreshing…</p>` : '';
  return refreshing + (stale.length ? `<p class="xs" role="status">Not refreshed since ${hhmm(Math.min(...stale.map(k => LS.ok[k])))}. Showing the rows loaded then.</p>` : '') + VIEWS[tab]();
}
// re-render as lists arrive, unless the team member is typing or a panel is open
// Retest 2: every refresh (button, R key, Try again, auto, realtime) shows that it is running, keeps what is on screen
// and fills each list in as it answers.
let refreshing = 0;
async function refreshAll() { refreshing++; softRender(); try { await load(softRender); } finally { refreshing--; } render(); }
function softRender() { const ae = document.activeElement; if (panel || (ae && root.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) return; render(); }
// a figure from a list that has not loaded is unknown ('—'), or '…' while it is still being read; never a 0
const known = key => !!LS.ok[key];
const kv = (key, num) => (known(key) ? num : LS.pending[key] ? '…' : '—');
function render() {
  const n = { sos: D.sos.filter(x => x.status === 'new').length, reports: D.reports.filter(x => x.status === 'open').length, apps: D.apps.filter(x => (x.status || 'new') === 'new').length, docs: D.docs.filter(x => x.status === 'pending').length, tips: D.tips.filter(x => x.status === 'pending').length };
  const rev = D.reviews.length ? (D.reviews.reduce((a, x) => a + x.stars, 0) / D.reviews.length).toFixed(1) : '—';
  // retest 2: a figure's freshness is its own list's: a figure kept after that list failed to refresh says from when it is
  const k = (id, label, num, alert, src = id) => { const v = kv(src, num), unk = !known(src), old = !unk && LS.fail[src] && LS.ok[src];
    const aria = unk ? `${label}: ${LS.pending[src] ? 'loading' : 'unknown, the list did not load'}` : old ? `${label}: ${v}, as of ${hhmm(LS.ok[src])}; the last refresh of this list failed` : '';
    return `<button class="kpi ${alert && !unk ? 'alert' : ''}" data-tab="${id}"${aria ? ` aria-label="${esc(aria)}"` : ''}><span class="l">${label}</span><span class="n">${v}</span>${old ? `<span class="xs muted">as of ${hhmm(LS.ok[src])}</span>` : ''}</button>`; };
  root.innerHTML = `<main><p class="xs muted" id="rfst" role="status" aria-live="polite" aria-busy="${refreshing ? 'true' : 'false'}" style="margin:0 0 6px;min-height:1.2em">${refreshing ? 'Refreshing… figures and rows stay as they were until each list answers.' : ''}</p><div class="kpis">${k('sos', 'Open SOS alerts', n.sos, n.sos > 0)}${k('reports', 'Open complaints', n.reports, n.reports > 0)}${k('bookings', 'Bookings', D.bookings.filter(x => x.status !== 'cancelled').length)}${k('care', 'New care requests', D.care.filter(x => x.status === 'new').length, D.care.some(x => x.status === 'new'))}${k('apps', 'New provider applications', n.apps)}${k('docs', 'Documents to check', n.docs)}${k('tips', 'Tips to check', n.tips)}${k('msgs', 'Unread visitor messages', (D.threads || []).reduce((a, x) => a + (x.unread || 0), 0), (D.threads || []).some(x => x.unread), 'threads')}${k('reviews', 'Average rating', rev)}</div>
  <div class="tabs">${[['overview', 'Overview'], ['sos', 'SOS', n.sos], ['sosmap', 'SOS map'], ['reports', 'Complaints', n.reports], ['care', 'Care requests', D.care.filter(x => x.status === 'new').length], ['bookings', 'Bookings'], ['apps', 'Provider applications', n.apps], ['docs', 'Documents', n.docs], ['tips', 'Visitor tips', n.tips], ['msgs', 'Messages', (D.threads || []).reduce((a, x) => a + (x.unread || 0), 0)], ['alerts', 'Alerts for visitors', (D.alerts || []).filter(a => !a.withdrawn_at && new Date(a.ends_at) > new Date()).length], ['points', 'Loyalty points'], ['providers', 'Providers'], ['reviews', 'Ratings'], ['errors', 'App errors', D.errors.filter(x => Date.now() - new Date(x.created_at) < 86400000).length]].map(([id, l, c]) => `<button class="tab ${tab === id ? 'on' : ''}" data-tab="${id}" aria-pressed="${tab === id}">${l}${c ? ` (${c})` : ''}</button>`).join('')}<button class="tab" id="rf">↻ Refresh</button></div>
  <div class="tabs" style="margin-top:0"><input id="fq" placeholder="Filter this table…" aria-label="Filter this table" value="${esc(filterQ)}" class="filter"><button class="tab" id="csv">⬇ CSV</button><button class="tab" id="prt">Print</button><button class="tab ${paused ? 'on' : ''}" id="pz">${paused ? '▶ Resume auto-refresh' : 'Pause auto-refresh'}</button></div>
  ${lateCases() ? `<p class="latebar" role="alert">${lateCases()} case${lateCases() > 1 ? 's are' : ' is'} past the reply-by time (complaints, care requests, messages). Assign an owner and reply.</p>` : ''}${staleBar()}<div id="tv">${tabBody()}</div><p class="xs muted" style="margin-top:14px">${LS.full && !Object.keys(LS.fail).length ? `All lists checked ${hhmm(LS.full)}. ` : LS.at ? `Some lists did not refresh; each one shows its own time. ` : ''}Keys: R refresh. Updates every 30 seconds unless paused or a form is open. New SOS alerts appear instantly while this page is open, and as phone notifications in the ntfy app.</p></main>`;
  afterRender();
  const f = document.querySelector('#lp, #rn, #ap-egp'); if (f) f.focus();
}

function afterRender() {
  const fq = (filterQ || '').toLowerCase(); document.querySelectorAll('#tv table tr').forEach((tr, i) => { if (tr.querySelector('th')) return; tr.style.display = !fq || tr.innerText.toLowerCase().includes(fq) ? '' : 'none'; });
  const el = document.getElementById('sosmap'); if (el && window.L) { const L = window.L; const m = L.map(el).setView([30.04, 31.24], 10); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(m); const pts = []; D.sos.filter(x => x.lat).forEach(x => { const c = x.status === 'new' ? '#C2410C' : x.status === 'contacted' ? '#E89B2E' : '#8A949C'; L.circleMarker([x.lat, x.lng], { radius: 9, color: '#fff', weight: 2, fillColor: c, fillOpacity: 1 }).addTo(m).bindTooltip(when(x.created_at) + ' · ' + x.status); pts.push([x.lat, x.lng]); }); if (pts.length) m.fitBounds(pts, { padding: [30, 30], maxZoom: 14 }); }
}

const pmsg = m => { const e = document.getElementById('pn-msg'); if (e) e.textContent = m; };
async function rpcCode(name, args) {
  const { data, error } = await settleP(sb.rpc(name, args));
  return error ? 'error:' + error.message : String(data);
}
// Retest H8B: loading, failed, stale and confirmed-empty look different; a failed read shows Retry, never "No messages".
function chatState() {
  if (chat.read === 'loading') return chat.readAt ? '<p class="xs muted" role="status">Refreshing this conversation…</p>' : '<div class="empty" role="status" aria-busy="true">Loading this conversation…</div>';
  if (chat.read === 'fail' || chat.read === 'denied') {
    const why = chat.read === 'denied' ? 'Your sign-in has no access to this conversation.' : 'This conversation could not be loaded.';
    return `<div class="stalebar" role="alert"><p>${why} ${chat.readAt ? `Showing messages from ${when(new Date(chat.readAt).toISOString())}; newer ones may be missing.` : 'Nothing is shown because it did not load, not because it is empty.'}</p><button class="btn sm" id="msg-retry">Try again</button></div>`;
  }
  return '';
}

async function lookup(q, quiet) {
  pts.q = String(q || '');
  const bad = checkLookup(pts.q);
  if (bad) { Object.assign(pts, { acct: null, hist: [], state: 'error', msg: pointsCode(bad) }); render(); document.getElementById('lq').focus(); return; }
  if (!quiet) { Object.assign(pts, { acct: null, hist: [], state: 'loading', msg: '' }); render(); }
  const { data, error } = await sb.rpc('admin_find_loyalty', { p_query: pts.q.trim() });
  const a = !error && Array.isArray(data) ? data[0] : null;
  if (error || !a) { Object.assign(pts, { acct: null, hist: [], state: error ? 'error' : 'none', msg: error ? 'Could not look up: ' + error.message : '' }); render(); document.getElementById('lq').focus(); return; }
  const h = await sb.rpc('admin_loyalty_history', { p_user: a.user_id });
  Object.assign(pts, { acct: a, hist: (!h.error && h.data) || [], state: h.error ? 'error' : 'ok', msg: h.error ? 'Could not load the history: ' + h.error.message : '' });
  render(); if (!quiet) { const hd = document.getElementById('acct-h'); if (hd) hd.focus(); }
}

async function submitAdjust() {
  const a = pts.acct; if (!a) return;
  const raw = document.getElementById('lp').value, note = document.getElementById('rn').value.trim();
  const bad = checkAdjust(raw, note, a.balance); if (bad) return pmsg(pointsCode(bad));
  const btn = document.getElementById('lp-ok'); btn.disabled = true;
  const n = Number(String(raw).trim());
  const r = await rpcCode('admin_adjust_loyalty', { p_user: a.user_id, p_points: n, p_note: note });
  if (r !== 'ok') { btn.disabled = false; return pmsg(pointsCode(r)); }
  panel = null; toast(`Saved: ${signedPoints(n)} points. The visitor sees your reason.`);
  await lookup(a.user_id, true);
  const b = document.querySelector('[data-adjust]'); if (b) b.focus();
}

async function submitPanel() {
  const p = panel; if (!p) return;
  if (p.type === 'approve') {
    const v = { id: document.getElementById('ap-id').value.trim(), egp: document.getElementById('ap-egp').value.trim(), en: document.getElementById('ap-en').value.trim(), ar: document.getElementById('ap-ar').value.trim() };
    const bad = checkApprove(v); if (bad) return pmsg(codeText(bad));
    const btn = document.getElementById('ap-ok'); btn.disabled = true;
    const r = await rpcCode('approve_provider_application', { p_app: p.id, p_provider_id: v.id, p_price_egp: Number(v.egp), p_service_en: v.en, p_service_ar: v.ar || null });
    if (!r.startsWith('ok:')) { btn.disabled = false; return pmsg(codeText(r)); }
    panel = null; toast(`Approved: provider ${r.slice(3)} created, verified and hidden. List it once it has services and free times.`);
  } else {
    const note = document.getElementById('rn').value.trim();
    if (note.length < 3) return pmsg(codeText('note_required'));
    const btn = document.getElementById('rn-ok'); btn.disabled = true;
    const r = p.type === 'rejectDoc' ? await rpcCode('review_provider_document', { p_id: p.id, p_decision: 'rejected', p_note: note })
      : p.type === 'rejectApp' ? await rpcCode('reject_provider_application', { p_app: p.id, p_reason: note })
      : p.type === 'rejectTip' || p.type === 'hideTip' ? await rpcCode('review_tip', { p_id: Number(p.id), p_decision: p.type === 'rejectTip' ? 'reject' : 'hide', p_note: note })
      : await rpcCode('admin_set_provider_verified', { p_provider: p.id, p_verified: false, p_note: note });
    if (r !== 'ok') { btn.disabled = false; return pmsg(p.type.endsWith('Tip') ? tipCode(r) : codeText(r)); }
    panel = null; toast(p.type === 'rejectTip' ? 'Saved: not approved. The author sees your reason.' : p.type === 'hideTip' ? 'Hidden from place pages. The author sees your reason.' : p.type === 'rejectDoc' ? 'Saved: not accepted. The person sees your reason.' : p.type === 'rejectApp' ? 'Saved: not approved. The applicant sees your reason.' : 'Saved: no longer verified.');
  }
  await load(); render();
}

function wire() {
  document.addEventListener('keydown', async e => {
    if (e.key === 'Escape' && panel) { const t = panel; panel = null; render(); const b = document.querySelector(`[data-${{ rejectDoc: 'rejdoc', rejectApp: 'rejapp', approve: 'approve', unverify: 'verify', rejectTip: 'rejtip', hideTip: 'hidetip', adjust: 'adjust' }[t.type]}="${CSS.escape(t.id)}"]`); if (b) b.focus(); return; }
    if ((e.key === 'r' || e.key === 'R') && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey && !panel) { await refreshAll(); toast(Object.keys(LS.fail).length ? 'Some lists still did not load' : 'Updated'); }
  });
  root.addEventListener('input', e => { if (e.target.id === 'fq') { filterQ = e.target.value; afterRender(); } if (e.target.id === 'lq') pts.q = e.target.value; if (e.target.id === 'msg-reply' && chat.open) { chat.draft = e.target.value.slice(0, 1000); putDraft(chat.open, chat.draft); } });   // H8B: every keystroke is kept
  root.addEventListener('submit', async e => {
    if (e.target.id === 'lf') { e.preventDefault(); lookup(document.getElementById('lq').value); return; }
    if (e.target.id === 'al-form') {
      e.preventDefault(); const v = id => (document.getElementById(id) || {}).value || '';
      const b = document.getElementById('al-ok'); b.disabled = true;
      const r = await rpcCode('team_post_alert', { p_level: v('al-lv'), p_title_en: v('al-te'), p_body_en: v('al-be'), p_hours: Number(v('al-h')),
        p_title_ar: v('al-ta') || null, p_body_ar: v('al-ba') || null, p_place: v('al-pl').trim() || null, p_city: v('al-ci') || null });
      alertMsg = r.startsWith('ok:') ? 'Posted. Visitors see it the next time the app checks (within a few minutes).' : (ALERT_CODE[r] || 'Not posted: ' + r);
      if (r.startsWith('ok:')) { await load(); render(); } else { b.disabled = false; const st = document.getElementById('al-st'); if (st) st.textContent = alertMsg; }
    }
  });
  root.addEventListener('change', async e => {
    const ow = e.target.closest('[data-owner]');
    if (ow) { const r = await rpcCode('team_assign_case', { p_kind: ow.dataset.owner, p_ref: ow.dataset.ref, p_owner: ow.value.trim() }); toast(r === 'ok' ? (ow.value.trim() ? 'Owner saved.' : 'Owner removed.') : 'Not saved: ' + r); if (r === 'ok') await load(); return; }
    const pe = e.target.closest('[data-provemail]');
    if (pe) { const v = pe.value.trim().toLowerCase() || null; if (v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return toast('Check the email address'); const { data: res, error } = await sb.rpc('admin_set_provider_email', { p_provider: pe.dataset.provemail, p_email: v }); toast(error ? error.message : res === 'ok' ? (v ? 'Linked. The provider can now sign in at provider.html (their email must be confirmed)' : 'Unlinked') : res === 'email_in_use' ? 'That email is already linked to another provider' : 'Not saved: ' + res); return; }
    const vf = e.target.closest('[data-verify]');
    if (vf) {
      const id = vf.dataset.verify;
      if (!vf.checked) { vf.checked = true; panel = { type: 'unverify', id }; render(); return; }
      const r = await rpcCode('admin_set_provider_verified', { p_provider: id, p_verified: true, p_note: null });
      if (r !== 'ok') { vf.checked = false; toast(codeText(r)); return; }
      const x = D.providers.find(y => y.id === id); if (x) x.verified = true; toast('Saved: verified.'); return;
    }
    const cm = e.target.closest('[data-comm]');
    if (cm) {
      const raw = cm.value.trim(); const bad = checkPct(raw); const x = D.providers.find(y => y.id === cm.dataset.comm);
      if (bad) { toast(codeText(bad)); cm.value = x && x.commission_pct != null ? x.commission_pct : ''; return; }
      const pct = raw === '' ? null : Number(raw);
      const r = await rpcCode('admin_set_commission', { p_provider: cm.dataset.comm, p_pct: pct });
      if (r !== 'ok') { toast(codeText(r)); cm.value = x && x.commission_pct != null ? x.commission_pct : ''; return; }
      if (x) x.commission_pct = pct; toast(pct == null ? 'Saved: no commission rate (new bookings get no record).' : `Saved: ${pct} % on new bookings. Not charged.`); return;
    }
    const c = e.target.closest('[data-prov]');
    if (c) { c.disabled = true; const { data: rw, error: e0 } = await sb.from('providers').update({ [c.dataset.f]: c.checked }).eq('id', c.dataset.prov).select('id').then(x => x, e => ({ data: null, error: { message: String(e && e.message || e) } })); c.disabled = false; /* retest: one write at a time; no answer = not saved */ const error = e0 || ((rw || []).length !== 1 ? { message: 'not confirmed' } : null); if (error) { toast(codeText('error:' + error.message)); c.checked = !c.checked; } else { const x = D.providers.find(y => y.id === c.dataset.prov); if (x) x[c.dataset.f] = c.checked; toast('Saved'); } return; }
    const s = e.target.closest('select[data-t]');
    if (s) { s.disabled = true; const { data: rw, error: e0 } = await sb.from(s.dataset.t).update({ status: s.value }).eq('id', s.dataset.id).select('id').then(x => x, e => ({ data: null, error: { message: String(e && e.message || e) } })); s.disabled = false; const error = e0 || ((rw || []).length !== 1 ? { message: 'not confirmed' } : null);
      toast(error ? (e0 ? codeText('error:' + e0.message) : 'Not saved: the server did not confirm the change. Try again.') : 'Saved'); if (!error) { await load(); render(); } else { const old = (D[{ provider_applications: 'apps', reports: 'reports', care_requests: 'care', sos_events: 'sos', bookings: 'bookings' }[s.dataset.t]] || []).find(y => String(y.id) === s.dataset.id); if (old && old.status) s.value = old.status; } }
  });
  root.addEventListener('click', async e => {
    const a = e.target.closest('[data-ack]');
    if (a) { a.disabled = true; const { data, error } = await sb.rpc('ack_sos', { p_id: a.dataset.ack }); toast(error ? error.message : data === 'ok' ? 'Marked as seen. The visitor’s alert stops escalating.' : 'Not saved: ' + data); if (!error && data === 'ok') { const x = D.sos.find(y => y.id === a.dataset.ack); if (x) { x.acknowledged_at = new Date().toISOString(); x.status = 'contacted'; } render(); } else a.disabled = false; return; }
    const wd = e.target.closest('[data-alwd]');
    if (wd) { wd.disabled = true; const r = await rpcCode('team_withdraw_alert', { p_id: Number(wd.dataset.alwd) }); toast(r === 'ok' ? 'Withdrawn. It disappears from the app at its next check.' : (ALERT_CODE[r] || r)); await load(); render(); return; }
    const rg = e.target.closest('[data-range]'); if (rg) { range = +rg.dataset.range; render(); return; }
    if (e.target.id === 'pz') { paused = !paused; render(); return; }
    if (e.target.id === 'rl' || e.target.id === 'rl2') { e.target.disabled = true; await refreshAll(); toast(Object.keys(LS.fail).length ? 'Some lists still did not load' : 'Updated'); return; }
    if (e.target.id === 'prt') { window.print(); return; }
    if (e.target.id === 'csv') { const rows = [...document.querySelectorAll('#tv table tr')].filter(tr => tr.style.display !== 'none').map(tr => [...tr.children].map(td => csvCell(td.querySelector('select') ? td.querySelector('select').value : td.querySelector('input[type=checkbox]') ? (td.querySelector('input').checked ? 'yes' : 'no') : td.innerText)).join(',')); const blob = new Blob(['﻿' + rows.join('\n')], { type: 'text/csv' }); const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = 'yalla-' + tab + '-' + new Date().toISOString().slice(0, 10) + '.csv'; l.click(); return; }
    const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; panel = null; render(); return; }
    const mo = e.target.closest('[data-msgopen]'); if (mo) { chat = newChat(mo.dataset.msgopen); putOpen(chat.open); paused = true; render(); await load(softRender); render(); const r = document.getElementById('msg-reply'); if (r) r.focus(); return; }
    if (e.target.id === 'msg-back') { chat = newChat(null); putOpen(null); paused = false; await load(); render(); return; }
    if (e.target.id === 'msg-retry') { e.target.disabled = true; chat.read = 'loading'; render(); await readThread(); render(); return; }
    if (e.target.id === 'msg-older') {   // earlier messages of a long thread (paged servers)
      // one request at a time; used only if it still joins the view it was asked for (same thread, same read, same
      // oldest row); merged by message id, so nothing repeats or leaves a gap; a stale answer is dropped
      const c = chat, th = c.open, first = c.rows[0], seq = c.rseq; if (!first || c.olderBusy) return;
      c.olderBusy = true; e.target.disabled = true;
      const r = await settleP(sb.rpc('team_thread_page', { p_user: th, p_before: first.id, p_limit: 200 }));
      c.olderBusy = false;
      if (chat !== c) return;
      if (c.rseq === seq && c.rows[0] && c.rows[0].id === first.id && !r.error && Array.isArray(r.data)) {
        const have = new Set(c.rows.map(m => m.id));
        c.rows = [...r.data.slice().reverse().filter(m => !have.has(m.id)), ...c.rows]; c.more = r.data.some(x => x.has_more);
        reviewManual(c, true);   // more of the thread is shown now: it may cover the unconfirmed reply
      }
      render(); return;
    }
    if (e.target.id === 'msg-keep') {   // capped view: nothing is resent; the text stays as a draft
      const c = chat, th = c.open, p = c.pend; if (!p) return;
      c.pend = null; putPend(th, null); c.draft = p.body; putDraft(th, p.body); c.msg = 'Kept as a draft. Nothing was sent.'; render(); return;
    }
    if (e.target.id === 'msg-mine' || e.target.id === 'msg-again') {   // the person decides (backend without references)
      const c = chat, th = c.open, p = c.pend; if (!p || p.state !== 'manual' || c.busy) return;
      if (e.target.id === 'msg-mine') { c.pend = null; putPend(th, null); c.draft = ''; putDraft(th, ''); c.msg = 'Marked as sent.'; render(); return; }
      if (p.partial) return;   // never "send again" on the strength of a capped list
      // re-read first: the choice stands only if the conversation is still complete and readable right now
      const seen = reviewed(c, p);
      e.target.disabled = true; c.busy = true; c.msg = 'Checking the conversation again…'; render();
      const ok = await readThread(); c.busy = false;
      if (chat !== c) return;
      if (!ok || !covered(c, p) || c.pend !== p || p.state !== 'manual' || p.partial) { render(); return; }   // reviewManual already downgraded it
      if (reviewed(c, p) !== seen) { c.msg = 'New messages appeared while checking. Nothing was sent; look at the conversation again before you decide.'; render(); return; }
      c.msg = ''; c.pend = null; putPend(th, null); await staffAttempt(c, th, p.body, newCid(), true); return;
    }
    if (e.target.id === 'msg-send' || e.target.id === 'msg-check') {
      const c = chat, th = c.open, ta = document.getElementById('msg-reply');
      if (!th || c.busy) return;
      if (e.target.id === 'msg-check') {   // an earlier reply was not confirmed: ask about that exact attempt before anything else
        const p = c.pend; if (!p || p.state !== 'unconfirmed') return;
        e.target.disabled = true; c.busy = true; c.msg = 'Checking…'; render();
        if (!p.legacy && STAFF_IDS !== false) {
          const code = await rpcCode('team_reply_status', { p_user: th, p_client_id: p.cid });
          c.busy = false; if (chat !== c) return;
          if (code.startsWith('ok:')) { c.pend = null; putPend(th, null); c.draft = ''; putDraft(th, ''); c.msg = 'It had arrived. Sent; the visitor sees it in the app.'; await readThread(); render(); return; }
          if (code === 'missing') { await staffAttempt(c, th, p.body, p.cid, false, p.anchor); return; }   // that exact attempt is missing: retry with the SAME reference
          if (code === 'unknown') { c.msg = "The server's message records are being restored, so this reply can't be checked yet. Nothing was sent again; check later."; render(); return; }
          if (!noFn(code)) { c.msg = 'Still could not check. Nothing was sent again. Try again.'; render(); return; }
          STAFF_IDS = false; p.legacy = true;
        }
        c.busy = true; const ok = await readThread(); c.busy = false; if (chat !== c) return;
        if (!ok) { c.msg = 'Could not load the conversation to check. Nothing was sent again. Try again.'; render(); return; }
        if (c.complete === false) p.capped = true;
        p.state = 'manual'; p.partial = !!p.capped || !covered(c, p); putPend(th, p); c.msg = ''; render(); return;   // never resend automatically without a reference
      }
      if (c.pend) return;   // never a direct send while an earlier reply is unconfirmed
      const body = (ta ? ta.value : c.draft).trim(); if (!body || !c.readAt) return;
      await staffAttempt(c, th, body, newCid(), STAFF_IDS === false); return;
    }
    if (e.target.id === 'rf') { e.target.disabled = true; await refreshAll(); toast(Object.keys(LS.fail).length ? 'Some lists still did not load' : 'Updated'); return; }
    if (e.target.id === 'pn-no') { panel = null; render(); return; }
    if (e.target.id === 'rn-ok' || e.target.id === 'ap-ok') { await submitPanel(); return; }
    if (e.target.id === 'lp-ok') { await submitAdjust(); return; }
    const ad = e.target.closest('[data-adjust]'); if (ad) { panel = { type: 'adjust', id: ad.dataset.adjust }; render(); return; }
    const op = e.target.closest('[data-open]');
    if (op) {
      const d = D.docs.find(x => x.id === op.dataset.open); if (!d) return;
      const w = window.open('', '_blank');   // opened in the click so pop-up blockers allow it
      const { data, error } = await sb.storage.from('provider-docs').createSignedUrl(d.storage_path, 60);
      if (error || !data || !data.signedUrl) { if (w) w.close(); toast('Could not open the file: ' + ((error && error.message) || 'no link')); return; }
      if (w) { w.opener = null; w.location.href = data.signedUrl; } else toast('Allow pop-ups for this page to open files.');
      return;
    }
    const ac = e.target.closest('[data-accept]');
    if (ac) { ac.disabled = true; const r = await rpcCode('review_provider_document', { p_id: ac.dataset.accept, p_decision: 'accepted', p_note: null }); toast(r === 'ok' ? 'Accepted.' : codeText(r)); await load(); render(); return; }
    const rd = e.target.closest('[data-rejdoc]'); if (rd) { panel = { type: 'rejectDoc', id: rd.dataset.rejdoc }; render(); return; }
    const ra = e.target.closest('[data-rejapp]'); if (ra) { panel = { type: 'rejectApp', id: ra.dataset.rejapp }; render(); return; }
    const to = e.target.closest('[data-tipok]');
    if (to) { to.disabled = true; const r = await rpcCode('review_tip', { p_id: Number(to.dataset.tipok), p_decision: 'approve', p_note: null }); toast(r === 'ok' ? 'Approved: shown on place pages without the author’s name.' : tipCode(r)); await load(); render(); return; }
    const rt = e.target.closest('[data-rejtip]'); if (rt) { panel = { type: 'rejectTip', id: rt.dataset.rejtip }; render(); return; }
    const ht = e.target.closest('[data-hidetip]'); if (ht) { panel = { type: 'hideTip', id: ht.dataset.hidetip }; render(); return; }
    const ap = e.target.closest('[data-approve]'); if (ap) { panel = { type: 'approve', id: ap.dataset.approve }; render(); return; }
  });
}

if (!cfg.supabaseUrl) root.innerHTML = '<main><div class="login">Cloud is not set up (config.js).</div></main>';
else { sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, storageKey: 'yalla-team-auth' } }); wire(); start(); }
