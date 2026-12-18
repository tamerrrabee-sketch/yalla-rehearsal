// Phase 4 step 7: a guide is booked only on a free time the provider opened (no invented availability).
// window.YC.freeTimes stands in for the database (js/cloud.js → list_free_slots + provider_services); the server rules
// themselves are proven by the SQL tests in supabase/tests.
import { beforeEach, describe, expect, test } from 'vitest';
import { boot, settle, type App } from './boot';

const GUIDE = { id: 'real1', name: 'Test Guide', ar: 'مرشد', langs: ['EN'], price: 900, n: 0, rating: 0, svc: { en: 'Guide', ar: 'مرشد' }, bio: { en: 'x', ar: 'x' } };
const SOME = {
  services: [
    { id: 'sv1', title_en: 'Short walk', title_ar: 'جولة قصيرة', duration_min: 60, price_egp: 900, sort: 0 },
    { id: 'sv2', title_en: 'Half day', title_ar: 'نص يوم', duration_min: 180, price_egp: 1500, sort: 1 },
  ],
  slots: [
    { slot_id: 's1', starts_at: '2030-01-10T07:00:00Z', ends_at: '2030-01-10T08:00:00Z', places_left: 1 },
    { slot_id: 's2', starts_at: '2030-01-10T09:00:00Z', ends_at: '2030-01-10T13:00:00Z', places_left: 2 },
    { slot_id: 'past', starts_at: '2020-01-10T09:00:00Z', ends_at: '2020-01-10T13:00:00Z', places_left: 2 },
    { slot_id: 'full', starts_at: '2030-01-12T09:00:00Z', ends_at: '2030-01-12T13:00:00Z', places_left: 0 },
  ],
};

let a: App;
async function openCheckout(freeTimes: ((pid: string) => Promise<unknown>) | undefined, lang = 'en') {
  a = await boot({ lang });
  (window as any).YC = freeTimes ? { enabled: true, freeTimes, saveBooking: async () => ({ ok: true, id: 'server-booking', status: 'confirmed', total: 1500, code: '8001' }) } : undefined;
  a.api.setGuides([GUIDE]);
  a.api.go('guide', { id: 'real1' });
  await settle();
  (document.querySelector('[data-act="bookGuide"]') as HTMLElement).click();
  await settle();
}
const pay = () => document.querySelector('[data-act="pay"]') as HTMLElement | null;

describe('guide checkout', () => {
  beforeEach(() => { (window as any).YC = undefined; });

  test('without the cloud: says free times need a connection, offers retry, no pay button', async () => {
    await openCheckout(undefined);
    expect(a.html()).toContain(a.api.t('ckOff'));
    expect(document.querySelector('[data-act="ckRetry"]')).not.toBeNull();
    expect(pay()).toBeNull();
  });

  test('a failed load is shown the same way, and retry loads again', async () => {
    let down = true;
    await openCheckout(async () => { if (down) throw new Error('down'); return SOME; });
    expect(a.html()).toContain(a.api.t('ckOff'));
    down = false;
    (document.querySelector('[data-act="ckRetry"]') as HTMLElement).click();
    await settle();
    expect(document.querySelectorAll('input[name="c-sl"]').length).toBe(2);
  });

  test('provider with no free times: "no free times yet", nothing bookable', async () => {
    await openCheckout(async () => ({ slots: [], services: [] }));
    expect(a.html()).toContain(a.api.t('ckNone'));
    expect(pay()).toBeNull();
  });

  test('past and full times are never offered; the provider id is what is asked for', async () => {
    let asked = '';
    await openCheckout(async pid => { asked = pid; return SOME; });
    expect(asked).toBe('real1');
    const ids = [...document.querySelectorAll<HTMLInputElement>('input[name="c-sl"]')].map(r => r.value);
    expect(ids).toEqual(['s1', 's2']);
    expect(a.html()).toContain(a.api.t('ckLeft', { n: 2 }));
  });

  test('pay without a picked time is refused', async () => {
    await openCheckout(async () => SOME);
    pay()!.click(); await settle();
    expect(a.api.state().bookings.length).toBe(0);
    expect(document.querySelector('.toast')?.textContent).toContain(a.api.t('ckPick'));
  });

  test('choosing a longer service changes the price and disables times that are too short', async () => {
    await openCheckout(async () => SOME);
    expect(pay()!.textContent).toContain('900');
    const sv2 = document.querySelector('input[name="c-sv"][value="sv2"]') as HTMLInputElement;
    sv2.checked = true; sv2.dispatchEvent(new Event('change', { bubbles: true }));
    expect(pay()!.textContent).toContain('1,500');
    expect((document.querySelector('input[name="c-sl"][value="s1"]') as HTMLInputElement).disabled).toBe(true);
    expect((document.querySelector('input[name="c-sl"][value="s2"]') as HTMLInputElement).disabled).toBe(false);
  });

  test('the booking keeps the slot, the service and its price; the time is the slot start', async () => {
    await openCheckout(async () => SOME);
    const sv2 = document.querySelector('input[name="c-sv"][value="sv2"]') as HTMLInputElement;
    sv2.checked = true; sv2.dispatchEvent(new Event('change', { bubbles: true }));
    (document.querySelector('input[name="c-sl"][value="s2"]') as HTMLInputElement).checked = true;
    pay()!.click(); await settle();
    const b = a.api.state().bookings[0];
    expect(b).toMatchObject({ kind: 'guide', cloudId: 'server-booking', status: 'confirmed', code: '8001', pid: 'real1', slotId: 's2', serviceId: 'sv2', total: 1500, title: 'Half day', when: '2030-01-10T09:00:00.000Z' });
  });

  test('no confirmation before acknowledgment; an ambiguous response can retry the same ref', async () => {
    await openCheckout(async () => SOME);
    const refs: string[] = [];
    const YC = (window as any).YC;
    let resolve!: (result: unknown) => void;
    YC.saveBooking = (booking: { id: string }) => { refs.push(booking.id); return new Promise(r => { resolve = r; }); };
    (document.querySelector('input[name="c-sl"][value="s1"]') as HTMLInputElement).checked = true;
    const submit = pay()!;
    submit.click(); submit.click(); await settle();
    expect(refs).toHaveLength(1);
    expect(a.api.state().bookings[0]).toMatchObject({ status: 'sending', code: '' });
    expect(a.html()).not.toContain(a.api.t('bookingReceived'));
    resolve({ ok: false, code: 'unknown' }); await settle();
    expect(a.html()).toContain(a.api.t('bookingPendingD'));
    (document.querySelector('[data-act="retryBooking"]') as HTMLElement).click(); await settle();
    expect(refs).toEqual([refs[0], refs[0]]);
    resolve({ ok: true, id: 'book-real', status: 'confirmed', code: '7819', total: 950 }); await settle();
    expect(a.api.state().bookings[0]).toMatchObject({ cloudId: 'book-real', total: 950, code: '7819' });
    expect(a.html()).toContain(a.api.t('bookingReceived'));
  });

  test('times are shown in Egypt time (UTC+2 in January), Arabic service names in Arabic', async () => {
    await openCheckout(async () => SOME, 'ar');
    const h = a.html();
    expect(h).toContain('نص يوم');
    // 09:00Z = 11:00 Cairo, 13:00Z = 15:00 Cairo (Arabic-Indic digits in ar-EG)
    expect(h).toMatch(/١١:٠٠.١٥:٠٠/);
  });
});
