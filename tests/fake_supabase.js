// In-browser stand-in for @supabase/supabase-js used by tests/provider_check.py.
// It never touches the network. It mimics the result codes of the real database functions closely enough to drive the
// provider page; the real rules are proven by the SQL tests in supabase/tests/.
const W = window;
const db = W.__fakeDb || (W.__fakeDb = { signedIn: true, provider: null, services: [], slots: [], bookings: [] });
for (const k of ['services', 'slots', 'bookings', 'documents', 'applications', 'objects']) db[k] = db[k] || [];
const UID = 'u1';
const calls = W.__calls || (W.__calls = []);
const uid = () => 'id-' + Math.random().toString(16).slice(2, 10);
const ok = data => Promise.resolve({ data, error: null });
// H5 failure hooks: db.fail[table] / db.failRpc[name] = 'net' (no answer) or 'denied' (expired sign-in / no access)
const failed = (kind, what) => Promise.resolve({ data: null, error: kind === 'denied' ? { message: 'JWT expired', code: 'PGRST301', status: 401 } : { message: 'Failed to fetch' } });

function query(table) {
  let rows = ({ bookings: db.bookings, provider_services: db.services, availability_slots: db.slots, provider_documents: db.documents }[table] || []).slice();
  const q = {
    select() { return q; },
    eq(c, v) { rows = rows.filter(r => r[c] === v || (c === 'provider_id' && r[c] === undefined)); return q; },
    gte(c, v) { rows = rows.filter(r => String(r[c]) >= String(v)); return q; },
    order(c, o) { const asc = !(o && o.ascending === false); rows.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1)); return q; },
    limit(n) { rows = rows.slice(0, n); return q; },
    insert(row) {
      calls.push(['insert', table, row]);
      if (table !== 'provider_applications') return Promise.resolve({ data: null, error: { message: 'insert not allowed on ' + table } });
      if (db.failInsert) return Promise.resolve({ data: null, error: { message: 'network' } });
      db.applications.push({ id: uid(), ...row, status: 'new', created_at: new Date().toISOString() });
      if (db.lostInsert) return Promise.reject(new TypeError('Failed to fetch'));   // retest: stored, answer lost
      if (db.lostInsertResolved) return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch', code: '' } });   // retest 2: stored, transport error returned as a result
      return Promise.resolve({ data: null, error: null });
    },
    then(res, rej) { calls.push(['from', table]); const dl = (db.delay || {})[table]; if (dl && !this.__d) { this.__d = 1; return new Promise(r => setTimeout(r, dl)).then(() => this.then(res, rej)); }   // retest: slow list
      const f = (db.fail || {})[table]; if (f) return failed(f, table).then(res, rej); return Promise.resolve({ data: JSON.parse(JSON.stringify(rows)), error: null }).then(res, rej); },
  };
  return q;
}

