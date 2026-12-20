// In-browser stand-in for @supabase/supabase-js used by tests/admin_check.py (team dashboard). No network.
// Mimics the result codes of the Phase 4 team functions closely enough to drive the page; the real rules are proven
// by the SQL tests in supabase/tests/ (phase4_documents_test, phase4_approval_test, phase4_commission_test).
const W = window;
const db = W.__fakeDb;
db.users = db.users || []; db.loyalty_ledger = db.loyalty_ledger || [];
const TABLES = ['sos_events', 'reports', 'bookings', 'provider_applications', 'reviews', 'care_requests', 'providers', 'provider_private', 'client_errors', 'provider_documents', 'booking_commissions', 'community_tips', 'case_owners'];
for (const t of TABLES) db[t] = db[t] || [];
const calls = W.__calls || (W.__calls = []);
const ok = data => Promise.resolve({ data, error: null });
const isAdmin = () => db.admin !== false;
// H5 failure hooks: db.fail[table] / db.failRpc[name] = 'net' (no answer) or 'denied' (expired sign-in / no access);
// db.noMatch = an update that matches no row (as row-level security does). An update answers .select() with the rows it changed.
const failed = (kind, what) => Promise.resolve({ data: null, error: kind === 'denied' ? { message: 'permission denied for ' + what, code: '42501' } : { message: 'Failed to fetch' } });
const done = res => { const later = v => (db.writeDelay ? new Promise(r => setTimeout(() => r(v), db.writeDelay)) : Promise.resolve(v));   // retest: slow writes
  if (db.writeFail) res = { data: null, error: { message: db.writeFail } };
  const p = later(res); p.select = () => later(res.error ? res : { data: res.rows || [], error: null }); return p; };

function query(table) {
  let rows = (db[table] || []).slice(); let upd = null;
  const q = {
    select() { return q; },
    order(c, o) { const asc = !(o && o.ascending === false); rows.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1)); return q; },
    limit(n) { rows = rows.slice(0, n); return q; },
    gte(c, v) { calls.push(['gte', table, c, v]); rows = rows.filter(r => r[c] >= v); return q; },
    update(v) { upd = v; return q; },
    eq(c, v) {
      if (upd) {
        calls.push(['update', table, upd, v]);
        const r = db[table].find(x => x[c] === v);
        if (table === 'provider_applications' && upd.status && ['approved', 'rejected'].includes(r.status)) return done({ data: null, error: { message: 'application_closed' } });
        if (table === 'provider_applications' && ['approved', 'rejected'].includes(upd.status)) return done({ data: null, error: { message: 'use_approval_flow' } });
        if (table === 'providers' && upd.verified === true) return done({ data: null, error: { message: 'use_verification_flow' } });
        if (db.noMatch) return done({ data: null, error: null, rows: [] });
        Object.assign(r, upd); return done({ data: null, error: null, rows: [{ id: r.id }] });
      }
      rows = rows.filter(r => r[c] === v); return q;
    },
    then(res, rej) { calls.push(['from', table]); const dl = (db.delay || {})[table]; if (dl && !this.__d) { this.__d = 1; return new Promise(r => setTimeout(r, dl)).then(() => this.then(res, rej)); }   // retest: slow list
      const f = (db.fail || {})[table]; if (f) return failed(f, table).then(res, rej); return Promise.resolve({ data: JSON.parse(JSON.stringify(rows)), error: null }).then(res, rej); },
  };
  return q;
}

const KIND = k => { const v = String(k || '').trim().toLowerCase(); return ['guide', 'driver', 'camel', 'felucca', 'hotel', 'clinic', 'other'].includes(v) ? v : 'guide'; };
function missing(docs, kind) {
  const acc = docs.filter(d => d.status === 'accepted').map(d => d.kind);
  const req = ['identity', ...(kind === 'guide' ? ['guide_licence'] : kind === 'driver' ? ['driving_licence'] : kind === 'clinic' ? ['medical_licence'] : [])];
  return req.filter(k => k === 'identity' ? !acc.some(x => x === 'national_id' || x === 'passport') : !acc.includes(k));
}

