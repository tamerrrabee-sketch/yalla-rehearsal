// In-browser stand-in for @supabase/supabase-js used by the visitor app tests (no network).
// window.__fake controls it: user (current session user), mode for report inserts
// ('ok' | 'fail' | 'lost' | 'slow' | 'rls'), and records every call in calls / rows.
const F = (window.__fake = window.__fake || {});
if (!('user' in F)) F.user = { id: 'u-visitor-a', is_anonymous: true };
F.mode = F.mode || 'ok'; F.calls = F.calls || []; F.rows = F.rows || { reports: [] };
const wait = ms => new Promise(r => setTimeout(r, ms));
function chain(table) {
  let op = 'select', payload = null; const filters = {}; let maybe = false;
  const api = {
    select() { return api; }, order() { return api; }, limit() { return api; }, in() { return api; }, gte() { return api; }, lte() { return api; }, neq() { return api; },
    eq(k, v) { filters[k] = v; return api; },
    insert(p) { op = 'insert'; payload = p; return api; }, upsert(p) { op = 'upsert'; payload = p; return api; },
    update(p) { op = 'update'; payload = p; return api; }, delete() { op = 'delete'; return api; },
    single() { return api; }, maybeSingle() { maybe = true; return api; },
    then(res, rej) { return exec().then(res, rej); }
  };
  async function exec() {
    const uid = F.user && F.user.id;
    F.calls.push({ table, op, payload, filters: { ...filters }, uid });
    if (table === 'profiles' && op === 'upsert') {   // H1: profile writes, own row only (RLS: id must be the caller)
      if (F.gate) await F.gate;
      if (F.netDown) throw new TypeError('Failed to fetch');
      if (!uid || payload.id !== uid) return { data: null, error: { message: 'new row violates row-level security policy for table "profiles"', code: '42501' } };
      (F.rows.profiles = F.rows.profiles || []).push({ ...payload, by: uid }); return { data: null, error: null };
    }
    if (table === 'sos_events' && op === 'insert') {   // retest H3: SOS recording outcomes; F.sosMode = ok | net | rls
      if (F.gate) await F.gate;
      if (F.sosMode === 'net') throw new TypeError('Failed to fetch');
      if (F.sosMode === 'rls') return { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } };
      (F.rows.sos = F.rows.sos || []).push({ ...payload, by: uid }); return { data: null, error: null };
    }
    if (table !== 'reports') return { data: maybe ? null : [], error: null };
    const rows = F.rows.reports;
    if (op === 'insert') {
      const mode = F.mode;
      if (mode === 'fail') return { data: null, error: { message: 'server error', code: 'XX000' } };
      if (mode === 'rls') return { data: null, error: { message: 'new row violates row-level security policy for table "reports"', code: '42501' } };
      if (rows.some(r => r.case_no === payload.case_no)) return { data: null, error: { message: 'duplicate key value violates unique constraint', code: '23505' } };
      const row = { ...payload, user_id: uid, created_at: new Date().toISOString() };
      if (mode === 'slow') await wait(F.slowMs || 1500);
      rows.push(row);
      if (mode === 'lost') throw new TypeError('Failed to fetch');   // stored, but the answer never arrives
      return { data: { case_no: row.case_no, created_at: row.created_at, type: row.type, details: row.details }, error: null };
    }
    if (op === 'select' && filters.case_no) {
      const r = rows.find(x => x.case_no === filters.case_no && x.user_id === uid);   // own rows only (RLS)
      return { data: r ? { case_no: r.case_no, created_at: r.created_at, type: r.type, details: r.details } : null, error: null };
    }
    return { data: [], error: null };
  }
  return api;
}
// H1 identity fixtures: F.accounts maps email -> user for signInWithPassword; signOut drops the session and the next
// signInAnonymously makes a fresh guest; updateUser upgrades the guest in place (same id). F.gate (a promise) holds
// writes open so a test can switch accounts in the middle of a send.
F.cbs = F.cbs || []; F.guestN = F.guestN || 0;
const fire = ev => F.cbs.forEach(cb => { try { cb(ev, F.user ? { user: F.user } : null); } catch (_) {} });
export function createClient() {
  const ch = { on() { return ch; }, subscribe() { return ch; }, unsubscribe() {} };
  return {
    auth: {
      getSession: async () => ({ data: { session: F.user ? { user: F.user } : null } }),
      getUser: async () => ({ data: { user: F.user } }),
      signInAnonymously: async () => { if (F.netDown) return { data: null, error: { message: 'Failed to fetch' } };
        if (!F.user) { F.guestN += 1; F.user = { id: 'u-guest-' + F.guestN, is_anonymous: true }; fire('SIGNED_IN'); }
        return { data: { user: F.user }, error: null }; },
      onAuthStateChange: cb => { F.cbs.push(cb); return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: async () => { F.user = null; fire('SIGNED_OUT'); return { error: null }; },
      updateUser: async a => { if (F.user) F.user = { ...F.user, email: a.email, is_anonymous: false }; fire('USER_UPDATED'); return { data: { user: F.user }, error: null }; },
      signUp: async () => ({ error: null }),
      signInWithPassword: async ({ email }) => { const u = (F.accounts || {})[email]; if (!u) return { error: { message: 'Invalid login credentials' } };
        F.user = u; fire('SIGNED_IN'); return { data: { user: u }, error: null }; }
    },
    from: chain,
    rpc: async (name, args) => { const uid = F.user && F.user.id; if (F.gate) await F.gate; F.calls.push({ rpc: name, args, uid });
      if (name === 'submit_review') { if (F.netDown) throw new TypeError('Failed to fetch');
        const own = (F.ownBookings || {})[uid] || []; if (!own.includes(args.p_booking)) return { data: null, error: { message: 'not_your_booking', code: 'P0001' } };
        (F.rows.reviews = F.rows.reviews || []).push({ ...args, by: uid }); }
      return { data: null, error: null }; },
    channel: () => ch, removeChannel: () => {}
  };
}
