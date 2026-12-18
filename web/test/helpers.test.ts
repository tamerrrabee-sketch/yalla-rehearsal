// Unit tests for pure helpers of the app (src/legacy/app.js exports), on the real code.
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { boot, type App } from './boot';

let a: App;
beforeAll(async () => { a = await boot({ lang: 'en', currency: 'EUR' }); });
afterEach(() => { vi.useRealTimers(); a.m.S.currency = 'EUR'; });

describe('esc', () => {
  test('escapes the five HTML-special characters', () => {
    expect(a.m.esc(`<a href="x" title='y'>&</a>`)).toBe('&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });
  test('leaves no markup in user text', () => {
    const out = a.m.esc('<img src=x onerror=alert(1)>');
    expect(out).not.toMatch(/[<>]/);
  });
  test('stringifies non-strings', () => {
    expect(a.m.esc(42)).toBe('42');
  });
});

describe('money', () => {
  test('egp formats with grouping', () => {
    expect(a.m.egp(1400)).toBe('EGP 1,400');
    expect(a.m.egp('250')).toBe('EGP 250');
  });
  test('conv shows nothing when the currency is EGP', () => {
    a.m.S.currency = 'EGP';
    expect(a.m.conv(1000)).toBe('');
  });
  test('conv uses the current rate table and symbol', () => {
    a.m.S.currency = 'EUR';
    const v = 1400 * a.m.RATES.EUR;
    expect(a.m.conv(1400)).toBe('≈ ' + a.m.SYM.EUR + (v < 10 ? v.toFixed(2) : Math.round(v)));
    expect(a.m.conv(100)).toBe('≈ ' + a.m.SYM.EUR + (100 * a.m.RATES.EUR).toFixed(2));
  });
});

describe('formatting', () => {
  test('fileSize boundaries', () => {
    expect(a.m.fileSize(1023)).toBe('1023 B');
    expect(a.m.fileSize(1024)).toBe('1.0 KB');
    expect(a.m.fileSize(1048576)).toBe('1.0 MB');
  });
  test('eaDigits gives Eastern Arabic digits', () => {
    expect(a.m.eaDigits(2026)).toBe('٢٠٢٦');
    expect(a.m.eaDigits('EGP 15')).toBe('EGP ١٥');
  });
});

describe('geography', () => {
  test('kmBetween is a plausible, symmetric great-circle distance', () => {
    const d = a.m.kmBetween('pyramids', 'khan');
    expect(d).toBeGreaterThan(10);
    expect(d).toBeLessThan(20);
    expect(a.m.kmBetween('khan', 'pyramids')).toBeCloseTo(d, 9);
    expect(a.m.kmBetween('pyramids', 'pyramids')).toBe(0);
  });
  test('kmBetween with an unknown place sorts it last instead of failing', () => {
    expect(a.m.kmBetween('pyramids', 'nowhere')).toBe(1e9);
  });
  test('qibla from central Cairo points south-east (about 136°)', () => {
    const b = a.m.qiblaBearing([30.0444, 31.2357]);
    expect(b).toBeGreaterThan(134);
    expect(b).toBeLessThan(138);
  });
});

describe('opening hours (Cairo time)', () => {
  // December: Cairo is UTC+2. Pyramids: 08:00–17:00.
  test('isOpen during opening hours', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T08:00:00Z')); // 10:00 Cairo
    expect(a.m.isOpen('pyramids')).toBe(true);
  });
  test('isOpen after closing', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T17:00:00Z')); // 19:00 Cairo
    expect(a.m.isOpen('pyramids')).toBe(false);
  });
  test('isOpen is unknown (null) for a place without hours', () => {
    expect(a.m.isOpen('nowhere')).toBe(null);
  });
  test('tripClosed warns only for a planned time outside opening hours', () => {
    expect(a.m.tripClosed({}, { id: 'pyramids', time: '09:30' })).toBe('');
    expect(a.m.tripClosed({}, { id: 'pyramids', time: '18:30' })).toContain(a.api.t('closedAt'));
    expect(a.m.tripClosed({}, { id: 'pyramids', time: '' })).toBe('');
  });
});

describe('bookings', () => {
  const H = 3600 * 1000;
  test('canCancel: only server reservations in confirmed or accepted state', () => {
    expect(a.m.canCancel({ cloudId: 'c1', status: 'confirmed' })).toBe(true);
    expect(a.m.canCancel({ cloudId: 'c2', status: 'accepted' })).toBe(true);
    expect(a.m.canCancel({ status: 'confirmed' })).toBe(false);
  });
  test('canCancel: never for other states', () => {
    const when = new Date(Date.now() + 72 * H).toISOString();
    for (const status of ['pending', 'cancelled', 'completed', 'started', 'declined']) {
      expect(a.m.canCancel({ status, when })).toBe(false);
    }
  });
  test('codeOf shows the start code escaped', () => {
    expect(a.m.codeOf({ cloudId: 'c1', status: 'confirmed', code: '<b>1</b>' })).toBe('&lt;b&gt;1&lt;/b&gt;');
  });
  test('codeOf offers a new code only for a confirmed cloud booking (codes are stored hashed)', () => {
    expect(a.m.codeOf({ cloudId: 'c1', status: 'confirmed', id: 'b1' })).toContain('data-act="renewCode"');
    expect(a.m.codeOf({ cloudId: 'c1', status: 'pending', id: 'b1' })).not.toContain('renewCode');
    expect(a.m.codeOf({ status: 'confirmed', id: 'b1' })).not.toContain('renewCode');
    expect(a.m.codeOf({ status: 'pending', id: 'b1' })).not.toContain('renewCode');
  });
});
