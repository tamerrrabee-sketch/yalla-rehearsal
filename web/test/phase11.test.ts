// Phase 11: medical visit planner, appointments calendar, memories merge, team alerts, inbox, verified badge.
import { afterEach, describe, expect, test } from 'vitest';
import { boot, settle, LANGS } from './boot';

describe('medical visit planner', () => {
  test('arranges days around appointments: leave 90 min early, rest after surgery, gentle visits otherwise', async () => {
    const a = await boot({ lang: 'en' });
    const { medPlan } = await import('../src/views/medplan.js');
    const appts = [{ date: '2027-03-10', time: '09:30', what: 'Knee surgery' }];
    const rest = medPlan({ appts, mode: 'rest', gentle: ['gem', 'felucca'] });
    expect(rest.map((d: any) => d.date)).toEqual(['2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13']);
    expect(rest[0].items[0].k).toBe('arrive');
    expect(rest[1].items[0]).toMatchObject({ k: 'appt', time: '09:30', leave: '08:00', what: 'Knee surgery' });
    expect(rest[2].items[0].k).toBe('rest');
    expect(rest[3].items[0].k).toBe('rest');
    expect(rest[4].items[0]).toMatchObject({ k: 'gentle', place: 'gem' });
    const light = medPlan({ appts, mode: 'light', gentle: ['gem'] });
    expect(light.length).toBe(3);
    expect(light[2].items[0].k).toBe('gentle');
    expect(a.api.t('md8T')).toBe('Medical visit planner');
  });
  test('uses trip dates when set; ends with a departure day; ignores bad input; never more than 30 days', async () => {
    await boot({ lang: 'en' });
    const { medPlan } = await import('../src/views/medplan.js');
    const p = medPlan({ arrive: '2027-03-08', days: 6, appts: [{ date: '2027-03-09', time: '07:00' }, { date: 'x', time: '10:00' }], mode: 'light', gentle: [] });
    expect(p.length).toBe(6);
    expect(p[1].items[0]).toMatchObject({ k: 'appt', leave: '05:30' });
    expect(p[5].items.some((x: any) => x.k === 'leave')).toBe(true);
    expect(p[2].items[0].k).toBe('free');
    expect(medPlan({ appts: [], mode: 'light', gentle: [] })).toEqual([]);
    expect(medPlan({ arrive: '2027-01-01', days: 90, appts: [{ date: '2027-01-02', time: '10:00' }], mode: 'light', gentle: [] }).length).toBe(30);
    expect(medPlan({ appts: [{ date: '2027-01-02', time: '00:30' }], mode: 'light', gentle: [] })[1].items[0].leave).toBe('23:00');
  });
  test('calendar file: Cairo time to UTC, alarm before leaving time', async () => {
    const a = await boot({ lang: 'en' });
    const { medIcs } = await import('../src/views/medplan.js');
    const ics = String(medIcs([{ date: '2027-01-12', time: '10:00', what: 'Dental, check-up' }, { date: '', time: '' }], a.m.cairoToUtc));
    expect(ics).toContain('DTSTART:20270112T080000Z');
    expect((ics.match(/BEGIN:VEVENT/g) || []).length).toBe(1);
    expect(ics).toContain('TRIGGER:-PT120M');
    expect(ics).toContain('SUMMARY:Dental  check-up');
    expect(medIcs([], a.m.cairoToUtc)).toBeNull();
  });
  test('screen shows the no-advice note, documents, Arabic phrases and the ambulance number in every language', async () => {
    for (const lang of LANGS) {
      const a = await boot({ lang, medplan: { appts: [{ date: '2027-03-10', time: '09:30', what: 'Check-up' }], mode: 'rest', docs: { md8d1: true } } });
      a.api.go('medplan', {}); await settle(40);
      const h = a.html();
      expect(h).toContain(a.api.t('md8Note'));
      expect(h).toContain('href="tel:123"');
      expect(h).toContain('فين الاستقبال؟');
      expect(h).toMatch(/1 \/ 8/);
      expect(h).toContain('data-act="mdIcs"');
    }
  });
});

describe('memories backup merge', () => {
  test('adds only known places that are missing; never removes; rejects bad keys', async () => {
    await boot({ lang: 'en' });
    const { mergeMemories } = await import('../src/views/memories.js');
    const st: any = { visited: ['pyramids'], favs: [] };
    const n = mergeMemories(st, { visited: ['pyramids', 'gem', 'not-a-place', 'Bad Key!'], favs: ['karnak', 'karnak'] });
    expect(n).toBe(2);
    expect(st.visited).toEqual(['pyramids', 'gem']);
    expect(st.favs).toEqual(['karnak']);
    expect(mergeMemories(st, null)).toBe(0);
  });
});