function rpc(name, a) {
  calls.push(['rpc', name, a]);
  const fr = (db.failRpc || {})[name] || (name === 'team_thread_page' && (db.failRpc || {}).team_thread); if (fr) return failed(fr, name);   // a thread read fails the same way whichever way it is asked
  if (name === 'is_admin') return ok(isAdmin());
  if (!isAdmin() && name !== 'is_admin') return ok('not_team');
  // Phase 10 team chat (rules proven by supabase/tests/phase10_chat_test.sql)
  db.chat = db.chat || [
    { id: 1, thread_user: 'u-visitor-chat-1', sender: 'visitor', topic: 'medical', body: 'I have a fever in Luxor. Which hospital?', created_at: '2026-12-17T08:00:00Z', read: false },
    { id: 2, thread_user: 'u-visitor-chat-2', sender: 'visitor', topic: 'trip', body: '<b>Can</b> I see Karnak at night?', created_at: '2026-12-16T18:00:00Z', read: true },
    { id: 3, thread_user: 'u-visitor-chat-2', sender: 'team', topic: 'trip', body: 'Yes, the sound and light show starts at 19:00.', team_member: 'team', created_at: '2026-12-16T18:30:00Z', read: true }];
  if (name === 'team_threads') {
    const by = {}; for (const m of db.chat) (by[m.thread_user] = by[m.thread_user] || []).push(m);
    return ok(Object.entries(by).map(([u, ms]) => { const l = ms[ms.length - 1]; return { thread_ref: u.slice(0, 8), thread_user: u, last_topic: l.topic, last_body: l.body, last_at: l.created_at, unread: ms.filter(m => m.sender === 'visitor' && !m.read).length, guest: u.endsWith('1') }; })
      .sort((a, b) => (a.last_at < b.last_at ? 1 : -1)));
  }
  // sprint 4: the legacy list returns the OLDEST 500 rows, like the real function; pages (20261221_02) newest first.
  // db.pages === false = backend without the pages migration (function not found)
  if (name === 'team_thread') { const ms = db.chat.filter(m => m.thread_user === a.p_user).sort((x, y) => x.id - y.id).slice(0, 500); ms.forEach(m => { if (m.sender === 'visitor') m.read = true; }); return ok(JSON.parse(JSON.stringify(ms))); }
  if (name === 'team_thread_page') {
    if (db.pages === false) return Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.team_thread_page' } });
    const lim = Math.max(1, Math.min(a.p_limit || 200, 500));
    const ms = db.chat.filter(m => m.thread_user === a.p_user && (a.p_before == null || m.id < a.p_before)).sort((x, y) => y.id - x.id);
    if (a.p_before == null) ms.forEach(m => { if (m.sender === 'visitor') m.read = true; });
    const more = ms.length > lim;
    return ok(JSON.parse(JSON.stringify(ms.slice(0, lim).map(m => ({ ...m, has_more: more })))));
  }
  // Phase 11 alerts and case owners (rules proven by supabase/tests/phase11_test.sql)
  db.alerts = db.alerts || [];
  if (name === 'team_alerts_list') return ok(JSON.parse(JSON.stringify(db.alerts)).reverse());
  if (name === 'team_post_alert') {
    const te = String(a.p_title_en || '').trim(), be = String(a.p_body_en || '').trim();
    if (!['info', 'warning', 'closure'].includes(a.p_level)) return ok('bad_level');
    if (te.length < 3 || te.length > 90) return ok('bad_title'); if (be.length < 3 || be.length > 400) return ok('bad_body');
    if (!(a.p_hours >= 1 && a.p_hours <= 720)) return ok('bad_hours'); if (a.p_place && !/^[a-z0-9_-]{1,60}$/.test(a.p_place)) return ok('bad_place');
    const r = { id: db.alerts.length + 1, level: a.p_level, title_en: te, title_ar: a.p_title_ar, body_en: be, body_ar: a.p_body_ar, place_key: a.p_place, city: a.p_city,
      created_at: new Date().toISOString(), ends_at: new Date(Date.now() + a.p_hours * 3600000).toISOString(), withdrawn_at: null, posted_by: 'team@example.com' };
    db.alerts.push(r); return ok('ok:' + r.id);
  }
  if (name === 'team_withdraw_alert') { const r = db.alerts.find(x => x.id === a.p_id && !x.withdrawn_at); if (!r) return ok('not_found'); r.withdrawn_at = new Date().toISOString(); return ok('ok'); }
  if (name === 'team_assign_case') {
    const o = String(a.p_owner || '').trim(); if (o.length > 40) return ok('bad_owner');
    db.case_owners = db.case_owners.filter(x => !(x.kind === a.p_kind && x.ref === a.p_ref));
    if (o) db.case_owners.push({ kind: a.p_kind, ref: a.p_ref, owner: o, set_at: new Date().toISOString() });
    return ok('ok');
  }
  // retest 3: message references (migration 20261221_01). db.clientIds === false = backend without it (function not found)
  const noFn = () => Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + name + ' with the given arguments' } });
  if (name === 'team_reply_status') {
    if (db.clientIds === false) return noFn();
    const m = db.chat.find(x => x.thread_user === a.p_user && x.client_id === a.p_client_id && x.sender === 'team');
    return ok(m ? 'ok:' + m.id : db.idsLost ? 'unknown' : 'missing');   // sprint 4: references not intact on the server
  }
  if (name === 'team_reply') {
    if ('p_client_id' in a) {
      if (db.clientIds === false) return noFn();
      const had = db.chat.find(x => x.thread_user === a.p_user && x.client_id === a.p_client_id && x.sender === 'team');
      if (had) return ok('ok:' + had.id);   // the same attempt again: nothing new stored
      if (db.idsLost) return ok('unknown');   // sprint 6: references not intact: nothing stored for an unmatched reference
    }
    const b = String(a.p_body || '').trim(); if (!b) return ok('empty'); if (b.length > 1000) return ok('too_long');
    const last = db.chat.filter(m => m.thread_user === a.p_user).pop(); if (!last) return ok('no_thread');
    const m = { id: db.chat.reduce((x, y) => Math.max(x, y.id), 0) + 1, thread_user: a.p_user, sender: 'team', topic: last.topic, body: b, team_member: 'team', created_at: new Date().toISOString(), read: false, client_id: a.p_client_id || null };
    db.chat.push(m); return ok('ok:' + m.id);
  }
  if (name === 'review_provider_document') {
    if (!['accepted', 'rejected'].includes(a.p_decision)) return ok('bad_decision');
    if (a.p_decision === 'rejected' && (!a.p_note || a.p_note.trim().length < 3)) return ok('note_required');
    const d = db.provider_documents.find(x => x.id === a.p_id); if (!d) return ok('not_found');
    if (d.status !== 'pending') return ok('not_pending');
    Object.assign(d, { status: a.p_decision, review_note: a.p_note, reviewed_by: 'team@example.com', reviewed_at: new Date().toISOString() });
    return ok('ok');
  }
  if (name === 'reject_provider_application') {
    if (!a.p_reason || a.p_reason.trim().length < 3) return ok('note_required');
    const x = db.provider_applications.find(y => y.id === a.p_app); if (!x) return ok('not_found');
    if (['approved', 'rejected'].includes(x.status)) return ok('closed');
    Object.assign(x, { status: 'rejected', decision_note: a.p_reason, reviewed_by: 'team@example.com', reviewed_at: new Date().toISOString() });
    return ok('ok');
  }
  if (name === 'approve_provider_application') {
    const x = db.provider_applications.find(y => y.id === a.p_app); if (!x) return ok('not_found');
    if (['approved', 'rejected'].includes(x.status)) return ok('closed');
    if (!x.user_id) return ok('no_account');
    if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(a.p_provider_id || '')) return ok('bad_id');
    if (db.providers.some(p => p.id === a.p_provider_id)) return ok('id_taken');
    if (!(a.p_price_egp >= 1 && a.p_price_egp <= 1000000)) return ok('bad_price');
    const kind = KIND(x.kind); const m = missing(db.provider_documents.filter(d => d.user_id === x.user_id), kind);
    if (m.length) return ok('documents_incomplete:' + m.join(','));
    db.providers.push({ id: a.p_provider_id, name: x.name, kind, languages: [], price_egp: a.p_price_egp, service_en: a.p_service_en, verified: true, active: false, is_demo: false, rating: 0, reviews_count: 0 });
    Object.assign(x, { status: 'approved', provider_id: a.p_provider_id, reviewed_by: 'team@example.com', reviewed_at: new Date().toISOString() });
    return ok('ok:' + a.p_provider_id);
  }
  if (name === 'admin_set_provider_verified') {
    const p = db.providers.find(y => y.id === a.p_provider); if (!p) return ok('not_found');
    if (a.p_verified) {
      if (p.is_demo) return ok('demo_provider');
      const m = missing(db.provider_documents.filter(d => d.provider_id === p.id), p.kind);
      if (m.length) return ok('documents_incomplete:' + m.join(','));
    } else if (!a.p_note || a.p_note.trim().length < 3) return ok('note_required');
    p.verified = a.p_verified; return ok('ok');
  }
  if (name === 'admin_set_commission') {
    const p = db.providers.find(y => y.id === a.p_provider); if (!p) return ok('not_found');
    if (p.is_demo) return ok('demo_provider');
    if (a.p_pct !== null && !(a.p_pct >= 0 && a.p_pct <= 50 && Math.round(a.p_pct * 100) === a.p_pct * 100)) return ok('bad_pct');
    let pp = db.provider_private.find(y => y.provider_id === p.id); if (!pp) db.provider_private.push(pp = { provider_id: p.id });
    pp.commission_pct = a.p_pct; return ok('ok');
  }
  if (name === 'review_tip') {   // same order of checks as review_tip() in migration 12
    if (!['approve', 'reject', 'hide'].includes(a.p_decision)) return ok('bad_decision');
    const t = db.community_tips.find(x => x.id === a.p_id); if (!t) return ok('not_found');
    if (['approve', 'reject'].includes(a.p_decision) && t.status !== 'pending') return ok('not_pending');
    if (a.p_decision === 'hide' && t.status !== 'approved') return ok('not_approved');
    const note = (a.p_note || '').trim() || null;
    if (a.p_decision !== 'approve' && (!note || note.length < 3)) return ok('note_required');
    Object.assign(t, { status: { approve: 'approved', reject: 'rejected', hide: 'hidden' }[a.p_decision], review_note: note, reviewed_by: 'team@example.com', reviewed_at: new Date().toISOString() });
    return ok('ok');
  }
  if (name === 'admin_find_loyalty') {   // migration 13: exact id or email (case-insensitive), no partial match
    const q = String(a.p_query || '').trim(); const u = (db.users || []).find(x => x.id === q || String(x.email || '').toLowerCase() === q.toLowerCase());
    if (!q || !u) return ok([]);
    const rows = (db.loyalty_ledger || []).filter(r => r.user_id === u.id);
    return ok([{ user_id: u.id, email: u.email, balance: rows.reduce((t, r) => t + r.points, 0), earned: rows.filter(r => r.reason === 'booking_completed').reduce((t, r) => t + r.points, 0), rows_count: rows.length }]);
  }
  if (name === 'admin_loyalty_history') return ok((db.loyalty_ledger || []).filter(r => r.user_id === a.p_user).sort((x, y) => String(y.created_at).localeCompare(String(x.created_at))).slice(0, 200));
  if (name === 'admin_adjust_loyalty') {   // same order of checks as admin_adjust_loyalty() in migration 10
    if (!(db.users || []).some(x => x.id === a.p_user)) return ok('not_found');
    if (!Number.isInteger(a.p_points) || a.p_points === 0 || Math.abs(a.p_points) > 100000) return ok('bad_points');
    if (String(a.p_note || '').trim().length < 3) return ok('note_required');
    const bal = (db.loyalty_ledger || []).filter(r => r.user_id === a.p_user).reduce((t, r) => t + r.points, 0);
    if (bal + a.p_points < 0) return ok('below_zero');
    db.loyalty_ledger.push({ id: db.loyalty_ledger.length + 100, user_id: a.p_user, booking_id: null, points: a.p_points, reason: 'team_adjust', note: a.p_note.trim(), created_by: 'team@example.com', created_at: new Date(Date.now() + 1000).toISOString() });
    return ok('ok');
  }
  if (name === 'admin_set_provider_email' || name === 'ack_sos') return ok('ok');
  return Promise.resolve({ data: null, error: { message: 'unknown rpc ' + name } });
}

