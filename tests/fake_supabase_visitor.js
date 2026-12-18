// In-browser stand-in for @supabase/supabase-js used by the visitor app tests (no network).
// window.__fake controls it: user (current session user), mode for report inserts
// ('ok' | 'fail' | 'lost' | 'slow' | 'rls'), and records every call in calls / rows.
const F = (window.__fake = window.__fake || {});
F.user = F.user || { id: 'u-visitor-a', is_anonymous: true };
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
      return { data: { case_no: row.case_no, created_at: row.created_at }, error: null };
    }
    if (op === 'select' && filters.case_no) {
      const r = rows.find(x => x.case_no === filters.case_no && x.user_id === uid);   // own rows only (RLS)
      return { data: r ? { case_no: r.case_no, created_at: r.created_at } : null, error: null };
    }
    return { data: [], error: null };
  }
  return api;
}
export function createClient() {
  const ch = { on() { return ch; }, subscribe() { return ch; }, unsubscribe() {} };
  return {
    auth: {
      getSession: async () => ({ data: { session: F.user ? { user: F.user } : null } }),
      getUser: async () => ({ data: { user: F.user } }),
      signInAnonymously: async () => ({ data: { user: F.user }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({ error: null }), updateUser: async () => ({ error: null }),
      signUp: async () => ({ error: null }), signInWithPassword: async () => ({ error: null })
    },
    from: chain,
    rpc: async name => { F.calls.push({ rpc: name }); return { data: null, error: null }; },
    channel: () => ch, removeChannel: () => {}
  };
}
