// Yalla cloud layer: Supabase (free tier) for accounts, bookings, reports, SOS and the provider list.
// Travel tools work offline. Booking, cancellation, applications and SOS require a live connection.
// Only explicitly supported background writes go through the outbox.
const cfg = window.YALLA_CONFIG || {};
const YC = { enabled: false, user: null, ready: false };
window.YC = YC;

const OUTBOX = 'yalla-outbox';
// H1: every queued job carries the account that made it (owner). A job is sent only while that same account is signed in.
// NEXT = queued before this phone had any account (offline first start); only the guest account created next may adopt it.
const NEXT = '@next';
const emit = () => window.dispatchEvent(new Event('yalla-cloud'));
const appReady = () => new Promise(res => (window.YallaApp ? res() : window.addEventListener('yalla-app-ready', res, { once: true })));
const ar = () => window.YallaApp && window.YallaApp.state().lang === 'ar';
const S0 = () => window.YallaApp.state();
const inactiveJobs = new Set(['booking', 'cancel', 'sos', 'apply', 'care', 'report']);  // H2: reports are sent online with a visible result, never replayed
// Old versions queued sensitive or time-critical work. Do not transmit it on upgrade.
try {
  const jobs = JSON.parse(localStorage.getItem(OUTBOX) || '[]');
  if (Array.isArray(jobs) && jobs.some(j => inactiveJobs.has(j?.t))) {
    localStorage.setItem(OUTBOX, JSON.stringify(jobs.filter(j => !inactiveJobs.has(j?.t))));
  }
} catch (_) { /* local storage is optional */ }
// H1: jobs from versions before owners existed. A review is checked by the server (own completed booking only), so it is
// bound to the account signed in on this phone now and the server refuses it for anyone else. A profile write is not:
// it would copy one person's name and nationality into another account, so it is dropped (it is sent again from the
// app the next time the profile is saved).
try {
  const jobs = JSON.parse(localStorage.getItem(OUTBOX) || '[]');
  if (Array.isArray(jobs) && jobs.some(j => j && !('owner' in j))) {
    let uid = null; try { uid = JSON.parse(localStorage.getItem('yalla-auth') || 'null')?.user?.id || null; } catch (_) {}
    localStorage.setItem(OUTBOX, JSON.stringify(jobs.filter(j => j && ('owner' in j || (j.t === 'review' && uid)))
      .map(j => ('owner' in j ? j : { ...j, owner: uid }))));
  }
} catch (_) { /* local storage is optional */ }
// Clear this phone: queued sends go with the rest of the local data. The sign-in itself is kept (see the app's message).
// H1 (retest): clearing has its own generation. Work that has not been sent yet is cancelled; a request already on the
// wire cannot be recalled (it is counted in `sending` and the app says so); a late answer to it never re-queues anything.
// The clear only counts once storage confirms the queue is gone; otherwise nothing is cancelled and ok=false.
let clearGen = 0, sending = 0;
YC.clearGen = () => clearGen;
YC._sending = d => { sending = Math.max(0, sending + d); };
YC.clearLocal = () => {
  const u = YC.user, who = { signedIn: !!u && !u.is_anonymous, guest: !!u && !!u.is_anonymous, email: (u && !u.is_anonymous && u.email) || '' };
  let gone = false; try { localStorage.removeItem(OUTBOX); gone = localStorage.getItem(OUTBOX) === null; } catch (_) { gone = false; }
  if (!gone) return { ok: false, ...who };
  clearGen++;
  return { ok: true, sending, ...who };
};

// Everything below is a no-op until the Supabase URL and anon key are set in config.js
const noop = async () => ({ ok: false, msg: 'Cloud sync is not set up yet.' });
// Free times + services of one provider for the checkout (Phase 4). null = no cloud here (not set up, or it failed to load).
let sbReady; const sbP = new Promise(r => { sbReady = r; });
YC.freeTimes = async pid => {
  const sb = await Promise.race([sbP, new Promise(r => setTimeout(() => r(null), 8000))]);
  if (!sb) return null;
  const [sl, sv] = await Promise.all([
    sb.rpc('list_free_slots', { p_provider_id: pid, p_days: 60 }),
    sb.from('provider_services').select('id,title_en,title_ar,duration_min,price_egp,sort').eq('provider_id', pid).eq('active', true).order('sort')
  ]);
  if (sl.error || sv.error) throw sl.error || sv.error;
  return { slots: sl.data || [], services: sv.data || [] };
};
Object.assign(YC, { renewCode: async () => null, logError: () => {}, saveCare: noop, cancelBooking: noop, saveReview: noop, saveApplication: noop, saveBooking: noop, saveReport: noop, sendReport: async () => ({ ok: false, code: 'not_connected' }), sendSOS: noop, saveProfile: noop, signIn: noop, signUp: noop, signOut: noop });