export function createClient() {
  const user = { id: 'team1', email: 'team@example.com', is_anonymous: false };
  return {
    auth: {
      getSession: () => ok({ session: db.signedIn === false ? null : { user } }),
      signInWithPassword: () => { db.signedIn = true; return Promise.resolve({ error: null }); },
      signOut: () => { db.signedIn = false; return Promise.resolve({ error: null }); },
    },
    from: query,
    storage: { from(bucket) { return { createSignedUrl(path, secs) {
      calls.push(['signedUrl', bucket, path, secs]);
      return ok({ signedUrl: location.origin + '/signed-file?path=' + encodeURIComponent(path) });
    } }; } },
    // retest H8B: rpcDelay[name] ms before the answer; lostRpc[name]: the call is carried out, then the answer is lost
    rpc: (name, a) => {
      const dl = (name === 'team_thread_page' && a && a.p_before != null && db.olderDelay) || (db.rpcDelay || {})[name] || (name === 'team_thread_page' && (db.rpcDelay || {}).team_thread), lost = (db.lostRpc || {})[name];   // sprint 5: olderDelay holds earlier-page answers only
      const run = () => { const r = rpc(name, a); return lost ? Promise.resolve(r).then(x => (x && x.error ? x : { data: null, error: { message: 'Failed to fetch' } })) : r; };   // only an answer that was carried out is 'lost'
      return dl ? new Promise(res => setTimeout(res, dl)).then(run) : run();
    },
    channel() { const c = { on: () => c, subscribe: () => c }; return c; },
  };
}