function rpc(name, a) {
  calls.push(['rpc', name, a]);
  const fr = (db.failRpc || {})[name]; if (fr) return failed(fr, name);
  if (name === 'my_provider') return ok(db.provider ? [db.provider] : []);
  if (name === 'provider_save_service') {
    const en = (a.p_title_en || '').trim();
    if (en.length < 2 || en.length > 120) return ok('bad_title');
    if (!(a.p_duration_min >= 15 && a.p_duration_min <= 1440)) return ok('bad_duration');
    if (!(a.p_price_egp >= 1 && a.p_price_egp <= 1000000)) return ok('bad_price');
    if (a.p_id) {
      const s = db.services.find(x => x.id === a.p_id); if (!s) return ok('not_found');
      Object.assign(s, { title_en: en, title_ar: a.p_title_ar, duration_min: a.p_duration_min, price_egp: a.p_price_egp, active: a.p_active, sort: a.p_sort });
      return ok('ok:' + s.id);
    }
    if (db.services.length >= 20) return ok('too_many');
    const s = { id: uid(), title_en: en, title_ar: a.p_title_ar, duration_min: a.p_duration_min, price_egp: a.p_price_egp, active: a.p_active, sort: a.p_sort, created_at: new Date().toISOString() };
    db.services.push(s); return ok('ok:' + s.id);
  }
  if (name === 'provider_save_slot') {
    const s0 = new Date(a.p_starts_at), e0 = new Date(a.p_ends_at);
    if (!(e0 > s0) || e0 - s0 > 864e5 || s0 <= new Date()) return ok('bad_time');
    if (!(a.p_capacity >= 1 && a.p_capacity <= 50)) return ok('bad_capacity');
    const taken = id => db.bookings.filter(b => b.slot_id === id && !['cancelled', 'declined'].includes(b.status)).length;
    let s = null;
    if (a.p_id) {
      s = db.slots.find(x => x.id === a.p_id); if (!s) return ok('not_found');
      const n = taken(s.id);
      if (n && (a.p_starts_at !== s.starts_at || a.p_ends_at !== s.ends_at)) return ok('has_bookings');
      if (a.p_capacity < n) return ok('has_bookings');
    }
    if (db.slots.some(x => x.id !== a.p_id && new Date(x.starts_at) < e0 && new Date(x.ends_at) > s0)) return ok('overlap');
    if (s) Object.assign(s, { starts_at: a.p_starts_at, ends_at: a.p_ends_at, capacity: a.p_capacity, open: a.p_open });
    else { s = { id: uid(), starts_at: a.p_starts_at, ends_at: a.p_ends_at, capacity: a.p_capacity, open: a.p_open }; db.slots.push(s); }
    return ok('ok:' + s.id);
  }
  if (name === 'provider_delete_slot') {
    const i = db.slots.findIndex(x => x.id === a.p_id); if (i < 0) return ok('not_found');
    if (db.bookings.some(b => b.slot_id === a.p_id && !['cancelled', 'declined'].includes(b.status))) return ok('has_bookings');
    db.slots.splice(i, 1); return ok('ok');
  }
  if (name === 'my_provider_application') {
    const a = db.applications[db.applications.length - 1]; if (!a) return ok(null);
    const kind = ['guide', 'driver', 'camel', 'felucca', 'hotel', 'clinic', 'other'].includes(String(a.kind || '').trim().toLowerCase()) ? String(a.kind).trim().toLowerCase() : 'guide';
    const required = ['identity', ...(kind === 'guide' ? ['guide_licence'] : kind === 'driver' ? ['driving_licence'] : kind === 'clinic' ? ['medical_licence'] : [])];
    const acc = db.documents.filter(d => d.status === 'accepted').map(d => d.kind);
    const missing = required.filter(k => k === 'identity' ? !acc.some(x => x === 'national_id' || x === 'passport') : !acc.includes(k));
    return ok({ id: a.id, status: a.status, kind, created_at: a.created_at, reason: a.status === 'rejected' ? a.reason || null : null, required, missing,
      documents: db.documents.map(d => ({ id: d.id, kind: d.kind, status: d.status, note: d.review_note, file_name: d.file_name, created_at: d.created_at })) });
  }
  if (name === 'register_provider_document') {
    const open = db.provider || db.applications.some(x => x.status !== 'rejected');
    if (!open) return ok('not_applicant');
    if (!new RegExp('^' + UID + '/[A-Za-z0-9._-]{1,120}$').test(a.p_path || '')) return ok('bad_path');
    const o = db.objects.find(x => x.name === a.p_path); if (!o) return ok('no_file');
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(o.type)) return ok('bad_type');
    if (db.documents.some(d => d.storage_path === a.p_path)) return ok('duplicate');
    const d = { id: uid(), kind: a.p_kind, status: 'pending', review_note: null, file_name: a.p_file_name, storage_path: a.p_path, created_at: new Date().toISOString() };
    db.documents.unshift(d); return ok('ok:' + d.id);
  }
  if (name === 'withdraw_provider_document') {
    const d = db.documents.find(x => x.id === a.p_id); if (!d) return ok('not_found');
    if (d.status !== 'pending') return ok('not_pending');
    d.status = 'withdrawn'; return ok('ok');
  }
  if (name === 'provider_set_topic' || name === 'provider_set_status') return ok('ok');
  return Promise.resolve({ data: null, error: { message: 'unknown rpc ' + name } });
}

export function createClient() {
  const user = { id: UID, email: 'guide@example.com', is_anonymous: false };
  return {
    auth: {
      getSession: () => ok({ session: db.signedIn ? { user } : null }),
      signInWithPassword: () => { db.signedIn = true; return Promise.resolve({ error: null }); },
      signOut: () => { db.signedIn = false; return Promise.resolve({ error: null }); },
      resetPasswordForEmail: () => Promise.resolve({ error: null }),
    },
    from: query,
    storage: { from(bucket) { return { upload(path, file, opts) {
      calls.push(['upload', bucket, path, { type: file.type, size: file.size, name: file.name }, opts]);
      if (bucket !== 'provider-docs' || db.objects.some(o => o.name === path) || !path.startsWith(UID + '/')) return Promise.resolve({ data: null, error: { message: 'refused' } });
      db.objects.push({ name: path, type: file.type, size: file.size }); return Promise.resolve({ data: { path }, error: null });
    } }; } },
    rpc,
    channel() { const c = { on: (e, f, cb) => { (W.__rt = W.__rt || []).push(cb); return c; }, subscribe: () => c }; return c; },   // W.__rt: realtime callbacks a test can fire
    removeChannel() {},
  };
}