describe('team alerts and inbox', () => {
  afterEach(() => { delete (window as any).YC; });
  const alert = (over: object = {}) => ({ id: 7, level: 'closure', title_en: 'Museum closed today', title_ar: 'المتحف مقفول النهارده', body_en: 'Closed for an event.', body_ar: 'مقفول لحدث.',
    place_key: 'gem', city: 'cairo', posted_at: new Date(Date.now() - 3600000).toISOString(), ends_at: new Date(Date.now() + 3600000).toISOString(), ...over });
  test('Home shows active alerts with who posted and when; place page shows its own; Arabic used when present', async () => {
    const cloud = { enabled: true, alerts: async () => ({ ok: true, rows: [alert(), alert({ id: 8, level: 'info', title_en: 'Ring road traffic', place_key: null })] }) };
    const a = await boot({ lang: 'en' });
    (window as any).YC = cloud;
    const { loadAlerts } = await import('../src/views/alerts.js');
    await loadAlerts(true); a.api.go('home', {}); await settle();
    let h = a.html();
    expect(h).toContain('Museum closed today');
    expect(h).toContain('Ring road traffic');
    expect(h).toContain('From the Yalla team');
    expect(h.indexOf('Museum closed today')).toBeLessThan(h.indexOf('Ring road traffic'));
    a.api.go('place', { id: 'gem' }); await settle(); h = a.html();
    expect(h).toContain('Museum closed today'); expect(h).not.toContain('Ring road traffic');
    delete (window as any).YC;
    const b = await boot({ lang: 'ar' });
    (window as any).YC = cloud;
    const m2 = await import('../src/views/alerts.js'); await m2.loadAlerts(true); b.api.go('home', {}); await settle();
    expect(b.html()).toContain('المتحف مقفول النهارده');
  });
  test('expired alerts never show, even from the saved copy', async () => {
    localStorage.clear();
    const a = await boot({ lang: 'en' });
    localStorage.setItem('yalla-alerts-v1', JSON.stringify({ at: Date.now() - 86400000, rows: [alert({ ends_at: new Date(Date.now() - 60000).toISOString() })] }));
    const { alertsHome } = await import('../src/views/alerts.js');
    expect(alertsHome()).toBe('');
    expect(a.api.t('al8T')).toBeTruthy();
  });
  test('inbox: booking updates are listed once; the screen explains when notifications arrive', async () => {
    const a = await boot({ lang: 'en' });
    window.dispatchEvent(new CustomEvent('yalla-booking-status', { detail: { b: { id: 'b1', cloudId: 'c1', status: 'accepted', title: 'Pyramids tour' }, prev: 'confirmed' } }));
    window.dispatchEvent(new CustomEvent('yalla-booking-status', { detail: { b: { id: 'b1', cloudId: 'c1', status: 'accepted', title: 'Pyramids tour' }, prev: 'confirmed' } }));
    expect(a.api.state().inbox.length).toBe(1);
    a.api.go('help', {}); await settle();
    expect(a.html()).toContain('data-v="inbox"');
    a.api.go('inbox', {}); await settle();
    const h = a.html();
    expect(h).toContain('Pyramids tour');
    expect(h).toContain(a.api.t('bkAccepted'));
  });
});

describe('verified badge', () => {
  test('the shield shows only for guides the database marks verified', async () => {
    const a = await boot({ lang: 'en' });
    a.api.setGuides([
      { id: 'g1', name: 'Amal', ar: 'أمل', f: true, langs: ['EN'], rating: 0, n: 0, price: 900, demo: false, verified: true, svc: { en: 'Giza', ar: 'الجيزة' }, bio: { en: '', ar: '' } },
      { id: 'g2', name: 'Bassem', ar: 'باسم', f: false, langs: ['EN'], rating: 0, n: 0, price: 900, demo: false, verified: false, svc: { en: 'Luxor', ar: 'الأقصر' }, bio: { en: '', ar: '' } }]);
    a.api.go('guides', {}); await settle();
    const h = a.html();
    const g1 = h.slice(h.indexOf('data-id="g1"'), h.indexOf('data-id="g2"'));
    const g2 = h.slice(h.indexOf('data-id="g2"'));
    expect(g1).toContain('class="vf8"');
    expect(g2.split('</button>')[0]).not.toContain('class="vf8"');
  });
});