if (!(cfg.supabaseUrl && cfg.supabaseAnonKey && !cfg.supabaseUrl.includes('YOUR-'))) sbReady(null);
else {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.120.0').catch(() => ({ createClient: null }));
  if (!createClient) sbReady(null);
  else {
  const sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'yalla-auth' }
  });
  YC.sb = sb;
  YC.enabled = true;
  sbReady(sb);

  const outbox = {
    read() { try { const jobs = JSON.parse(localStorage.getItem(OUTBOX) || '[]'); return Array.isArray(jobs) ? jobs.filter(j => j && !inactiveJobs.has(j.t)) : []; } catch (_) { return []; } },
    write(a) { try { localStorage.setItem(OUTBOX, JSON.stringify(a)); } catch (_) {} },
    push(job) { const a = this.read(); a.push(job); this.write(a); },
    take(fn) { const a = this.read(), keep = [], out = []; a.forEach(j => (fn(j) ? out : keep).push(j)); this.write(keep); return out; }
  };
  // H1 fence: bumped on every account change. A send that started under one account stops before its next write
  // once the account changes; the rest stay queued for the account that made them.
  let epoch = 0;
  const uidNow = () => (YC.user && YC.user.id) || null;
  const adoptNext = uid => { const a = outbox.read(); if (a.some(j => j.owner === NEXT)) outbox.write(a.map(j => (j.owner === NEXT ? { ...j, owner: uid } : j))); };
  const dropNext = () => { const a = outbox.read(); if (a.some(j => j.owner === NEXT)) outbox.write(a.filter(j => j.owner !== NEXT)); };

  // Bot protection (free Cloudflare Turnstile): an invisible check gives a one-time token for each sign-in.
  let tsLoad = null;
  function captcha() {
    if (!cfg.turnstileSiteKey) return Promise.resolve(undefined);
    tsLoad = tsLoad || new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true; s.onload = res; s.onerror = rej; document.head.appendChild(s);
    });
    return tsLoad.then(() => new Promise(res => {
      const box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:9999';
      document.body.appendChild(box);
      const done = t => { setTimeout(() => box.remove(), 0); res(t); };
      window.turnstile.render(box, { sitekey: cfg.turnstileSiteKey, size: 'flexible', appearance: 'interaction-only',
        callback: done, 'error-callback': () => done(undefined), 'timeout-callback': () => done(undefined) });
    })).catch(() => undefined);
  }
  YC.captcha = captcha;

  // Make sure there is a user: a free anonymous guest account until the visitor signs up.
  // Single flight: SOS, a booking and start-up can all ask at once; only one guest account is ever created.
  let userJob = null;
  function ensureUser() {
    userJob = userJob || (async () => {
      const { data } = await sb.auth.getSession();
      if (data.session) { YC.user = data.session.user; return YC.user; }
      YC.user = null;
      const captchaToken = await captcha();
      const r = await sb.auth.signInAnonymously({ options: { captchaToken } }).catch(e => ({ error: e }));
      if (!r.error && r.data && r.data.user) { YC.user = r.data.user; adoptNext(YC.user.id); }   // first account on this phone
      return YC.user;
    })().finally(() => { userJob = null; });
    return userJob;
  }
  // First visit only: the bot check (about 1.4 MB from Cloudflare) waits until the first screen has loaded.
  // SOS and bookings do not wait for this; they call ensureUser() themselves.
  async function afterFirstPaint() {
    const { data } = await sb.auth.getSession();
    if (data.session) return;
    await new Promise(r => {
      const go = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 3000 }) : r()), 1500);
      if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
    });
  }

  // A booking is acknowledged only when create_booking returns its server row.
  // A retry uses the same client_ref. Do not rotate a code silently on reconciliation.
  const FINAL = /slot_required|slot_unavailable|slot_full|slot_too_short|service_required|service_unavailable|demo_provider|provider_unavailable|bad_client_ref|too_many_bookings/;
  async function insertBooking(b) {
    const { data, error } = await sb.rpc('create_booking', { p_client_ref: b.id, p_provider_id: b.pid,
      p_scheduled_for: b.when || null, p_visitor_name: ((S0().profile.name || '').trim().split(/\s+/)[0] || '').slice(0, 80) || null,
      p_meeting_point: (b.meet || '').slice(0, 200) || null, p_service_id: b.serviceId || null, p_slot_id: b.slotId || null });
    if (error) return { ok: false, code: FINAL.test(error.message || '') ? 'rejected' : 'unknown' };
    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.booking_id || typeof row.status !== 'string') return { ok: false, code: 'unknown' };
    return { ok: true, id: row.booking_id, code: row.start_code || '', total: row.total_egp, status: row.status };
  }
  async function insertSOS(pos, booking) {
    const { error } = await sb.from('sos_events').insert({
      lat: pos ? pos.coords.latitude : null, lng: pos ? pos.coords.longitude : null,
      accuracy_m: pos ? Math.round(pos.coords.accuracy) : null, booking_local_id: booking ? booking.id : null,
      language: (l => (['en', 'ar', 'fr', 'de', 'ru', 'zh'].includes(l) ? l : 'en'))(window.YallaApp && window.YallaApp.state().lang)   // retest: all six app languages
    });
    if (error) throw error;
  }

  // A refusal from the database (a Postgres error code) is final: the job is dropped, never retried forever.
  const finalErr = e => !!e && typeof e.code === 'string' && /^[0-9A-Z]{5}$/.test(e.code);
  class Fenced extends Error {}
  class Cleared extends Error {}
  async function run(job, ep, cg) {
    // Sent only by the account that queued it, only if no account change happened since this send began, and only
    // if this phone was not cleared since the job was taken (cg = clear generation at that moment).
    if (cg !== clearGen) throw new Cleared('cleared');
    if (!job.owner || job.owner === NEXT || uidNow() !== job.owner || ep !== epoch) throw new Fenced('other account');
    YC._sending(1);
    try {
      if (job.t === 'review') {
        // only for the visitor's own completed booking, once (checked by the server)
        if (!job.data.booking_id) return;
        const { error } = await sb.rpc('submit_review', { p_booking: job.data.booking_id, p_stars: job.data.stars, p_comment: job.data.comment || null });
        if (error) throw error;
      } else if (job.t === 'profile') {
        const { error } = await sb.from('profiles').upsert({ id: job.owner, ...job.data });
        if (error) throw error;
      }
    } finally { YC._sending(-1); }
  }
  async function enqueue(job) {
    const ep = epoch, cg = clearGen;
    const u = navigator.onLine ? await ensureUser().catch(() => null) : uidNow() && YC.user;
    if (ep !== epoch || cg !== clearGen) return false;   // account changed or phone cleared meanwhile: neither send nor queue
    job.owner = (u && u.id) || (YC.user && YC.user.id) || NEXT;
    try { await run(job, ep, cg); emit(); return true; }
    catch (e) { if (!finalErr(e) && !(e instanceof Cleared) && cg === clearGen) outbox.push(job); return false; }   // a late failure after a clear is dropped
  }
  let flushJob;
  function flush() {
    if (!flushJob) flushJob = flushOnce().finally(() => { flushJob = null; });
    return flushJob;
  }
  async function flushOnce() {
    if (!navigator.onLine || !(await ensureUser().catch(() => null))) return;
    const ep = epoch, uid = uidNow(), cg = clearGen;
    const mine = outbox.take(j => j.owner === uid);   // other accounts' jobs are never touched
    for (let i = 0; i < mine.length; i++) {
      if (cg !== clearGen) break;   // cleared: the jobs taken out are discarded, not put back or sent
      if (ep !== epoch || uidNow() !== uid) { mine.slice(i).forEach(j => outbox.push(j)); break; }
      try { await run(mine[i], ep, cg); } catch (e) { if (!finalErr(e) && !(e instanceof Cleared) && cg === clearGen) outbox.push(mine[i]); }
    }
    emit();
  }

  async function onlineWrite(task) {
    if (!navigator.onLine) return { ok: false, code: 'offline' };
    try {
      const user = await ensureUser();
      if (!user) return { ok: false, code: 'auth' };
      return await task(user);
    } catch (_) { return { ok: false, code: 'unknown' }; }
  }
  YC.saveBooking = b => onlineWrite(user => {
    if (b.cloudOwner && b.cloudOwner !== user.id) return { ok: false, code: 'account' };
    b.cloudOwner = user.id;
    window.YallaApp.save();
    return insertBooking(b);
  });
  // H2: one online attempt with an authoritative answer. Received = the server returned the stored row, or the same
  // reference is already stored for this account (an earlier attempt landed but its answer was lost).
  YC.sendReport = r => onlineWrite(async user => {
    if (r.owner && r.owner !== user.id) return { ok: false, code: 'account' };
    if (!r.owner) { r.owner = user.id; window.YallaApp.save(); }
    const b = r.booking ? S0().bookings.find(x => x.id === r.booking) : null;
    const bookingId = b && b.cloudId && (!b.cloudOwner || b.cloudOwner === user.id) ? b.cloudId : null;
    const { data, error } = await sb.from('reports').insert({ case_no: r.id, type: r.type, details: r.text || '', booking_id: bookingId })
      .select('case_no,created_at,type,details').single();
    if (!error && data && data.case_no === r.id) return { ok: true, at: data.created_at, stored: { type: data.type || r.type, text: data.details ?? (r.text || '') } };
    if (error && error.code === '23505') {
      // the same reference is already stored (an earlier answer was lost): the receipt is for what is STORED, not for
      // whatever the screen holds now
      const q = await sb.from('reports').select('case_no,created_at,type,details').eq('case_no', r.id).maybeSingle();
      if (!q.error && q.data) return { ok: true, at: q.data.created_at, stored: { type: q.data.type, text: q.data.details ?? '' } };
    }
    return { ok: false, code: error && /row-level security|permission denied/i.test(error.message || '') ? 'rejected' : 'unknown' };
  });
  YC.saveReport = () => Promise.resolve(false);   // no background reports any more (kept for older callers)
  YC.saveApplication = a => onlineWrite(async user => {
    const { error } = await sb.from('provider_applications').insert({ ...a, user_id: user.id });
    return error ? { ok: false, code: 'unknown' } : { ok: true };
  });
  YC.saveCare = r => onlineWrite(async user => {
    const { error } = await sb.from('care_requests').insert({ ...r, user_id: user.id });
    return error ? { ok: false, code: 'unknown' } : { ok: true };
  });
  YC.cancelBooking = b => onlineWrite(async user => {
    if (!b.cloudId || (b.cloudOwner && b.cloudOwner !== user.id)) return { ok: false, code: 'account' };
    const { data, error } = await sb.rpc('cancel_booking', { p_booking: b.cloudId });
    if (error) return { ok: false, code: 'unknown' };
    if (data !== 'ok') { await pullBookings(); return { ok: false, code: 'rejected' }; }
    return { ok: true };
  });
  YC.saveReview = r => enqueue({ t: 'review', data: r });
  // A fresh start code for the visitor's own open booking (new phone, or after too many wrong tries)
  YC.renewCode = async b => { if (!b.cloudId) return null; const { data, error } = await sb.rpc('renew_start_code', { p_booking: b.cloudId }); return error ? null : data; };
  YC.saveProfile = (p, lang) => enqueue({ t: 'profile', data: { name: p.name || null, nationality: p.nationality, purpose: p.purpose,
    travel_party: p.who, budget: p.budget, step_free: !!p.access, language: lang } });
  YC.sendSOS = () => onlineWrite(async () => {
    const pos = await new Promise(resolve => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(resolve, () => resolve(null),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 });
    });
    // Never persist coordinates for a later send, and never attach an unrelated booking.
    await insertSOS(pos, null);
    return { ok: true, location: !!pos };
  });

  // ---- accounts ----
  const msg = (en, arb) => (ar() ? arb : en);
  YC.signUp = async (email, password) => {
    if (!email || (password || '').length < 6) return { ok: false, msg: msg('Enter an email and a password of 6+ characters.', 'اكتب الإيميل وكلمة سر ٦ حروف أو أكثر.') };
    // A guest keeps all their bookings: the guest account is upgraded in place.
    const u = await ensureUser();
    // After the confirmation email, come back to the app itself (not the bare github.io address)
    const emailRedirectTo = location.origin + location.pathname.replace(/[^/]*$/, '');
    const r = u && u.is_anonymous ? await sb.auth.updateUser({ email, password }, { emailRedirectTo })
      : await sb.auth.signUp({ email, password, options: { emailRedirectTo, captchaToken: await captcha() } });
    if (r.error) return { ok: false, msg: r.error.message };
    return { ok: true, msg: msg('Check your email to confirm your account.', 'افتح إيميلك وأكّد الحساب.') };
  };
  YC.signIn = async (email, password) => {
    const r = await sb.auth.signInWithPassword({ email, password, options: { captchaToken: await captcha() } });
    if (r.error) return { ok: false, msg: r.error.message };
    epoch++; dropNext();   // jobs queued before any account belong to whoever used the phone then, not to this account
    if (r.data && r.data.user) YC.user = r.data.user;
    await pullBookings();
    flush().catch(() => {});   // this account's own queued items, if any were left from an earlier visit
    return { ok: true, msg: msg('Signed in.', 'تم تسجيل الدخول.') };
  };
  YC.signOut = async () => { epoch++; dropNext(); await sb.auth.signOut(); YC.user = null; await ensureUser(); emit(); };

  // ---- journal backup (Phase 6, table journal_entries: own rows only, confirmed non-guest accounts; D-019) ----
  // Each returns { ok, ... }; the database refuses guests and unconfirmed accounts whatever the app sends.
  const jbUser = () => { const u = YC.user; return u && !u.is_anonymous && u.email_confirmed_at ? u : null; };
  YC.journalPush = async entries => {
    const u = jbUser(); if (!u) return { ok: false };
    const rows = entries.map(e => ({ user_id: u.id, day_index: e.day, body: e.body }));
    if (!rows.length) return { ok: true, n: 0 };
    const { error } = await sb.from('journal_entries').upsert(rows, { onConflict: 'user_id,day_index' });
    return error ? { ok: false } : { ok: true, n: rows.length };
  };
  YC.journalPull = async () => {
    const u = jbUser(); if (!u) return { ok: false };
    const { data, error } = await sb.from('journal_entries').select('day_index,body,updated_at').eq('user_id', u.id).order('day_index');
    return error ? { ok: false } : { ok: true, rows: (data || []).map(r => ({ day: r.day_index, body: r.body })) };
  };
  YC.journalDelete = async () => {
    const u = jbUser(); if (!u) return { ok: false };
    const { error } = await sb.from('journal_entries').delete().eq('user_id', u.id);
    return error ? { ok: false } : { ok: true };
  };

  // ---- community tips (Phase 6, migration 12, D-020): approved tips for everyone (no author), own tips for the author ----
  YC.tipsFor = async place => {
    const { data, error } = await sb.rpc('list_tips', { p_place: place, p_lang: null, p_limit: 20 });
    return error ? { ok: false } : { ok: true, rows: data || [] };
  };
  YC.tipSubmit = async (body, lang, place) => {
    if (!jbUser()) return { ok: false, code: 'sign_in_required' };
    const { data, error } = await sb.rpc('submit_tip', { p_body: body, p_lang: lang, p_place: place || null });
    if (error) return { ok: false, code: 'error' };
    const s = String(data || '');
    return s.startsWith('ok:') ? { ok: true, id: Number(s.slice(3)) } : { ok: false, code: s };
  };
  YC.myTips = async () => {
    const u = jbUser(); if (!u) return { ok: false };
    const { data, error } = await sb.from('community_tips').select('id,place_id,lang,body,status,review_note,created_at')
      .eq('user_id', u.id).order('created_at', { ascending: false }).limit(100);
    return error ? { ok: false } : { ok: true, rows: data || [] };
  };
  YC.tipDelete = async id => {
    if (!jbUser()) return { ok: false };
    const { data, error } = await sb.rpc('delete_my_tip', { p_id: id });
    return { ok: !error && data === 'ok' };
  };

  // ---- Yalla's own place ratings (Phase 10, migration 20261217_02, D-035): summary from 3+ ratings, own rating ----
  YC.canRate = () => !!jbUser();
  YC.ratingSummary = async place => {
    const { data, error } = await sb.rpc('place_rating_summary', { p_place: place });
    if (error) return { ok: false };
    const r = (data || [])[0];
    return { ok: true, n: r ? r.n : 0, avg: r ? Number(r.avg_stars) : null };
  };
  YC.myRating = async place => {
    const u = jbUser(); if (!u) return { ok: false };
    const { data, error } = await sb.from('place_ratings').select('stars').eq('user_id', u.id).eq('place_id', place).maybeSingle();
    return error ? { ok: false } : { ok: true, stars: data ? data.stars : 0 };
  };
  YC.rate = async (place, stars) => {
    if (!jbUser()) return { ok: false, code: 'sign_in_required' };
    const { data, error } = stars ? await sb.rpc('rate_place', { p_place: place, p_stars: stars }) : await sb.rpc('remove_my_rating', { p_place: place });
    return error ? { ok: false, code: 'error' } : { ok: data === 'ok', code: data };
  };

  // ---- chat with the Yalla team (Phase 10, migration 20261217_03, D-036): guests may write; one thread per account ----
  function noFn(e) { return !!e && (e.code === 'PGRST202' || /could not find the function/i.test(String(e.message || ''))); }
  // Sprint 4: newest-first pages (migration 20261221_02) so the newest messages of a long conversation are always
  // shown; rows come back oldest-first for display, with more = older messages exist. Without the migration the capped
  // legacy list (oldest 200) is used and complete=false once it is full: newer messages may then be missing from it.
  YC.chatPages = null;
  const LEGACY_CAP = 200;
  YC.chatList = async (before) => {
    const u = await ensureUser(); if (!u) return { ok: false };
    if (YC.chatPages !== false) {
      let r; try { r = await sb.rpc('my_team_messages_page', { p_before: before || null, p_limit: 100 }); } catch (_) { return { ok: false }; }
      if (!r.error) { YC.chatPages = true; const rows = (r.data || []).slice().reverse(); return { ok: true, rows, more: !!(r.data && r.data[0] && r.data.some(x => x.has_more)), complete: true }; }
      if (!noFn(r.error)) return { ok: false };
      YC.chatPages = false;
    }
    if (before) return { ok: true, rows: [], more: false, complete: false };
    let r; try { r = await sb.rpc('my_team_messages'); } catch (_) { return { ok: false }; }
    if (r.error) return { ok: false };
    const rows = r.data || [];
    return { ok: true, rows, more: false, complete: rows.length < LEGACY_CAP };
  };
  // Phase 11 (D-037, D-039): team alerts (anyone), unread team replies (no read marking), memories backup (full accounts).
  YC.alerts = async () => {
    const { data, error } = await sb.rpc('active_alerts');
    return error ? { ok: false } : { ok: true, rows: data || [] };
  };
  YC.unreadTeam = async () => {
    if (!YC.user) return { ok: false };
    const { data, error } = await sb.rpc('my_unread_team');
    const r = Array.isArray(data) ? data[0] : data;
    return error || !r ? { ok: false } : { ok: true, n: r.unread || 0, last: r.last_at || null };
  };
  YC.memPush = async (visited, favs) => {
    if (!jbUser()) return { ok: false, code: 'full_account_required' };
    const { data, error } = await sb.rpc('save_my_memories', { p_visited: visited, p_favs: favs });
    return error ? { ok: false, code: 'error' } : data === 'ok' ? { ok: true } : { ok: false, code: String(data) };
  };
  YC.memPull = async () => {
    if (!jbUser()) return { ok: false, code: 'full_account_required' };
    const { data, error } = await sb.rpc('my_memories');
    if (error) return { ok: false, code: 'error' };
    const r = Array.isArray(data) ? data[0] : data;
    return { ok: true, row: r ? { visited: r.visited || [], favs: r.favs || [], at: r.updated_at } : null };
  };
  YC.canBackup = () => !!jbUser();
  // Retest 2 (H8B): each send attempt carries its own reference (cid). With migration 20261221_01 the server stores at
  // most one message per reference and can say exactly whether that attempt was stored. Without it (function not
  // found, nothing executed) the attempt is sent the older way and marked 'legacy': it can then never be confirmed
  // automatically. YC.chatIds remembers which kind of backend answered (null until known).
  const sendRpc = async (args) => { try { return await sb.rpc('send_team_message', args); } catch (e) { return { thrown: true }; } };
  YC.chatIds = null;
  YC.chatSend = async (body, topic, cid) => {
    const u = await ensureUser(); if (!u) return { ok: false, code: 'sign_in_required' };
    let legacy = !cid || YC.chatIds === false, r;
    if (!legacy) { r = await sendRpc({ p_body: body, p_topic: topic || 'general', p_client_id: cid }); if (!r.thrown && noFn(r.error)) { YC.chatIds = false; legacy = true; } else if (!r.thrown && !r.error) YC.chatIds = true; }
    if (legacy) r = await sendRpc({ p_body: body, p_topic: topic || 'general' });
    if (r.thrown) return { ok: false, code: 'uncertain', legacy };   // no answer: the message may have been stored
    if (r.error) return { ok: false, code: /fetch|network|timeout|abort|load failed/i.test(String(r.error.message || '')) ? 'uncertain' : 'error', legacy };
    const s = String(r.data || '');
    return s.startsWith('ok:') ? { ok: true, id: Number(s.slice(3)), legacy } : { ok: false, code: s, legacy };
  };
  // exact status of one attempt: { ok:true, stored:true|false } | { ok:false } (unknown) | { ok:false, legacy:true } (cannot be known)
  YC.chatStatus = async cid => {
    const u = await ensureUser(); if (!u || !cid) return { ok: false };
    let r; try { r = await sb.rpc('my_message_status', { p_client_id: cid }); } catch (_) { return { ok: false }; }
    if (r.error) { if (noFn(r.error)) { YC.chatIds = false; return { ok: false, legacy: true }; } return { ok: false }; }
    const s = String(r.data || ''); if (s.startsWith('ok:')) return { ok: true, stored: true, id: Number(s.slice(3)) };
    if (s === 'unknown') return { ok: false, unknown: true };   // the server's references are not intact: unresolved, never 'missing'
    return s === 'missing' ? { ok: true, stored: false } : { ok: false };
  };

  // ---- loyalty points (Phase 6, migration 10, D-018): read only. Balance from my_loyalty(), own ledger rows (RLS). ----
  // created_by is not read (it can hold a team member's email).
  YC.myPoints = async () => {
    const u = YC.user; if (!u) return { ok: false };
    const [a, b] = await Promise.all([
      sb.rpc('my_loyalty'),
      sb.from('loyalty_ledger').select('id,points,reason,note,booking_id,created_at').eq('user_id', u.id).order('created_at', { ascending: false }).limit(100),
    ]);
    if (a.error || b.error) return { ok: false };
    const s = (Array.isArray(a.data) ? a.data[0] : a.data) || {};
    return { ok: true, sum: { balance: Number(s.balance) || 0, earned: Number(s.earned) || 0 }, rows: b.data || [] };
  };

  // ---- delete my data in the database (Phase 7, migration 14, D-023). Own rows only; the server decides what is
  // deleted, anonymised or refused. The sign-in account is kept. Nothing on the phone is touched here. ----
  YC.myDataSummary = async () => {
    if (!YC.user) return { ok: false };
    const { data, error } = await sb.rpc('my_data_summary');
    if (error || !data || data.result !== 'ok') return { ok: false };
    return { ok: true, sum: data };
  };
  YC.deleteMyData = async word => {
    if (!YC.user) return { ok: false };
    // queued items not yet sent from this phone would arrive after the deletion: send them first, or stop
    await flush();
    if (outbox.read().length) return { ok: false, code: 'pending' };
    const { data, error } = await sb.rpc('delete_my_data', { p_confirm: word });
    if (error || !data) return { ok: false };
    if (data.result === 'ok') return { ok: true, done: data };
    return { ok: false, code: data.result, blockers: Array.isArray(data.blockers) ? data.blockers : [] };
  };

  // Bookings made on another phone appear here after sign-in.
  // Apply a booking row from the database (status changes made by the provider or the team).
  function applyRow(row) {
    const S = window.YallaApp.state();
    const ref = row.client_ref || row.local_id;
    let b = S.bookings.find(x => x.cloudId === row.id || (ref && x.id === ref && (!x.cloudOwner || x.cloudOwner === row.user_id)));
    if (!b) {
      b = { id: 'c' + row.id, cloudId: row.id, cloudOwner: row.user_id, kind: row.kind, ride: row.ride, pid: row.provider_id, title: row.title, sub: row.subtitle,
        total: row.total_egp, code: '', status: row.status, when: row.scheduled_for || '', meet: row.meeting_point || '' };
      S.bookings.push(b); return true;
    }
    const prev = b.status; let changed = false;
    if (!b.cloudId) { b.cloudId = row.id; changed = true; }
    if (row.user_id && b.cloudOwner !== row.user_id) { b.cloudOwner = row.user_id; changed = true; }
    if (Number.isFinite(row.total_egp) && b.total !== row.total_egp) { b.total = row.total_egp; changed = true; }
    if (!['confirmed', 'accepted'].includes(row.status) && b.code) { b.code = ''; changed = true; }
    // the phone's own "reported" mark stays; everything else follows the database
    if (row.status !== prev && !(prev === 'reported' && row.status !== 'cancelled')) { b.status = row.status; changed = true; }
    if ((row.provider_note || '') !== (b.pnote || '')) { b.pnote = row.provider_note || ''; changed = true; }
    if (changed && b.status !== prev) window.dispatchEvent(new CustomEvent('yalla-booking-status', { detail: { b, prev } }));
    return changed;
  }
  async function pullBookings() {
    const uid = YC.user?.id;
    if (!uid) return;
    const { data, error } = await sb.from('bookings').select('*').order('created_at');
    if (error || !data || YC.user?.id !== uid) return;
    let ch = false; for (const row of data) ch = applyRow(row) || ch;
    if (ch) { window.YallaApp.save(); emit(); }
  }
  YC.pullBookings = pullBookings;
  let liveCh = null;
  function liveBookings() {
    if (!YC.user || liveCh) return;
    const uid = YC.user.id;
    liveCh = sb.channel('my-bookings-' + uid).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'bookings', filter: 'user_id=eq.' + YC.user.id },
      p => { if (YC.user?.id === uid && p.new && applyRow(p.new)) { window.YallaApp.save(); emit(); } }).subscribe();
  }
  // backup when live updates are not available: check open bookings every minute
  setInterval(() => {
    const S = window.YallaApp && window.YallaApp.state();
    if (S && navigator.onLine && !document.hidden && S.bookings.some(b => b.cloudId && ['confirmed', 'accepted', 'started'].includes(b.status))) pullBookings().catch(() => {});
  }, 60000);
  YC.logError = (msg, src, view) => { sb.from('client_errors').insert({ msg, src, view: view || null, version: (window.YALLA_VERSION || '').slice(0, 40) || null, ua: navigator.userAgent.slice(0, 300) }).then(() => {}, () => {}); };

  // Verified providers come from the database (falls back to the built-in list offline).
  async function loadProviders() {
    const { data, error } = await sb.from('providers').select('*').eq('active', true).order('rating', { ascending: false });
    if (error || !data || !data.length) return;
    window.YallaApp.setGuides(data.map(p => ({ id: p.id, name: p.name, ar: p.name_ar || p.name, f: !!p.female, langs: p.languages || [],
      rating: Number(p.rating) || 0, n: p.reviews_count || 0, price: p.price_egp, demo: !!p.is_demo, verified: !!p.verified && !p.is_demo,
      svc: { en: p.service_en, ar: p.service_ar || p.service_en }, bio: { en: p.bio_en || '', ar: p.bio_ar || p.bio_en || '' } })));
  }

  sb.auth.onAuthStateChange((_e, session) => { const old = YC.user && YC.user.id; YC.user = session ? session.user : null; if (YC.user?.id !== old) { if (old) epoch++;   /* a switch away from an account; a first sign-in on this phone is not */ if (liveCh) { sb.removeChannel(liveCh); liveCh = null; } liveBookings(); } emit(); });
  window.addEventListener('online', flush);

  await appReady();
  await afterFirstPaint();
  await ensureUser();
  YC.ready = true; emit();
  loadProviders().catch(() => {});
  flush().catch(() => {}).then(() => pullBookings()).catch(() => {});
  liveBookings();
}
}
